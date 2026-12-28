import { DatabaseSync } from 'node:sqlite';
import type { Banco, Parametro } from '../src/db/banco';

/**
 * Adaptador de teste: o mesmo SQL que roda no celular pelo expo-sqlite roda aqui
 * no SQLite embutido do Node. Zero dependencia nativa, e o SQL testado e
 * literalmente o mesmo texto que vai para o aparelho.
 */
export function bancoDeTeste(): Banco {
  const db = new DatabaseSync(':memory:');

  return {
    executar(sql: string): void {
      db.exec(sql);
    },
    rodar(sql: string, parametros: Parametro[] = []): void {
      db.prepare(sql).run(...parametros);
    },
    consultar<T>(sql: string, parametros: Parametro[] = []): T[] {
      return db.prepare(sql).all(...parametros) as T[];
    },
  };
}

/** Gerador de id para teste. No Node, globalThis.crypto existe; no celular, nao. */
export const novoIdDeTeste = (): string => {
  return globalThis.crypto.randomUUID();
};
