import { USUARIO_FIXO, type Banco, type GeradorDeId } from '../src/db/banco';
import { rotinas } from '../src/db/queries';
import { VERSAO_DA_SEMENTE } from '../src/db/seed';
import { REPS_PADRAO, SERIES_PADRAO } from '../src/db/sessaoDoDia';
import { itensDoTreino, salvarTreino, type ItemDoTreinoNovo } from '../src/db/treino';

type ItemDoTreino = {
  id: string;
  exercicioId: string;
  series: number;
  repeticoes: number;
};

export type TreinoInicial = {
  id: string;
  nome: string;
  posicao: number;
  itens: ItemDoTreino[];
};

/** Três treinos prontos, com id fixo, para os testes que partem de um treino montado. */
export const TREINOS_INICIAIS: TreinoInicial[] = [
  {
    id: '544421b5-6b39-52b4-99e5-f0a2eee962e9',
    nome: 'Costas e bíceps',
    posicao: 1,
    itens: [
      { id: '70c79267-c398-5035-a3cb-387d3e69a4d9', exercicioId: '30ddaa90-bcee-511f-8b8e-2d8c2671c1b5', series: 4, repeticoes: 8 }, // Barra fixa
      { id: '3e1c320b-be1b-5f96-b862-52ec0f0bfb09', exercicioId: '22db6eb2-4b46-5d9c-acdb-2085f9581f11', series: 4, repeticoes: 10 }, // Remada curvada
      { id: 'c8c845ea-8c5a-5b77-b943-f1cb4d38e7ab', exercicioId: 'e940a109-3f53-54cd-a855-60f6cb4bb662', series: 3, repeticoes: 12 }, // Remada baixa
      { id: '74887090-12bd-5927-9ee1-f5730641a831', exercicioId: '4dd7dda4-69da-5fef-935e-04e1eca89a63', series: 3, repeticoes: 10 }, // Rosca direta
      { id: 'c728b092-5350-5091-95e3-0325031967c2', exercicioId: '602fcfcd-c78b-5870-9832-1d36baf5b5d5', series: 3, repeticoes: 10 }, // Rosca martelo
    ],
  },
  {
    id: 'd5790327-7b88-5e33-a936-4a6bfd5c8cb6',
    nome: 'Peito e tríceps',
    posicao: 2,
    itens: [
      { id: '895cf6ea-cf66-5a7d-8f83-a69d7cf6f578', exercicioId: 'c1ea3602-a557-5239-9356-f1abacae47d4', series: 4, repeticoes: 8 }, // Supino reto
      { id: 'bbf846ba-a529-544a-9915-02cad474a4f7', exercicioId: 'da954ed2-f1b0-5a2d-b6d9-d84b37413971', series: 4, repeticoes: 10 }, // Supino inclinado com halteres
      { id: '409b958f-e235-529d-8ed6-e7bc229d0338', exercicioId: 'dee2b05a-35a1-5d47-9c31-7f36f13a0e3a', series: 3, repeticoes: 12 }, // Cross-over na polia
      { id: 'fc1daf86-40d9-543c-9042-f3809f21ec6d', exercicioId: 'a2d7d39a-cb65-54bb-9f7f-9040e0811bca', series: 3, repeticoes: 12 }, // Peck deck
      { id: 'f10d7b4f-d284-5582-81f8-78ac41a19c4f', exercicioId: '2e494e6f-35d5-5e5d-b438-657ee52f8e88', series: 3, repeticoes: 10 }, // Tríceps testa
      { id: '4cbad838-8b2b-5346-9093-18166551ddb2', exercicioId: '9f42c651-bde6-5aa0-a4c6-2af1d33270e2', series: 3, repeticoes: 14 }, // Mergulho no banco
    ],
  },
  {
    id: '46bd00b7-324f-542a-b540-96010c09c5e9',
    nome: 'Pernas',
    posicao: 3,
    itens: [
      { id: 'a9efcd8c-3e07-58f7-b62d-c91a83409c2b', exercicioId: '8228d953-b136-554a-8966-7070451b35f4', series: 4, repeticoes: 8 }, // Agachamento frontal
      { id: '3dab2588-660a-5102-adbb-f47d04cc48ed', exercicioId: '79193dd9-f864-523a-afda-ee6db0d21791', series: 4, repeticoes: 10 }, // Leg press
      { id: 'e39ec3f0-3ec6-534a-b3e0-668049cf8759', exercicioId: 'd7aac189-d597-517e-b3e9-8b7224d76a8e', series: 3, repeticoes: 12 }, // Mesa flexora
      { id: '4945f211-6e1c-5bde-a942-e76ac5c22ff3', exercicioId: 'a545c257-cfd0-5012-90df-bbc278bb9880', series: 3, repeticoes: 12 }, // Cadeira flexora
      { id: '450e273a-b96c-5f60-9aad-953d24a833e4', exercicioId: '32798371-3817-5959-ac5d-326e28938044', series: 3, repeticoes: 6 }, // Levantamento terra
    ],
  },
];

/** Põe os três treinos no banco. O catálogo precisa já estar lá. */
export function semearTreinos(banco: Banco): void {
  for (const treino of TREINOS_INICIAIS) {
    banco.rodar(
      `insert into routine (id, user_id, name, position, updated_at, deleted_at, synced_at)
       values (?, ?, ?, ?, ?, null, null)`,
      [treino.id, USUARIO_FIXO, treino.nome, treino.posicao, VERSAO_DA_SEMENTE],
    );

    let posicao = 1;
    for (const item of treino.itens) {
      banco.rodar(
        `insert into routine_exercise (id, user_id, routine_id, exercise_id, position,
                                       target_sets, target_reps, updated_at, deleted_at, synced_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, null, null)`,
        [item.id, USUARIO_FIXO, treino.id, item.exercicioId, posicao, item.series, item.repeticoes, VERSAO_DA_SEMENTE],
      );
      posicao = posicao + 1;
    }
  }
}

function salvarItens(banco: Banco, id: string, itens: ItemDoTreinoNovo[], novoId: GeradorDeId, agora: Date): void {
  const nome = rotinas(banco).find((rotina) => rotina.id === id)?.name ?? '';
  const resultado = salvarTreino(banco, { id, nome, itens }, novoId, agora);
  if (resultado.ok === false) {
    throw new Error(resultado.motivo);
  }
}

/** Edita o treino como a tela faz: abre, acrescenta um exercício e salva. */
export function porNoTreino(banco: Banco, routineId: string, exerciseId: string, novoId: GeradorDeId, agora: Date): void {
  const itens = [...itensDoTreino(banco, routineId), { exerciseId, series: SERIES_PADRAO, reps: REPS_PADRAO }];
  salvarItens(banco, routineId, itens, novoId, agora);
}

export function tirarDoTreino(banco: Banco, routineId: string, exerciseId: string, novoId: GeradorDeId, agora: Date): void {
  const itens = itensDoTreino(banco, routineId).filter((item) => item.exerciseId !== exerciseId);
  salvarItens(banco, routineId, itens, novoId, agora);
}
