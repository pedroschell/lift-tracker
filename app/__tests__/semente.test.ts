import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste } from './bancoNode';
import { SCHEMA_DA_VERSAO_1 } from './schemaV1';
import { aplicarSchema } from '../src/db/schema';
import { semear, VERSAO_DA_SEMENTE } from '../src/db/seed';
import { CATALOGO } from '../src/db/catalogo';
import type { Banco } from '../src/db/banco';
import { atualizarLinha, rotinas } from '../src/db/queries';
import { semearTreinos, TREINOS_INICIAIS } from './treinosDeTeste';

const ID_SUPINO_RETO = 'c1ea3602-a557-5239-9356-f1abacae47d4';

function total(banco: Banco, tabela: string): number {
  return banco.consultar<{ total: number }>(`select count(*) as total from ${tabela}`)[0].total;
}

describe('semente', () => {
  let banco: Banco;

  beforeEach(() => {
    banco = bancoDeTeste();
    aplicarSchema(banco);
    semear(banco);
  });

  it('põe o catálogo inteiro, com os ids do catálogo, e nenhum treino', () => {
    const idsDeExercicio = banco.consultar<{ id: string }>('select id from exercise').map((linha) => linha.id);

    expect(idsDeExercicio.sort()).toEqual(CATALOGO.map((exercicio) => exercicio.id).sort());
    expect(total(banco, 'routine')).toBe(0);
    expect(total(banco, 'routine_exercise')).toBe(0);
  });

  it('grava o equipamento e o peso da barra', () => {
    const supino = banco.consultar(
      'select name, muscle_group, equipment, bar_weight_kg from exercise where id = ?',
      [ID_SUPINO_RETO],
    );
    const barraFixa = banco.consultar("select equipment, bar_weight_kg from exercise where name = 'Barra fixa'");

    expect(supino).toEqual([
      { name: 'Supino reto', muscle_group: 'Peito', equipment: 'barbell', bar_weight_kg: 20 },
    ]);
    expect(barraFixa).toEqual([{ equipment: 'bodyweight', bar_weight_kg: null }]);
  });

  it('todo exercício nasce com a versão da semente e pendente de envio', () => {
    expect(VERSAO_DA_SEMENTE).toBe('2026-01-01T00:00:00.000Z');

    const foraDoPadrao = banco.consultar(
      'select id from exercise where updated_at <> ? or synced_at is not null or deleted_at is not null',
      [VERSAO_DA_SEMENTE],
    );
    expect(foraDoPadrao).toEqual([]);
  });

  it('semear de novo não duplica nada', () => {
    semear(banco);

    expect(total(banco, 'exercise')).toBe(CATALOGO.length);
  });

  it('semear de novo não desfaz edição nem ressuscita o que foi apagado', () => {
    banco.rodar("update exercise set name = 'Supino do sábado' where id = ?", [ID_SUPINO_RETO]);
    banco.rodar("update exercise set deleted_at = '2026-12-01T10:00:00.000Z' where name = 'Barra fixa'");

    semear(banco);

    expect(banco.consultar('select name from exercise where id = ?', [ID_SUPINO_RETO])).toEqual([
      { name: 'Supino do sábado' },
    ]);
    expect(banco.consultar("select deleted_at from exercise where name = 'Barra fixa'")).toEqual([
      { deleted_at: '2026-12-01T10:00:00.000Z' },
    ]);
  });

  it('em quem veio da versão 1, acrescenta o catálogo sem mexer no que já existia', () => {
    const antigo = bancoDeTeste();
    antigo.executar(SCHEMA_DA_VERSAO_1);
    antigo.executar(`
      insert into exercise (id, user_id, name, updated_at) values ('ex-1', 'usuario-local', 'Supino reto', '2026-12-01T10:00:00.000Z');
      insert into session (id, user_id, started_at, updated_at) values ('se-1', 'usuario-local', '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z');
      insert into set_log (id, user_id, session_id, exercise_id, set_number, weight_kg, reps, done_at, updated_at)
      values ('sl-1', 'usuario-local', 'se-1', 'ex-1', 1, 70, 10, '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z');
    `);

    aplicarSchema(antigo);
    semear(antigo);

    expect(total(antigo, 'exercise')).toBe(CATALOGO.length + 1);
    expect(antigo.consultar("select exercise_id, weight_kg from set_log where id = 'sl-1'")).toEqual([
      { exercise_id: 'ex-1', weight_kg: 70 },
    ]);
  });

  describe('treinos prontos de uma versão anterior do app', () => {
    const AGORA = new Date('2026-12-28T18:00:00.000Z');

    beforeEach(() => {
      semearTreinos(banco);
      banco.rodar("update routine set synced_at = '2026-12-27T10:00:00.000Z'");
    });

    it('os que ninguém mexeu saem da home, e a exclusão vai para o servidor', () => {
      semear(banco, AGORA);

      expect(rotinas(banco)).toEqual([]);
      const pendentes = banco.consultar('select deleted_at from routine where synced_at is null');
      expect(pendentes).toEqual(TREINOS_INICIAIS.map(() => ({ deleted_at: AGORA.toISOString() })));
    });

    it('o que ele editou é dele, e fica', () => {
      const [costas, peito] = TREINOS_INICIAIS;
      atualizarLinha(banco, 'routine', costas.id, { name: 'Costas' }, AGORA);
      atualizarLinha(banco, 'routine_exercise', peito.itens[0].id, { target_sets: 6 }, AGORA);

      semear(banco, AGORA);

      expect(rotinas(banco).map((rotina) => rotina.name)).toEqual(['Costas', 'Peito e tríceps']);
    });
  });
});
