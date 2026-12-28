import { describe, expect, it } from 'vitest';
import { bancoDeTeste } from './bancoNode';
import { SCHEMA_DA_VERSAO_1 } from './schemaV1';
import { aplicarSchema } from '../src/db/schema';
import type { Banco } from '../src/db/banco';

const TABELAS = [
  'exercise',
  'exercise_photo',
  'routine',
  'routine_exercise',
  'session',
  'set_log',
  'sync_state',
];

const HORA_ANTIGA = '2026-12-01T10:00:00.000Z';

/** Um aparelho que já usou a versão 1: exercício, treino e uma sessão aberta. */
function bancoDaVersao1(): Banco {
  const banco = bancoDeTeste();
  banco.executar('pragma foreign_keys = on;');
  banco.executar(SCHEMA_DA_VERSAO_1);

  banco.rodar(
    `insert into exercise (id, user_id, name, muscle_group, notes, updated_at, deleted_at, synced_at)
     values ('ex-1', 'usuario-local', 'Supino reto', 'Peito', 'banco 3', ?, null, ?)`,
    [HORA_ANTIGA, HORA_ANTIGA],
  );
  banco.rodar(
    `insert into routine (id, user_id, name, updated_at, deleted_at, synced_at)
     values ('ro-1', 'usuario-local', 'Treino A', ?, null, ?)`,
    [HORA_ANTIGA, HORA_ANTIGA],
  );
  banco.rodar(
    `insert into routine_exercise (id, user_id, routine_id, exercise_id, position,
                                   target_sets, target_reps, updated_at, deleted_at, synced_at)
     values ('re-1', 'usuario-local', 'ro-1', 'ex-1', 1, 3, 10, ?, null, ?)`,
    [HORA_ANTIGA, HORA_ANTIGA],
  );
  banco.rodar(
    `insert into session (id, user_id, routine_id, started_at, finished_at, updated_at, deleted_at, synced_at)
     values ('se-1', 'usuario-local', 'ro-1', ?, null, ?, null, ?)`,
    [HORA_ANTIGA, HORA_ANTIGA, HORA_ANTIGA],
  );
  banco.rodar('insert into sync_state (id, cursor, ultimo_sync) values (1, 4312, ?)', [HORA_ANTIGA]);

  return banco;
}

/** A série fica pendente: é a que a migração não pode perder nem marcar como enviada. */
function registrarNaVersao1(banco: Banco): void {
  banco.rodar(
    `insert into set_log (id, user_id, session_id, exercise_id, set_number, weight_kg, reps,
                          duration_seconds, done_at, updated_at, deleted_at, synced_at)
     values ('sl-1', 'usuario-local', 'se-1', 'ex-1', 1, 72.5, 8, null, ?, ?, null, null)`,
    [HORA_ANTIGA, HORA_ANTIGA],
  );
}

function versao(banco: Banco): number {
  return banco.consultar<{ user_version: number }>('pragma user_version')[0].user_version;
}

function tabelas(banco: Banco): string[] {
  const linhas = banco.consultar<{ name: string }>(
    "select name from sqlite_master where type = 'table' order by name",
  );
  return linhas.map((linha) => linha.name);
}

function colunas(banco: Banco, tabela: string): string[] {
  const linhas = banco.consultar<{ name: string }>(`pragma table_info(${tabela})`);
  return linhas.map((linha) => linha.name).sort();
}

function total(banco: Banco, tabela: string): number {
  return banco.consultar<{ total: number }>(`select count(*) as total from ${tabela}`)[0].total;
}

describe('schema versão 2', () => {
  it('num banco novo cria todas as tabelas e grava a versão', () => {
    const banco = bancoDeTeste();

    aplicarSchema(banco);

    expect(tabelas(banco)).toEqual(TABELAS);
    expect(versao(banco)).toBe(2);
  });

  it('tem as colunas que o contrato acrescentou', () => {
    const banco = bancoDeTeste();

    aplicarSchema(banco);

    expect(colunas(banco, 'exercise')).toEqual(expect.arrayContaining(['bar_weight_kg', 'equipment']));
    expect(colunas(banco, 'routine')).toContain('position');
    expect(colunas(banco, 'sync_state')).toContain('server_id');
    expect(colunas(banco, 'exercise_photo')).toEqual(['arquivo', 'exercise_id', 'updated_at']);
  });

  it('aplicar de novo num banco já na versão 2 não apaga nada', () => {
    const banco = bancoDeTeste();
    aplicarSchema(banco);
    banco.rodar(
      `insert into exercise (id, user_id, name, updated_at) values ('ex-9', 'usuario-local', 'Prancha', ?)`,
      [HORA_ANTIGA],
    );

    aplicarSchema(banco);

    expect(total(banco, 'exercise')).toBe(1);
  });

  it('liga a chave estrangeira também quando não há nada a migrar', () => {
    const banco = bancoDeTeste();
    aplicarSchema(banco);
    banco.executar('pragma foreign_keys = off;');

    aplicarSchema(banco);

    expect(banco.consultar<{ foreign_keys: number }>('pragma foreign_keys')[0].foreign_keys).toBe(1);
  });
});

describe('migração da versão 1 sem nenhuma série', () => {
  it('recria tudo do zero, já na versão 2', () => {
    const banco = bancoDaVersao1();

    aplicarSchema(banco);

    expect(versao(banco)).toBe(2);
    expect(tabelas(banco)).toEqual(TABELAS);
    for (const tabela of TABELAS) {
      expect(total(banco, tabela)).toBe(0);
    }
  });
});

describe('migração da versão 1 com série registrada', () => {
  it('mantém a série exatamente como estava, inclusive pendente de envio', () => {
    const banco = bancoDaVersao1();
    registrarNaVersao1(banco);
    const antes = banco.consultar('select * from set_log');

    aplicarSchema(banco);

    expect(versao(banco)).toBe(2);
    expect(banco.consultar('select * from set_log')).toEqual(antes);
  });

  it('mantém exercício, treino e sessão, com as colunas novas no valor padrão', () => {
    const banco = bancoDaVersao1();
    registrarNaVersao1(banco);

    aplicarSchema(banco);

    expect(banco.consultar('select name, notes, equipment, bar_weight_kg, synced_at from exercise')).toEqual([
      { name: 'Supino reto', notes: 'banco 3', equipment: null, bar_weight_kg: null, synced_at: HORA_ANTIGA },
    ]);
    expect(banco.consultar('select name, position from routine')).toEqual([{ name: 'Treino A', position: 1 }]);
    expect(banco.consultar('select id, started_at from session')).toEqual([
      { id: 'se-1', started_at: HORA_ANTIGA },
    ]);
  });

  it('zera o cursor, porque o da versão 1 vinha do POST e pode ter pulado linhas', () => {
    const banco = bancoDaVersao1();
    registrarNaVersao1(banco);

    aplicarSchema(banco);

    expect(banco.consultar('select cursor, server_id from sync_state')).toEqual([{ cursor: 0, server_id: null }]);
  });

  it('chega às mesmas colunas de um banco novo', () => {
    const migrado = bancoDaVersao1();
    registrarNaVersao1(migrado);
    const novo = bancoDeTeste();

    aplicarSchema(migrado);
    aplicarSchema(novo);

    expect(tabelas(migrado)).toEqual(tabelas(novo));
    for (const tabela of TABELAS) {
      expect(colunas(migrado, tabela)).toEqual(colunas(novo, tabela));
    }
  });

  it('uma série apagada também é histórico: a exclusão ainda precisa subir', () => {
    const banco = bancoDaVersao1();
    registrarNaVersao1(banco);
    banco.rodar('update set_log set deleted_at = ?', [HORA_ANTIGA]);

    aplicarSchema(banco);

    expect(total(banco, 'set_log')).toBe(1);
  });

  it('se falhar no meio, volta tudo e o banco continua na versão antiga', () => {
    const banco = bancoDaVersao1();
    registrarNaVersao1(banco);
    // A coluna já existente faz o segundo passo da migração falhar de verdade.
    banco.executar('alter table routine add column position integer;');

    expect(() => aplicarSchema(banco)).toThrow();

    expect(versao(banco)).toBe(0);
    expect(colunas(banco, 'exercise')).not.toContain('equipment');
    expect(total(banco, 'set_log')).toBe(1);
  });
});
