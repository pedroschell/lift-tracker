export type Parametro = string | number | null;

/**
 * Porta mínima de banco. Existe por um motivo prático: o expo-sqlite não roda
 * em Node, então sem esta porta o SQL do app seria a única parte do projeto sem
 * teste. Com ela, o mesmo texto de SQL que vai para o celular roda no SQLite
 * embutido do Node durante o teste.
 */
export type Banco = {
  executar(sql: string): void;
  rodar(sql: string, parametros?: Parametro[]): void;
  consultar<T>(sql: string, parametros?: Parametro[]): T[];
};

export type GeradorDeId = () => string;

/**
 * Dono de tudo que este aparelho grava. O valor nunca sai daqui: o lote não leva
 * user_id, e o servidor atribui o dele próprio ao gravar. Por isso os dois lados
 * não precisam combinar.
 */
export const USUARIO_FIXO = 'usuario-local';

/**
 * Roda a ação inteira ou nada. Funciona com begin e commit simples porque a porta
 * Banco é síncrona: a tela não consegue gravar no meio de uma ação em andamento.
 *
 * Não chame uma dentro da outra: o SQLite recusa um begin com outro aberto.
 */
export function emTransacao<T>(banco: Banco, acao: () => T): T {
  banco.executar('begin;');

  try {
    const resultado = acao();
    banco.executar('commit;');
    return resultado;
  } catch (falha) {
    banco.executar('rollback;');
    throw falha;
  }
}
