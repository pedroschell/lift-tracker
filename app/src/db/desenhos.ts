import type { ImageSourcePropType } from 'react-native';

/**
 * Desenho de cada exercício do catálogo. Fica fora do catalogo.ts porque require
 * de imagem só existe no Metro, e o catálogo também roda em teste no Node.
 *
 * Exercício sem linha aqui não tem desenho com licença aberta: a tela convida a
 * pôr uma foto própria. Créditos em assets/exercicios/CREDITOS.md.
 */
export const DESENHOS: Record<string, ImageSourcePropType> = {
  'c1ea3602-a557-5239-9356-f1abacae47d4': require('../../assets/exercicios/supino-reto.png'),
  '9fd9cae1-e2ef-59d6-aaea-5b2e6ca5a129': require('../../assets/exercicios/supino-reto-com-halteres.png'),
  '09d5f948-c745-5640-b890-d096b284e38f': require('../../assets/exercicios/supino-inclinado.png'),
  'da954ed2-f1b0-5a2d-b6d9-d84b37413971': require('../../assets/exercicios/supino-inclinado-com-halteres.png'),
  'fa2bc5d8-6b13-52b6-9280-26c48aefe4c8': require('../../assets/exercicios/supino-declinado.png'),
  '76dad393-4c40-548c-b4d2-eeb6b758419c': require('../../assets/exercicios/supino-na-maquina-smith.png'),
  'dee2b05a-35a1-5d47-9c31-7f36f13a0e3a': require('../../assets/exercicios/cross-over-na-polia.png'),
  '188dfb34-7e8e-57f3-92b9-a86a51e4bd1a': require('../../assets/exercicios/crucifixo-na-polia.png'),
  'a2d7d39a-cb65-54bb-9f7f-9040e0811bca': require('../../assets/exercicios/peck-deck.png'),
  '30ddaa90-bcee-511f-8b8e-2d8c2671c1b5': require('../../assets/exercicios/barra-fixa.png'),
  '22db6eb2-4b46-5d9c-acdb-2085f9581f11': require('../../assets/exercicios/remada-curvada.png'),
  '42748320-11c6-59b4-a6db-6d20195d0dac': require('../../assets/exercicios/remada-curvada-supinada.png'),
  'e940a109-3f53-54cd-a855-60f6cb4bb662': require('../../assets/exercicios/remada-baixa.png'),
  '2fa71e45-80eb-5ec8-9d59-5720374a4e16': require('../../assets/exercicios/remada-cavalinho.png'),
  '91d9eded-7773-5c5e-9627-0a47afa1b3bc': require('../../assets/exercicios/extensao-lombar.png'),
  '4dd7dda4-69da-5fef-935e-04e1eca89a63': require('../../assets/exercicios/rosca-direta.png'),
  '5bd2231b-a3a9-595d-becc-694785806fca': require('../../assets/exercicios/rosca-direta-com-halteres.png'),
  '278a1622-91bc-54a2-8a67-3bc941e66ed4': require('../../assets/exercicios/rosca-direta-na-polia.png'),
  '67ee3958-5519-5a0c-a4d2-4391f0ab2971': require('../../assets/exercicios/rosca-scott.png'),
  '602fcfcd-c78b-5870-9832-1d36baf5b5d5': require('../../assets/exercicios/rosca-martelo.png'),
  'f3de1814-f8a9-5e20-a7e5-49e9d6d94d81': require('../../assets/exercicios/rosca-martelo-na-polia.png'),
  '2e494e6f-35d5-5e5d-b438-657ee52f8e88': require('../../assets/exercicios/triceps-testa.png'),
  '76205251-b1bf-514e-8565-8e94e6f9e670': require('../../assets/exercicios/supino-com-pegada-fechada.png'),
  '9f42c651-bde6-5aa0-a4c6-2af1d33270e2': require('../../assets/exercicios/mergulho-no-banco.png'),
  'f1d3f273-7dd6-537d-8d50-4f05a9751d6a': require('../../assets/exercicios/desenvolvimento-com-barra.png'),
  'dc01552b-bf25-5846-a609-0096b6e0fbdf': require('../../assets/exercicios/desenvolvimento-com-halteres.png'),
  '59ba1ab3-7dbd-5be3-95d3-ff487404f60c': require('../../assets/exercicios/elevacao-lateral.png'),
  '9379328a-f384-5297-bdc5-724c33faeb0c': require('../../assets/exercicios/encolhimento-com-barra.png'),
  '7dba9c20-d592-5cc3-aa08-9c89a491de27': require('../../assets/exercicios/encolhimento-com-halteres.png'),
  '8228d953-b136-554a-8966-7070451b35f4': require('../../assets/exercicios/agachamento-frontal.png'),
  '79193dd9-f864-523a-afda-ee6db0d21791': require('../../assets/exercicios/leg-press.png'),
  'd7aac189-d597-517e-b3e9-8b7224d76a8e': require('../../assets/exercicios/mesa-flexora.png'),
  'a545c257-cfd0-5012-90df-bbc278bb9880': require('../../assets/exercicios/cadeira-flexora.png'),
  '81399659-edb7-5d11-a831-17dc6b205d61': require('../../assets/exercicios/flexora-em-pe.png'),
  '9f3b977f-3dfd-5af6-b5da-e44cbbea9da7': require('../../assets/exercicios/afundo-com-halteres.png'),
  '32798371-3817-5959-ac5d-326e28938044': require('../../assets/exercicios/levantamento-terra.png'),
  '5633e137-c25b-55e2-96fe-3923d04a07bd': require('../../assets/exercicios/bom-dia.png'),
  'e6ccc656-477f-517d-b147-3d8bf59240e5': require('../../assets/exercicios/abdominal.png'),
  'cffb781f-7d1c-5ca4-b9fe-5d943c590476': require('../../assets/exercicios/abdominal-no-banco-inclinado.png'),
  'a4f6e4be-3a91-5dbb-95b2-9fb48cf0dacb': require('../../assets/exercicios/abdominal-obliquo.png'),
  '84247e53-4c60-52c6-bada-a990f1823d48': require('../../assets/exercicios/elevacao-de-pernas.png'),
};
