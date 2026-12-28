import { USUARIO_FIXO, type Banco } from './banco';
import { diaCurto, diasEntre, mesmoDiaLocal } from './datas';
import type { Exercicio } from './queries';
import { formatarNumero, melhorSerie, type Serie } from './serie';
import { seriesDaSessao } from './sessaoDoDia';

export type Unidade = 'kg' | 'reps';

export type Marca = {
  /** "19 nov", ou "hoje". */
  dia: string;
  data: Date;
  serie: Serie;
  valor: number;
};

export type Evolucao = {
  unidade: Unidade;
  marcas: Marca[];
  /** "10 kg a mais em 5 semanas". Nulo quando não há o que comparar. */
  ganho: string | null;
};

/** Seis pontos é o que o gráfico mostra na largura do celular sem encostar os números. */
const SESSOES_NO_GRAFICO = 6;

type SessaoComExercicio = {
  id: string;
  startedAt: string;
};

function ultimasSessoes(banco: Banco, exerciseId: string): SessaoComExercicio[] {
  const maisNovasPrimeiro = banco.consultar<SessaoComExercicio>(
    `select s.id as id, s.started_at as startedAt
     from session s
     where s.user_id = ?
       and s.deleted_at is null
       and exists (
           select 1 from set_log sl
           where sl.session_id = s.id and sl.exercise_id = ? and sl.deleted_at is null
       )
     order by s.started_at desc
     limit ?`,
    [USUARIO_FIXO, exerciseId, SESSOES_NO_GRAFICO],
  );

  return maisNovasPrimeiro.reverse();
}

function valorDaSerie(serie: Serie, unidade: Unidade): number {
  if (unidade === 'reps') {
    return serie.reps ?? 0;
  }
  return serie.weightKg ?? 0;
}

function escreverDia(data: Date, agora: Date): string {
  if (mesmoDiaLocal(data, agora)) {
    return 'hoje';
  }
  return diaCurto(data);
}

function escreverPeriodo(dias: number): string {
  if (dias === 1) {
    return '1 dia';
  }
  if (dias < 7) {
    return `${dias} dias`;
  }

  const semanas = Math.round(dias / 7);
  if (semanas === 1) {
    return '1 semana';
  }
  return `${semanas} semanas`;
}

function escreverGanho(marcas: Marca[], unidade: Unidade): string | null {
  if (marcas.length < 2) {
    return null;
  }

  const primeira = marcas[0];
  const ultima = marcas[marcas.length - 1];
  const dias = diasEntre(primeira.data, ultima.data);
  if (dias === 0) {
    return null;
  }

  const periodo = escreverPeriodo(dias);
  const diferenca = ultima.valor - primeira.valor;

  if (diferenca === 0) {
    if (unidade === 'reps') {
      return `Mesmas repetições de ${periodo} atrás`;
    }
    return `Mesma carga de ${periodo} atrás`;
  }

  // Arredonda no centésimo pelo mesmo motivo do botão de peso: a conta é em binário.
  const tamanho = Math.round(Math.abs(diferenca) * 100) / 100;

  let quanto = `${formatarNumero(tamanho)} ${unidade}`;
  if (unidade === 'reps' && tamanho === 1) {
    quanto = '1 rep';
  }

  let sentido = 'a mais';
  if (diferenca < 0) {
    sentido = 'a menos';
  }

  return `${quanto} ${sentido} em ${periodo}`;
}

/**
 * Uma marca por sessão: a melhor série dela. Mostrar todas as séries faria a linha
 * subir e descer dentro do mesmo treino, e o que interessa é um treino contra o outro.
 */
export function evolucaoDoExercicio(banco: Banco, exerciseId: string, agora: Date): Evolucao {
  const melhores: { data: Date; serie: Serie }[] = [];
  let temCarga = false;

  for (const sessao of ultimasSessoes(banco, exerciseId)) {
    const serie = melhorSerie(seriesDaSessao(banco, sessao.id, exerciseId));
    if (serie !== undefined) {
      melhores.push({ data: new Date(sessao.startedAt), serie });
      if (serie.weightKg !== null && serie.weightKg > 0) {
        temCarga = true;
      }
    }
  }

  // Sem carga em nenhuma sessão, o que pode evoluir são as repetições.
  let unidade: Unidade = 'kg';
  if (melhores.length > 0 && temCarga === false) {
    unidade = 'reps';
  }

  const marcas: Marca[] = [];
  for (const { data, serie } of melhores) {
    marcas.push({ dia: escreverDia(data, agora), data, serie, valor: valorDaSerie(serie, unidade) });
  }

  return { unidade, marcas, ganho: escreverGanho(marcas, unidade) };
}

/**
 * Tudo que já teve série registrada, do mais recente para o mais antigo. O treino muda e
 * pode ser excluído, e a evolução do que saiu dele precisa continuar ao alcance.
 */
export function exerciciosComHistorico(banco: Banco): Exercicio[] {
  return banco.consultar<Exercicio>(
    `select e.id as exerciseId,
            e.name as name,
            e.muscle_group as muscleGroup,
            e.equipment as equipment,
            e.bar_weight_kg as barWeightKg
     from exercise e
     join set_log sl on sl.exercise_id = e.id
     where e.user_id = ? and e.deleted_at is null and sl.deleted_at is null
     group by e.id
     order by max(sl.done_at) desc`,
    [USUARIO_FIXO],
  );
}
