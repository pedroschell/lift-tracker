import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste } from './bancoNode';
import { aplicarSchema } from '../src/db/schema';
import { semear } from '../src/db/seed';
import { CATALOGO } from '../src/db/catalogo';
import { exerciciosDaRotina, rotinas, todosOsExercicios } from '../src/db/queries';
import type { Banco } from '../src/db/banco';
import { semearTreinos } from './treinosDeTeste';

const ONTEM = '2026-12-23T10:00:00.000Z';

describe('consultas do treino', () => {
  let banco: Banco;

  beforeEach(() => {
    banco = bancoDeTeste();
    aplicarSchema(banco);
    semear(banco);
    semearTreinos(banco);
  });

  it('lista os treinos pela posição, que é o que vira A, B e C na tela', () => {
    expect(rotinas(banco).map((rotina) => rotina.name)).toEqual([
      'Costas e bíceps',
      'Peito e tríceps',
      'Pernas',
    ]);

    banco.rodar("update routine set position = 9 where name = 'Costas e bíceps'");

    expect(rotinas(banco).map((rotina) => rotina.name)).toEqual([
      'Peito e tríceps',
      'Pernas',
      'Costas e bíceps',
    ]);
  });

  it('traz equipamento, peso da barra e alvo de cada exercício do treino', () => {
    const peito = rotinas(banco)[1];

    const exercicios = exerciciosDaRotina(banco, peito.id);

    expect(exercicios.map((exercicio) => exercicio.name)).toEqual([
      'Supino reto',
      'Supino inclinado com halteres',
      'Cross-over na polia',
      'Peck deck',
      'Tríceps testa',
      'Mergulho no banco',
    ]);
    expect(exercicios[0]).toMatchObject({
      muscleGroup: 'Peito',
      equipment: 'barbell',
      barWeightKg: 20,
      targetSets: 4,
      targetReps: 8,
    });
    expect(exercicios[1]).toMatchObject({ equipment: 'dumbbell', barWeightKg: null });
  });

  it('todosOsExercicios traz o catálogo inteiro, junto por grupo', () => {
    const todos = todosOsExercicios(banco);
    const grupos: string[] = [];
    for (const exercicio of todos) {
      const grupo = exercicio.muscleGroup ?? '';
      if (grupos.includes(grupo) === false) {
        grupos.push(grupo);
      }
    }

    expect(todos).toHaveLength(CATALOGO.length);
    expect(grupos).toEqual(['Abdômen', 'Bíceps', 'Costas', 'Ombros', 'Peito', 'Pernas', 'Tríceps']);
  });

  it('exercício apagado some da lista completa e do treino', () => {
    const peito = rotinas(banco)[1];
    banco.rodar("update exercise set deleted_at = ? where name = 'Supino reto'", [ONTEM]);

    expect(todosOsExercicios(banco).map((exercicio) => exercicio.name)).not.toContain('Supino reto');
    expect(exerciciosDaRotina(banco, peito.id).map((exercicio) => exercicio.name)).not.toContain('Supino reto');
  });
});
