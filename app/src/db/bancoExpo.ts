import * as SQLite from 'expo-sqlite';
import type { Banco, Parametro } from './banco';

/**
 * Adaptador do expo-sqlite para a porta Banco. E a unica parte do acesso a dados
 * que nao roda em teste, e de proposito: ela nao tem logica, so traduz chamada.
 * Toda a decisao esta no SQL, que roda em teste pelo adaptador do Node.
 *
 * A abertura e assincrona por dois motivos. Na web o SQLite roda num worker que
 * carrega sozinho, e chamar o modo sincrono antes dele estar pronto estoura com
 * "The SQLite web worker has not finished loading". No nativo nao estoura, mas
 * abrir sem bloquear a thread de JavaScript e melhor de qualquer forma.
 *
 * Depois que a abertura termina, os metodos sincronos funcionam nos dois lados.
 */
export async function abrirBanco(nome: string = 'lift-tracker.db'): Promise<Banco> {
  const db = await SQLite.openDatabaseAsync(nome);

  return {
    executar(sql: string): void {
      db.execSync(sql);
    },
    rodar(sql: string, parametros: Parametro[] = []): void {
      db.runSync(sql, parametros as SQLite.SQLiteBindParams);
    },
    consultar<T>(sql: string, parametros: Parametro[] = []): T[] {
      return db.getAllSync<T>(sql, parametros as SQLite.SQLiteBindParams);
    },
  };
}
