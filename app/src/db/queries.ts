import { USUARIO_FIXO, type Banco, type GeradorDeId, type Parametro } from './banco';
import type { Equipamento } from './equipamento';

export type Rotina = {
  id: string;
  name: string;
  position: number;
};

export type Exercicio = {
  exerciseId: string;
  name: string;
  muscleGroup: string | null;
  equipment: Equipamento | null;
  barWeightKg: number | null;
};

export type ExercicioDaRotina = Exercicio & {
  routineExerciseId: string;
  position: number;
  targetSets: number | null;
  targetReps: number | null;
};

export type NovaSerie = {
  sessionId: string;
  exerciseId: string;
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
};

/**
 * Limite do numeric(6,2) do Postgres. Validar aqui, antes de a linha entrar na
 * fila, é o que impede o pior modo de falha do projeto: uma linha que o servidor
 * recusa para sempre trava o lote inteiro, e como o lote é tudo-ou-nada, o
 * backup para de funcionar calado e ele só descobre quando perder o celular.
 */
const PESO_MAXIMO_KG = 9999.99;
const REPS_MAXIMO = 999;
const DURACAO_MAXIMA_SEGUNDOS = 86400;

function validarSerie(entrada: NovaSerie): void {
  if (entrada.weightKg !== null) {
    const pesoInvalido =
      Number.isFinite(entrada.weightKg) === false ||
      entrada.weightKg < 0 ||
      entrada.weightKg > PESO_MAXIMO_KG;
    if (pesoInvalido) {
      throw new RangeError(`Peso precisa estar entre 0 e ${PESO_MAXIMO_KG} kg.`);
    }
  }

  if (entrada.reps !== null) {
    const repsInvalido =
      Number.isInteger(entrada.reps) === false || entrada.reps < 0 || entrada.reps > REPS_MAXIMO;
    if (repsInvalido) {
      throw new RangeError(`Repetições precisam estar entre 0 e ${REPS_MAXIMO}.`);
    }
  }

  if (entrada.durationSeconds !== null) {
    const duracaoInvalida =
      Number.isInteger(entrada.durationSeconds) === false ||
      entrada.durationSeconds < 0 ||
      entrada.durationSeconds > DURACAO_MAXIMA_SEGUNDOS;
    if (duracaoInvalida) {
      throw new RangeError('Duração fora da faixa aceita.');
    }
  }
}

function serieVazia(entrada: NovaSerie): boolean {
  return entrada.weightKg === null && entrada.reps === null && entrada.durationSeconds === null;
}

/** As cinco tabelas que vão para o servidor. As outras duas só existem no celular. */
type TabelaSincronizada = 'exercise' | 'routine' | 'routine_exercise' | 'session' | 'set_log';

/**
 * Devolve um updated_at estritamente maior que o que a linha tem hoje.
 *
 * Existe porque updated_at é a versão usada pela fila de sincronização para
 * marcar como enviada só a versão que de fato foi enviada. ISO-8601 tem
 * resolução de milissegundo, e duas escritas no mesmo milissegundo produziriam a
 * mesma versão — o que faria a trava passar e a edição mais nova ser marcada
 * como sincronizada sem nunca ter sido enviada. Comparação lexicográfica de
 * ISO-8601 em UTC é igual à comparação cronológica.
 */
function proximoUpdatedAt(banco: Banco, tabela: TabelaSincronizada, id: string, agora: Date): string {
  const horaDeAgora = agora.toISOString();
  const atuais = banco.consultar<{ updated_at: string }>(
    `select updated_at from ${tabela} where id = ?`,
    [id],
  );

  if (atuais.length === 0) {
    return horaDeAgora;
  }

  const anterior = atuais[0].updated_at;
  if (horaDeAgora > anterior) {
    return horaDeAgora;
  }

  return new Date(Date.parse(anterior) + 1).toISOString();
}

/**
 * Toda alteração de linha existente passa por aqui. A sincronização só enxerga a
 * mudança se updated_at andar e synced_at voltar a nulo, e um update solto que
 * esquecesse um dos dois deixaria a edição presa neste aparelho sem erro nenhum.
 */
export function atualizarLinha(
  banco: Banco,
  tabela: TabelaSincronizada,
  id: string,
  campos: Record<string, Parametro>,
  agora: Date,
): void {
  const atribuicoes: string[] = [];
  const valores: Parametro[] = [];
  for (const [coluna, valor] of Object.entries(campos)) {
    atribuicoes.push(`${coluna} = ?`);
    valores.push(valor);
  }

  const versao = proximoUpdatedAt(banco, tabela, id, agora);

  banco.rodar(
    `update ${tabela}
     set ${atribuicoes.join(', ')}, updated_at = ?, synced_at = null
     where id = ? and user_id = ?`,
    [...valores, versao, id, USUARIO_FIXO],
  );
}

export function rotinas(banco: Banco): Rotina[] {
  return banco.consultar<Rotina>(
    `select id, name, position from routine
     where user_id = ? and deleted_at is null
     order by position, name`,
    [USUARIO_FIXO],
  );
}

export function exerciciosDaRotina(banco: Banco, routineId: string): ExercicioDaRotina[] {
  return banco.consultar<ExercicioDaRotina>(
    `select re.id as routineExerciseId,
            e.id as exerciseId,
            e.name as name,
            e.muscle_group as muscleGroup,
            e.equipment as equipment,
            e.bar_weight_kg as barWeightKg,
            re.position as position,
            re.target_sets as targetSets,
            re.target_reps as targetReps
     from routine_exercise re
     join exercise e on e.id = re.exercise_id
     where re.routine_id = ?
       and re.user_id = ?
       and re.deleted_at is null
       and e.deleted_at is null
     order by re.position`,
    [routineId, USUARIO_FIXO],
  );
}

export function todosOsExercicios(banco: Banco): Exercicio[] {
  return banco.consultar<Exercicio>(
    `select id as exerciseId,
            name,
            muscle_group as muscleGroup,
            equipment,
            bar_weight_kg as barWeightKg
     from exercise
     where user_id = ? and deleted_at is null
     order by muscle_group, name collate nocase`,
    [USUARIO_FIXO],
  );
}

/** A hora entra por parâmetro para o teste controlar o dia; a tela usa a de agora. */
export function iniciarSessao(
  banco: Banco,
  routineId: string,
  novoId: GeradorDeId,
  agora: Date = new Date(),
): string {
  const comeco = agora.toISOString();
  const id = novoId();

  banco.rodar(
    `insert into session (id, user_id, routine_id, started_at, finished_at,
                          updated_at, deleted_at, synced_at)
     values (?, ?, ?, ?, null, ?, null, null)`,
    [id, USUARIO_FIXO, routineId, comeco, comeco],
  );

  return id;
}

/**
 * Grava a série e volta. Nunca espera rede: o SQLite do celular é a fonte da
 * verdade, e a sincronização acontece depois, quando houver wifi.
 *
 * O upsert por (session_id, exercise_id, set_number) existe porque o número é o que
 * identifica a série dentro da sessão: corrigir a série 2 mexe na linha dela, e
 * refazer uma que foi desfeita revive a mesma linha em vez de criar outra.
 */
export function registrarSerie(
  banco: Banco,
  entrada: NovaSerie,
  novoId: GeradorDeId,
  agora: Date = new Date(),
): void {
  validarSerie(entrada);

  // Linha sem nenhum número não é registro: é o botão apertado sem digitar nada.
  if (serieVazia(entrada)) {
    return;
  }

  const horaDeAgora = agora.toISOString();

  const existentes = banco.consultar<{ id: string }>(
    `select id from set_log
     where session_id = ? and exercise_id = ? and set_number = ? and user_id = ?`,
    [entrada.sessionId, entrada.exerciseId, entrada.setNumber, USUARIO_FIXO],
  );

  if (existentes.length > 0) {
    atualizarLinha(banco, 'set_log', existentes[0].id, {
      weight_kg: entrada.weightKg,
      reps: entrada.reps,
      duration_seconds: entrada.durationSeconds,
      done_at: horaDeAgora,
      deleted_at: null,
    }, agora);
    return;
  }

  banco.rodar(
    `insert into set_log (id, user_id, session_id, exercise_id, set_number,
                          weight_kg, reps, duration_seconds, done_at,
                          updated_at, deleted_at, synced_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, null, null)`,
    [
      novoId(),
      USUARIO_FIXO,
      entrada.sessionId,
      entrada.exerciseId,
      entrada.setNumber,
      entrada.weightKg,
      entrada.reps,
      entrada.durationSeconds,
      horaDeAgora,
      horaDeAgora,
    ],
  );
}

export function finalizarSessao(banco: Banco, sessionId: string, terminouEm: string, agora: Date): void {
  atualizarLinha(banco, 'session', sessionId, { finished_at: terminouEm }, agora);
}
