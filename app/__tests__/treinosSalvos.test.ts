import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, novoIdDeTeste } from './bancoNode';
import type { Banco } from '../src/db/banco';
import { aplicarSchema } from '../src/db/schema';
import { semear } from '../src/db/seed';
import { concluirSerie, desfazerUltimaSerie, sessaoDoDia } from '../src/db/sessaoDoDia';
import { situacaoDoTreino, treinosSalvos } from '../src/db/treinosSalvos';
import { semearTreinos, TREINOS_INICIAIS } from './treinosDeTeste';

const [COSTAS, PEITO, PERNAS] = TREINOS_INICIAIS;

// Segunda-feira, 28 de dezembro de 2026, na hora do aparelho.
const HOJE = new Date(2026, 11, 28, 18, 0);

let banco: Banco;

beforeEach(() => {
  banco = bancoDeTeste();
  aplicarSchema(banco);
  semear(banco);
});

function concluir(routineId: string, exerciseId: string, agora: Date): void {
  concluirSerie(banco, { routineId, exerciseId, weightKg: 40, reps: 10 }, novoIdDeTeste, agora);
}

function diasAtras(dias: number): Date {
  return new Date(2026, 11, 28 - dias, 18, 0);
}

function situacao(routineId: string): string {
  const treino = treinosSalvos(banco, HOJE).find((salvo) => salvo.id === routineId);
  if (treino === undefined) {
    return 'não está na home';
  }
  return situacaoDoTreino(treino, HOJE);
}

describe('treinos salvos, na home', () => {
  it('num aparelho novo a home começa vazia', () => {
    expect(treinosSalvos(banco, HOJE)).toEqual([]);
  });

  it('cada treino vem com o nome e os exercícios, na ordem em que foram criados', () => {
    semearTreinos(banco);

    const treinos = treinosSalvos(banco, HOJE);

    expect(treinos.map((treino) => treino.nome)).toEqual(['Costas e bíceps', 'Peito e tríceps', 'Pernas']);
    expect(treinos[2].exerciseIds).toEqual(PERNAS.itens.map((item) => item.exercicioId));
    expect(treinos[2]).toMatchObject({ seriesFeitas: 0, seriesPrevistas: 17, emAndamento: false });
  });

  it('o que ele começou hoje vem primeiro, em andamento', () => {
    semearTreinos(banco);
    concluir(PEITO.id, PEITO.itens[0].exercicioId, HOJE);

    const treinos = treinosSalvos(banco, HOJE);

    expect(treinos.map((treino) => treino.nome)).toEqual(['Peito e tríceps', 'Costas e bíceps', 'Pernas']);
    expect(treinos.map((treino) => treino.emAndamento)).toEqual([true, false, false]);
    expect(situacao(PEITO.id)).toBe('Hoje: 1 de 20 séries');
  });

  it('com todas as séries feitas deixa de estar em andamento e volta para o lugar dele', () => {
    semearTreinos(banco);
    for (const item of PERNAS.itens) {
      for (let serie = 1; serie <= item.series; serie = serie + 1) {
        concluir(PERNAS.id, item.exercicioId, HOJE);
      }
    }

    const treinos = treinosSalvos(banco, HOJE);

    expect(treinos.map((treino) => treino.nome)).toEqual(['Costas e bíceps', 'Peito e tríceps', 'Pernas']);
    expect(treinos[2].emAndamento).toBe(false);
    expect(situacao(PERNAS.id)).toBe('Feito hoje');
  });

  it('diz quando o treino foi feito pela última vez', () => {
    semearTreinos(banco);
    expect(situacao(COSTAS.id)).toBe('5 exercícios, ainda não feito');

    concluir(COSTAS.id, COSTAS.itens[0].exercicioId, diasAtras(16));
    expect(situacao(COSTAS.id)).toBe('5 exercícios, feito em 12 dez');

    concluir(COSTAS.id, COSTAS.itens[0].exercicioId, diasAtras(3));
    expect(situacao(COSTAS.id)).toBe('5 exercícios, feito na sexta');

    concluir(COSTAS.id, COSTAS.itens[0].exercicioId, diasAtras(2));
    expect(situacao(COSTAS.id)).toBe('5 exercícios, feito no sábado');

    concluir(COSTAS.id, COSTAS.itens[0].exercicioId, diasAtras(1));
    expect(situacao(COSTAS.id)).toBe('5 exercícios, feito ontem');
  });

  it('sessão com a única série desfeita não conta como feita', () => {
    semearTreinos(banco);
    concluir(COSTAS.id, COSTAS.itens[0].exercicioId, diasAtras(1));
    const sessao = sessaoDoDia(banco, COSTAS.id, diasAtras(1)) ?? '';

    desfazerUltimaSerie(banco, sessao, COSTAS.itens[0].exercicioId, diasAtras(1));

    expect(situacao(COSTAS.id)).toBe('5 exercícios, ainda não feito');
  });

  it('um exercício só vem no singular', () => {
    semearTreinos(banco);
    banco.rodar('update routine_exercise set deleted_at = ? where routine_id = ? and position > 1', [
      HOJE.toISOString(),
      COSTAS.id,
    ]);

    expect(situacao(COSTAS.id)).toBe('1 exercício, ainda não feito');
  });
});
