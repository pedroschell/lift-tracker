import { emTransacao, USUARIO_FIXO, type Banco } from './banco';
import { CATALOGO } from './catalogo';
import { excluirTreino } from './treino';

/**
 * A versão com que toda linha semeada nasce. É fixa e antiga de propósito: a
 * sincronização reconhece por ela a linha que ninguém editou neste aparelho, e
 * deixa a do servidor entrar por cima. Com a hora de agora, um celular novo
 * apagaria o que foi mudado no antigo.
 */
export const VERSAO_DA_SEMENTE = '2026-01-01T00:00:00.000Z';

function semearExercicios(banco: Banco): void {
  const existentes = new Set<string>();
  for (const linha of banco.consultar<{ id: string }>('select id from exercise')) {
    existentes.add(linha.id);
  }

  for (const exercicio of CATALOGO) {
    if (existentes.has(exercicio.id) === false) {
      banco.rodar(
        `insert into exercise (id, user_id, name, muscle_group, equipment, bar_weight_kg,
                               notes, updated_at, deleted_at, synced_at)
         values (?, ?, ?, ?, ?, ?, null, ?, null, null)`,
        [
          exercicio.id,
          USUARIO_FIXO,
          exercicio.nome,
          exercicio.grupo,
          exercicio.equipamento,
          exercicio.barraKg,
          VERSAO_DA_SEMENTE,
        ],
      );
    }
  }
}

/**
 * Uma versão anterior do app vinha com treinos prontos. Hoje cada um monta os seus, então
 * os que ninguém editou saem. Um nome, um exercício ou um alvo mudado já faz o treino ser
 * da pessoa, e aí ele fica.
 */
function tirarTreinosProntos(banco: Banco, agora: Date): void {
  const intactos = banco.consultar<{ id: string }>(
    `select r.id as id
     from routine r
     where r.updated_at = ? and r.deleted_at is null
       and not exists (
           select 1 from routine_exercise re where re.routine_id = r.id and re.updated_at <> ?
       )`,
    [VERSAO_DA_SEMENTE, VERSAO_DA_SEMENTE],
  );

  for (const treino of intactos) {
    excluirTreino(banco, treino.id, agora);
  }
}

/**
 * Põe o catálogo no aparelho. Roda em toda abertura e só insere o id que falta: não
 * desfaz edição e não ressuscita o que foi apagado, porque a linha apagada continua no
 * banco com deleted_at.
 */
export function semear(banco: Banco, agora: Date = new Date()): void {
  // Numa transação só: sem ela, cada um dos 46 inserts esperaria o disco do celular.
  emTransacao(banco, () => {
    semearExercicios(banco);
    tirarTreinosProntos(banco, agora);
  });
}
