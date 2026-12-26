import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, novoIdDeTeste } from './bancoNode';
import { aplicarSchema } from '../src/db/schema';
import { semear } from '../src/db/seed';
import { rotinas } from '../src/db/queries';
import { concluirSerie, desfazerUltimaSerie, sessaoDoDia } from '../src/db/sessaoDoDia';
import { evolucaoDoExercicio, exerciciosComHistorico } from '../src/db/evolucao';
import { excluirTreino } from '../src/db/treino';
import type { Banco } from '../src/db/banco';
import { semearTreinos } from './treinosDeTeste';

function em(diaEHora: string): Date {
  return new Date(`${diaEHora}:00.000-03:00`);
}

const HOJE = em('2026-12-24T09:00');
const fusoOriginal = process.env.TZ;

let banco: Banco;
let peito: string;
let supino: string;
let mergulho: string;

beforeEach(() => {
  process.env.TZ = 'America/Sao_Paulo';
  banco = bancoDeTeste();
  aplicarSchema(banco);
  semear(banco);
  semearTreinos(banco);
  peito = rotinas(banco)[1].id;
  supino = idDoExercicio('Supino reto');
  mergulho = idDoExercicio('Mergulho no banco');
});

afterEach(() => {
  process.env.TZ = fusoOriginal;
});

function idDoExercicio(nome: string): string {
  return banco.consultar<{ id: string }>('select id from exercise where name = ?', [nome])[0].id;
}

function concluir(exerciseId: string, weightKg: number | null, reps: number, agora: Date): void {
  concluirSerie(banco, { routineId: peito, exerciseId, weightKg, reps }, novoIdDeTeste, agora);
}

function valores(exerciseId: string): number[] {
  return evolucaoDoExercicio(banco, exerciseId, HOJE).marcas.map((marca) => marca.valor);
}

describe('marcas da evolução', () => {
  it('sem registro não há marca nem frase', () => {
    expect(evolucaoDoExercicio(banco, supino, HOJE)).toEqual({ unidade: 'kg', marcas: [], ganho: null });
  });

  it('cada sessão dá uma marca, a da maior carga, da mais antiga para a mais nova', () => {
    concluir(supino, 70, 8, em('2026-12-10T09:00'));
    concluir(supino, 75, 6, em('2026-12-10T09:05'));
    concluir(supino, 72.5, 8, em('2026-12-10T09:10'));
    concluir(supino, 77.5, 8, em('2026-12-17T09:00'));

    const evolucao = evolucaoDoExercicio(banco, supino, HOJE);

    expect(evolucao.unidade).toBe('kg');
    expect(evolucao.marcas).toHaveLength(2);
    expect(evolucao.marcas[0]).toMatchObject({ dia: '10 dez', valor: 75, serie: { weightKg: 75, reps: 6 } });
    expect(evolucao.marcas[1]).toMatchObject({ dia: '17 dez', valor: 77.5 });
  });

  it('só as últimas seis sessões, contando a de hoje', () => {
    const datas = ['11-12', '11-19', '11-26', '12-03', '12-10', '12-17'];
    let peso = 60;
    for (const data of datas) {
      concluir(supino, peso, 8, em(`2026-${data}T09:00`));
      peso = peso + 2.5;
    }
    concluir(supino, 80, 8, em('2026-12-24T08:30'));

    const evolucao = evolucaoDoExercicio(banco, supino, HOJE);

    expect(evolucao.marcas.map((marca) => marca.dia)).toEqual([
      '19 nov',
      '26 nov',
      '3 dez',
      '10 dez',
      '17 dez',
      'hoje',
    ]);
    expect(evolucao.marcas[5].valor).toBe(80);
  });

  it('peso do corpo sem carga evolui em repetições', () => {
    concluir(mergulho, null, 10, em('2026-12-10T09:00'));
    concluir(mergulho, null, 12, em('2026-12-10T09:05'));
    concluir(mergulho, null, 14, em('2026-12-17T09:00'));

    const evolucao = evolucaoDoExercicio(banco, mergulho, HOJE);

    expect(evolucao.unidade).toBe('reps');
    expect(evolucao.marcas.map((marca) => marca.valor)).toEqual([12, 14]);
  });

  it('quando entra carga extra no peso do corpo, a evolução passa a ser em quilos', () => {
    concluir(mergulho, null, 14, em('2026-12-10T09:00'));
    concluir(mergulho, 5, 8, em('2026-12-17T09:00'));

    const evolucao = evolucaoDoExercicio(banco, mergulho, HOJE);

    expect(evolucao.unidade).toBe('kg');
    expect(evolucao.marcas.map((marca) => marca.valor)).toEqual([0, 5]);
  });

  it('série desfeita não vira marca', () => {
    concluir(supino, 75, 8, em('2026-12-17T09:00'));
    concluir(supino, 200, 8, HOJE);
    const sessao = sessaoDoDia(banco, peito, HOJE);
    desfazerUltimaSerie(banco, sessao ?? '', supino, HOJE);

    expect(valores(supino)).toEqual([75]);
  });
});

describe('frase do ganho', () => {
  function ganho(exerciseId: string): string | null {
    return evolucaoDoExercicio(banco, exerciseId, HOJE).ganho;
  }

  it('compara a primeira marca com a última', () => {
    concluir(supino, 70, 8, em('2026-11-19T09:00'));
    concluir(supino, 82.5, 8, em('2026-12-10T09:00'));
    concluir(supino, 80, 8, HOJE);

    expect(ganho(supino)).toBe('10 kg a mais em 5 semanas');
  });

  it('some quando só há um registro', () => {
    concluir(supino, 70, 8, HOJE);

    expect(ganho(supino)).toBeNull();
  });

  it('queda é dita do mesmo jeito', () => {
    concluir(supino, 80, 8, em('2026-12-10T09:00'));
    concluir(supino, 77.5, 8, HOJE);

    expect(ganho(supino)).toBe('2,5 kg a menos em 2 semanas');
  });

  it('sem mudança, diz com o que está comparando', () => {
    concluir(supino, 80, 8, em('2026-12-10T09:00'));
    concluir(supino, 80, 8, HOJE);

    expect(ganho(supino)).toBe('Mesma carga de 2 semanas atrás');
  });

  it('menos de uma semana é contada em dias, no singular quando é um só', () => {
    concluir(supino, 75, 8, em('2026-12-23T22:00'));
    concluir(supino, 77.5, 8, HOJE);
    expect(ganho(supino)).toBe('2,5 kg a mais em 1 dia');

    concluir(mergulho, null, 10, em('2026-12-17T09:00'));
    concluir(mergulho, null, 11, HOJE);
    expect(ganho(mergulho)).toBe('1 rep a mais em 1 semana');
  });

  it('repetições têm o próprio texto', () => {
    concluir(mergulho, null, 10, em('2026-12-21T09:00'));
    concluir(mergulho, null, 13, HOJE);
    expect(ganho(mergulho)).toBe('3 reps a mais em 3 dias');

    concluir(mergulho, null, 13, em('2026-12-21T09:05'));
    expect(ganho(mergulho)).toBe('Mesmas repetições de 3 dias atrás');
  });

  it('dois treinos no mesmo dia não têm período para comparar', () => {
    const pernas = rotinas(banco)[2].id;
    concluir(supino, 70, 8, em('2026-12-24T07:00'));
    concluirSerie(banco, { routineId: pernas, exerciseId: supino, weightKg: 80, reps: 8 }, novoIdDeTeste, HOJE);

    expect(evolucaoDoExercicio(banco, supino, HOJE).marcas).toHaveLength(2);
    expect(ganho(supino)).toBeNull();
  });
});

describe('exercícios com histórico', () => {
  function nomes(): string[] {
    return exerciciosComHistorico(banco).map((exercicio) => exercicio.name);
  }

  it('sem série nenhuma, não há o que mostrar', () => {
    expect(nomes()).toEqual([]);
  });

  it('vem do mais recente para o mais antigo, sem repetir, mesmo com o treino excluído', () => {
    concluir(supino, 70, 8, em('2026-12-10T09:00'));
    concluir(mergulho, null, 10, em('2026-12-17T09:00'));
    concluir(supino, 72.5, 8, HOJE);
    excluirTreino(banco, peito, HOJE);

    expect(nomes()).toEqual(['Supino reto', 'Mergulho no banco']);
  });

  it('a única série desfeita tira o exercício da lista', () => {
    concluir(supino, 70, 8, HOJE);
    desfazerUltimaSerie(banco, sessaoDoDia(banco, peito, HOJE) ?? '', supino, HOJE);

    expect(nomes()).toEqual([]);
  });
});
