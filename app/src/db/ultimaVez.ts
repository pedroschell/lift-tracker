import { USUARIO_FIXO, type Banco } from './banco';
import type { Serie } from './serie';

/**
 * O que ele fez neste exercício na última sessão em que o treinou.
 *
 * É a feature central do app: é por isso que ele abre o celular na academia, e
 * por isso que o backend tem que guardar o histórico.
 *
 * A subconsulta escolhe a SESSÃO, não a série. Ordenar set_log por done_at
 * direto traria séries de sessões diferentes misturadas quando ele volta num
 * treino antigo para corrigir uma digitação: a série corrigida teria done_at
 * mais novo que as da sessão realmente mais recente.
 *
 * A sessão atual é excluída de propósito: o que ele precisa ver ao lado do campo
 * de peso é o que tem que bater, não o que acabou de digitar. Antes da primeira
 * série do dia ela é nula, e por isso a comparação usa "is not": com <>, comparar
 * com nulo descartaria todas as linhas.
 */
const SQL = `
select sl.set_number as setNumber,
       sl.weight_kg as weightKg,
       sl.reps as reps,
       sl.duration_seconds as durationSeconds
from set_log sl
where sl.exercise_id = ?
  and sl.user_id = ?
  and sl.deleted_at is null
  and sl.session_id = (
      select s.id
      from session s
      join set_log anterior on anterior.session_id = s.id
      where anterior.exercise_id = ?
        and anterior.user_id = ?
        and anterior.deleted_at is null
        and s.deleted_at is null
        and s.id is not ?
      order by s.started_at desc
      limit 1
  )
order by sl.set_number
`;

export function seriesDaUltimaVez(
  banco: Banco,
  exerciseId: string,
  sessaoAtualId: string | null,
): Serie[] {
  return banco.consultar<Serie>(SQL, [
    exerciseId,
    USUARIO_FIXO,
    exerciseId,
    USUARIO_FIXO,
    sessaoAtualId,
  ]);
}
