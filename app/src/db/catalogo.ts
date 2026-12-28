import type { Equipamento } from './equipamento';

export type ExercicioDoCatalogo = {
  id: string;
  nome: string;
  grupo: string;
  equipamento: Equipamento;
  /** Peso da barra vazia, em kg. Só existe quando o equipamento é barra. */
  barraKg: number | null;
};

/**
 * Catálogo embarcado. O id é fixo de propósito: um celular novo semeia as mesmas
 * linhas do antigo, e a restauração encontra a linha em vez de duplicar o exercício.
 *
 * Gerado a partir de uma tabela única (id = UUIDv5 do slug). Nunca troque o id de
 * um exercício publicado: o histórico de séries aponta para ele.
 */
export const CATALOGO: ExercicioDoCatalogo[] = [
  { id: 'c1ea3602-a557-5239-9356-f1abacae47d4', nome: 'Supino reto', grupo: 'Peito', equipamento: 'barbell', barraKg: 20 },
  { id: '9fd9cae1-e2ef-59d6-aaea-5b2e6ca5a129', nome: 'Supino reto com halteres', grupo: 'Peito', equipamento: 'dumbbell', barraKg: null },
  { id: '09d5f948-c745-5640-b890-d096b284e38f', nome: 'Supino inclinado', grupo: 'Peito', equipamento: 'barbell', barraKg: 20 },
  { id: 'da954ed2-f1b0-5a2d-b6d9-d84b37413971', nome: 'Supino inclinado com halteres', grupo: 'Peito', equipamento: 'dumbbell', barraKg: null },
  { id: 'fa2bc5d8-6b13-52b6-9280-26c48aefe4c8', nome: 'Supino declinado', grupo: 'Peito', equipamento: 'barbell', barraKg: 20 },
  { id: '76dad393-4c40-548c-b4d2-eeb6b758419c', nome: 'Supino na máquina Smith', grupo: 'Peito', equipamento: 'barbell', barraKg: 20 },
  { id: 'dee2b05a-35a1-5d47-9c31-7f36f13a0e3a', nome: 'Cross-over na polia', grupo: 'Peito', equipamento: 'stack', barraKg: null },
  { id: '188dfb34-7e8e-57f3-92b9-a86a51e4bd1a', nome: 'Crucifixo na polia', grupo: 'Peito', equipamento: 'stack', barraKg: null },
  { id: 'a2d7d39a-cb65-54bb-9f7f-9040e0811bca', nome: 'Peck deck', grupo: 'Peito', equipamento: 'stack', barraKg: null },
  { id: '30ddaa90-bcee-511f-8b8e-2d8c2671c1b5', nome: 'Barra fixa', grupo: 'Costas', equipamento: 'bodyweight', barraKg: null },
  { id: '22db6eb2-4b46-5d9c-acdb-2085f9581f11', nome: 'Remada curvada', grupo: 'Costas', equipamento: 'barbell', barraKg: 20 },
  { id: '42748320-11c6-59b4-a6db-6d20195d0dac', nome: 'Remada curvada supinada', grupo: 'Costas', equipamento: 'barbell', barraKg: 20 },
  { id: 'e940a109-3f53-54cd-a855-60f6cb4bb662', nome: 'Remada baixa', grupo: 'Costas', equipamento: 'stack', barraKg: null },
  { id: '2fa71e45-80eb-5ec8-9d59-5720374a4e16', nome: 'Remada cavalinho', grupo: 'Costas', equipamento: 'barbell', barraKg: 0 },
  { id: '91d9eded-7773-5c5e-9627-0a47afa1b3bc', nome: 'Extensão lombar', grupo: 'Costas', equipamento: 'bodyweight', barraKg: null },
  { id: '42d836a4-0830-5351-be2e-8bcd1fd8118c', nome: 'Puxada frontal', grupo: 'Costas', equipamento: 'stack', barraKg: null },
  { id: '4dd7dda4-69da-5fef-935e-04e1eca89a63', nome: 'Rosca direta', grupo: 'Bíceps', equipamento: 'barbell', barraKg: 10 },
  { id: '5bd2231b-a3a9-595d-becc-694785806fca', nome: 'Rosca direta com halteres', grupo: 'Bíceps', equipamento: 'dumbbell', barraKg: null },
  { id: '278a1622-91bc-54a2-8a67-3bc941e66ed4', nome: 'Rosca direta na polia', grupo: 'Bíceps', equipamento: 'stack', barraKg: null },
  { id: '67ee3958-5519-5a0c-a4d2-4391f0ab2971', nome: 'Rosca Scott', grupo: 'Bíceps', equipamento: 'barbell', barraKg: 10 },
  { id: '602fcfcd-c78b-5870-9832-1d36baf5b5d5', nome: 'Rosca martelo', grupo: 'Bíceps', equipamento: 'dumbbell', barraKg: null },
  { id: 'f3de1814-f8a9-5e20-a7e5-49e9d6d94d81', nome: 'Rosca martelo na polia', grupo: 'Bíceps', equipamento: 'stack', barraKg: null },
  { id: '2e494e6f-35d5-5e5d-b438-657ee52f8e88', nome: 'Tríceps testa', grupo: 'Tríceps', equipamento: 'barbell', barraKg: 10 },
  { id: '76205251-b1bf-514e-8565-8e94e6f9e670', nome: 'Supino com pegada fechada', grupo: 'Tríceps', equipamento: 'barbell', barraKg: 20 },
  { id: '9f42c651-bde6-5aa0-a4c6-2af1d33270e2', nome: 'Mergulho no banco', grupo: 'Tríceps', equipamento: 'bodyweight', barraKg: null },
  { id: '24820928-f7f5-542c-84a9-90b4b529d9ee', nome: 'Tríceps na polia', grupo: 'Tríceps', equipamento: 'stack', barraKg: null },
  { id: 'f1d3f273-7dd6-537d-8d50-4f05a9751d6a', nome: 'Desenvolvimento com barra', grupo: 'Ombros', equipamento: 'barbell', barraKg: 20 },
  { id: 'dc01552b-bf25-5846-a609-0096b6e0fbdf', nome: 'Desenvolvimento com halteres', grupo: 'Ombros', equipamento: 'dumbbell', barraKg: null },
  { id: '59ba1ab3-7dbd-5be3-95d3-ff487404f60c', nome: 'Elevação lateral', grupo: 'Ombros', equipamento: 'dumbbell', barraKg: null },
  { id: '9379328a-f384-5297-bdc5-724c33faeb0c', nome: 'Encolhimento com barra', grupo: 'Ombros', equipamento: 'barbell', barraKg: 20 },
  { id: '7dba9c20-d592-5cc3-aa08-9c89a491de27', nome: 'Encolhimento com halteres', grupo: 'Ombros', equipamento: 'dumbbell', barraKg: null },
  { id: '8228d953-b136-554a-8966-7070451b35f4', nome: 'Agachamento frontal', grupo: 'Pernas', equipamento: 'barbell', barraKg: 20 },
  { id: '316ef2f5-d9e6-557f-8c38-ea248cd1e411', nome: 'Agachamento livre', grupo: 'Pernas', equipamento: 'barbell', barraKg: 20 },
  { id: '79193dd9-f864-523a-afda-ee6db0d21791', nome: 'Leg press', grupo: 'Pernas', equipamento: 'barbell', barraKg: 0 },
  { id: 'd7aac189-d597-517e-b3e9-8b7224d76a8e', nome: 'Mesa flexora', grupo: 'Pernas', equipamento: 'stack', barraKg: null },
  { id: 'a545c257-cfd0-5012-90df-bbc278bb9880', nome: 'Cadeira flexora', grupo: 'Pernas', equipamento: 'stack', barraKg: null },
  { id: '81399659-edb7-5d11-a831-17dc6b205d61', nome: 'Flexora em pé', grupo: 'Pernas', equipamento: 'stack', barraKg: null },
  { id: '27de3a37-2261-5a96-b6f8-d846fdfabe14', nome: 'Cadeira extensora', grupo: 'Pernas', equipamento: 'stack', barraKg: null },
  { id: '9f3b977f-3dfd-5af6-b5da-e44cbbea9da7', nome: 'Afundo com halteres', grupo: 'Pernas', equipamento: 'dumbbell', barraKg: null },
  { id: '32798371-3817-5959-ac5d-326e28938044', nome: 'Levantamento terra', grupo: 'Pernas', equipamento: 'barbell', barraKg: 20 },
  { id: '5633e137-c25b-55e2-96fe-3923d04a07bd', nome: 'Bom dia', grupo: 'Pernas', equipamento: 'barbell', barraKg: 20 },
  { id: 'c7ed4750-67d1-5661-8687-eb906f894d8f', nome: 'Panturrilha em pé', grupo: 'Pernas', equipamento: 'stack', barraKg: null },
  { id: 'e6ccc656-477f-517d-b147-3d8bf59240e5', nome: 'Abdominal', grupo: 'Abdômen', equipamento: 'bodyweight', barraKg: null },
  { id: 'cffb781f-7d1c-5ca4-b9fe-5d943c590476', nome: 'Abdominal no banco inclinado', grupo: 'Abdômen', equipamento: 'bodyweight', barraKg: null },
  { id: 'a4f6e4be-3a91-5dbb-95b2-9fb48cf0dacb', nome: 'Abdominal oblíquo', grupo: 'Abdômen', equipamento: 'bodyweight', barraKg: null },
  { id: '84247e53-4c60-52c6-bada-a990f1823d48', nome: 'Elevação de pernas', grupo: 'Abdômen', equipamento: 'bodyweight', barraKg: null },
];
