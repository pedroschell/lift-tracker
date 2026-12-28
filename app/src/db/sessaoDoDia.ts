import { emTransacao, USUARIO_FIXO, type Banco, type GeradorDeId } from './banco';
import { mesmoDiaLocal } from './datas';
import {
  atualizarLinha,
  exerciciosDaRotina,
  finalizarSessao,
  iniciarSessao,
  registrarSerie,
  rotinas,
  todosOsExercicios,
  type Exercicio,
} from './queries';
import { melhorSerie, type Serie } from './serie';
import { seriesDaUltimaVez } from './ultimaVez';

/** Alvo de um item sem séries ou repetições definidas. */
export const SERIES_PADRAO = 3;
export const REPS_PADRAO = 10;

const HORA_EM_MS = 60 * 60 * 1000;

/** Quem começa às 23h30 termina depois da meia-noite, e continua no mesmo treino. */
const FOLGA_EM_MS = 6 * HORA_EM_MS;

/** Maior dia possível: 25 horas, quando o horário de verão acaba. */
const JANELA_EM_MS = 25 * HORA_EM_MS;

export type SerieDeHoje = {
  routineId: string;
  exerciseId: string;
  weightKg: number | null;
  reps: number;
};

export type ExercicioDoDia = Exercicio & {
  alvoDeSeries: number;
  alvoDeReps: number;
  feitas: Serie[];
  ultimaVez: Serie | undefined;
};

export type TreinoDoDia = {
  sessionId: string | null;
  exercicios: ExercicioDoDia[];
  seriesFeitas: number;
  seriesPrevistas: number;
};

type SessaoRecente = {
  id: string;
  routineId: string | null;
  startedAt: string;
};

function comecouHoje(sessao: SessaoRecente, agora: Date): boolean {
  const comeco = new Date(sessao.startedAt);

  // Distância sem sinal: com o relógio do celular errado, a sessão pode estar no futuro.
  const distancia = Math.abs(agora.getTime() - comeco.getTime());

  return mesmoDiaLocal(comeco, agora) || distancia < FOLGA_EM_MS;
}

function sessoesDeHoje(banco: Banco, agora: Date): SessaoRecente[] {
  const desde = new Date(agora.getTime() - JANELA_EM_MS).toISOString();
  const ate = new Date(agora.getTime() + JANELA_EM_MS).toISOString();

  const proximas = banco.consultar<SessaoRecente>(
    `select id, routine_id as routineId, started_at as startedAt
     from session
     where user_id = ? and deleted_at is null and started_at between ? and ?
     order by started_at desc`,
    [USUARIO_FIXO, desde, ate],
  );

  // O corte fino é aqui, e não no SQL, porque "hoje" depende do fuso do aparelho.
  return proximas.filter((sessao) => comecouHoje(sessao, agora));
}

/** A sessão em que a próxima série deste treino entra, ou nulo se ele ainda não começou hoje. */
export function sessaoDoDia(banco: Banco, routineId: string, agora: Date): string | null {
  for (const sessao of sessoesDeHoje(banco, agora)) {
    if (sessao.routineId === routineId) {
      return sessao.id;
    }
  }

  return null;
}

/** O treino que ele está fazendo, para o app reabrir nele e não no primeiro da lista. */
export function treinoEmAndamento(banco: Banco, agora: Date): string | null {
  const existentes = rotinas(banco).map((rotina) => rotina.id);

  for (const sessao of sessoesDeHoje(banco, agora)) {
    if (sessao.routineId !== null && existentes.includes(sessao.routineId)) {
      return sessao.routineId;
    }
  }

  return null;
}

/**
 * O treino pedido, ou o primeiro quando ele não existe mais: a exclusão pode ter vindo
 * de outro aparelho com este treino aberto na tela. Vazio só se não houver nenhum.
 */
export function treinoOuPrimeiro(banco: Banco, routineId: string | null): string {
  const existentes = rotinas(banco);

  for (const rotina of existentes) {
    if (rotina.id === routineId) {
      return rotina.id;
    }
  }
  if (existentes.length > 0) {
    return existentes[0].id;
  }

  return '';
}

/**
 * Não há botão de encerrar treino, então o fim é deduzido quando o próximo começa:
 * a hora da última série, ou a do começo se nenhuma ficou.
 */
function finalizarAbertas(banco: Banco, agora: Date): void {
  const abertas = banco.consultar<{ id: string; terminouEm: string }>(
    `select s.id as id,
            coalesce(
                (select max(sl.done_at) from set_log sl
                 where sl.session_id = s.id and sl.deleted_at is null),
                s.started_at
            ) as terminouEm
     from session s
     where s.user_id = ? and s.finished_at is null and s.deleted_at is null`,
    [USUARIO_FIXO],
  );

  for (const sessao of abertas) {
    finalizarSessao(banco, sessao.id, sessao.terminouEm, agora);
  }
}

function abrirSessaoDoDia(banco: Banco, routineId: string, novoId: GeradorDeId, agora: Date): string {
  const existente = sessaoDoDia(banco, routineId, agora);

  if (existente === null) {
    finalizarAbertas(banco, agora);
    return iniciarSessao(banco, routineId, novoId, agora);
  }

  // Ele fez outro treino no meio e voltou: a sessão deste tinha sido finalizada.
  const finalizadas = banco.consultar<{ id: string }>(
    'select id from session where id = ? and finished_at is not null',
    [existente],
  );
  if (finalizadas.length > 0) {
    atualizarLinha(banco, 'session', existente, { finished_at: null }, agora);
  }

  return existente;
}

export function seriesDaSessao(banco: Banco, sessionId: string | null, exerciseId: string): Serie[] {
  return banco.consultar<Serie>(
    `select set_number as setNumber,
            weight_kg as weightKg,
            reps,
            duration_seconds as durationSeconds
     from set_log
     where session_id = ? and exercise_id = ? and user_id = ? and deleted_at is null
     order by set_number`,
    [sessionId, exerciseId, USUARIO_FIXO],
  );
}

/**
 * Grava a próxima série do exercício. Na primeira do dia, cria também a sessão. As
 * duas coisas vão na mesma transação para uma série recusada não deixar para trás
 * uma sessão vazia.
 */
export function concluirSerie(banco: Banco, serie: SerieDeHoje, novoId: GeradorDeId, agora: Date): void {
  emTransacao(banco, () => {
    const sessionId = abrirSessaoDoDia(banco, serie.routineId, novoId, agora);
    const feitas = seriesDaSessao(banco, sessionId, serie.exerciseId);

    let setNumber = 1;
    if (feitas.length > 0) {
      setNumber = feitas[feitas.length - 1].setNumber + 1;
    }

    registrarSerie(
      banco,
      {
        sessionId,
        exerciseId: serie.exerciseId,
        setNumber,
        weightKg: serie.weightKg,
        reps: serie.reps,
        durationSeconds: null,
      },
      novoId,
      agora,
    );
  });
}

/** Só a última pode ser desfeita: tirar uma do meio deixaria um buraco na numeração. */
export function desfazerUltimaSerie(banco: Banco, sessionId: string, exerciseId: string, agora: Date): void {
  const ultimas = banco.consultar<{ id: string }>(
    `select id from set_log
     where session_id = ? and exercise_id = ? and user_id = ? and deleted_at is null
     order by set_number desc
     limit 1`,
    [sessionId, exerciseId, USUARIO_FIXO],
  );

  for (const serie of ultimas) {
    atualizarLinha(banco, 'set_log', serie.id, { deleted_at: agora.toISOString() }, agora);
  }
}

function montarExercicioDoDia(
  banco: Banco,
  exercicio: Exercicio,
  alvoDeSeries: number,
  alvoDeReps: number,
  sessionId: string | null,
): ExercicioDoDia {
  const seriesAnteriores = seriesDaUltimaVez(banco, exercicio.exerciseId, sessionId);

  return {
    ...exercicio,
    alvoDeSeries,
    alvoDeReps,
    feitas: seriesDaSessao(banco, sessionId, exercicio.exerciseId),
    ultimaVez: melhorSerie(seriesAnteriores),
  };
}

/** Tudo que as telas precisam saber do treino escolhido, hoje. */
export function treinoDoDia(banco: Banco, routineId: string, agora: Date): TreinoDoDia {
  const sessionId = sessaoDoDia(banco, routineId, agora);
  const exercicios: ExercicioDoDia[] = [];
  let seriesFeitas = 0;
  let seriesPrevistas = 0;

  for (const item of exerciciosDaRotina(banco, routineId)) {
    const alvoDeSeries = item.targetSets ?? SERIES_PADRAO;
    const alvoDeReps = item.targetReps ?? REPS_PADRAO;
    const exercicio = montarExercicioDoDia(banco, item, alvoDeSeries, alvoDeReps, sessionId);
    exercicios.push(exercicio);

    // Série a mais não conta: a barra de progresso não pode passar do fim.
    seriesFeitas = seriesFeitas + Math.min(exercicio.feitas.length, alvoDeSeries);
    seriesPrevistas = seriesPrevistas + alvoDeSeries;
  }

  return { sessionId, exercicios, seriesFeitas, seriesPrevistas };
}

/**
 * Um exercício escolhido em "Todos" sem entrar no treino. Aparelho ocupado é rotina
 * na academia: a série do substituto vale como histórico, só não conta no progresso.
 */
export function exercicioAvulso(
  banco: Banco,
  exerciseId: string,
  sessionId: string | null,
): ExercicioDoDia | undefined {
  for (const exercicio of todosOsExercicios(banco)) {
    if (exercicio.exerciseId === exerciseId) {
      return montarExercicioDoDia(banco, exercicio, SERIES_PADRAO, REPS_PADRAO, sessionId);
    }
  }

  return undefined;
}

/**
 * O próximo com série por fazer, depois do informado e dando a volta na lista: quem
 * pulou um aparelho ocupado precisa ser levado de volta a ele antes do fim.
 */
export function proximoIncompleto(
  exercicios: ExercicioDoDia[],
  depoisDe: string | null,
): ExercicioDoDia | undefined {
  const atual = exercicios.findIndex((exercicio) => exercicio.exerciseId === depoisDe);
  const emOrdem = [...exercicios.slice(atual + 1), ...exercicios.slice(0, atual + 1)];

  return emOrdem.find((exercicio) => exercicio.feitas.length < exercicio.alvoDeSeries);
}
