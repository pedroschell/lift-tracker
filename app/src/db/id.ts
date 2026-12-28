import * as Crypto from 'expo-crypto';
import type { GeradorDeId } from './banco';

/**
 * Gerador de id do aparelho. Fica isolado neste arquivo porque ele importa
 * expo-crypto, que e modulo nativo e nao carrega em Node — entao so o codigo que
 * roda no aparelho pode importar daqui.
 *
 * O resto do acesso a dados recebe o gerador por parametro obrigatorio, e isso
 * nao e preferencia de estilo. O Hermes do React Native nao instala o objeto de
 * criptografia global da Web, entao um default escondido que dependesse dele
 * passaria verde no teste (que roda em Node) e quebraria na primeira abertura do
 * aplicativo no celular. Parametro obrigatorio faz o compilador cobrar, e o
 * teste em __tests__/geradorDeId.test.ts vigia que ninguem traga o global de
 * volta.
 */
export const novoIdDoDispositivo: GeradorDeId = () => {
  return Crypto.randomUUID();
};
