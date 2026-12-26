import { emTransacao, USUARIO_FIXO, type Banco } from './banco';
import { CATALOGO } from './catalogo';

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
 * Põe o catálogo no aparelho. Roda em toda abertura e só insere o id que falta: não
 * desfaz edição e não ressuscita o que foi apagado, porque a linha apagada continua no
 * banco com deleted_at.
 */
export function semear(banco: Banco): void {
  // Numa transação só: sem ela, cada um dos 46 inserts esperaria o disco do celular.
  emTransacao(banco, () => {
    semearExercicios(banco);
  });
}
