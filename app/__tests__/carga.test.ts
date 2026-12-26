import { describe, expect, it } from 'vitest';
import {
  ajustarPeso,
  ajustarReps,
  anilhasPorLado,
  mostradorDoPeso,
  pesoParaGravar,
  sugerirCarga,
  type ExercicioComCarga,
} from '../src/db/carga';
import type { Serie } from '../src/db/serie';

const BARRA = { equipment: 'barbell', barWeightKg: 20 } as const;
const BARRA_W = { equipment: 'barbell', barWeightKg: 10 } as const;
const LEG_PRESS = { equipment: 'barbell', barWeightKg: 0 } as const;
const HALTER = { equipment: 'dumbbell', barWeightKg: null } as const;
const MAQUINA = { equipment: 'stack', barWeightKg: null } as const;
const CORPO = { equipment: 'bodyweight', barWeightKg: null } as const;
const SEM_EQUIPAMENTO = { equipment: null, barWeightKg: null } as const;

function serie(weightKg: number | null, reps: number | null): Serie {
  return { setNumber: 1, weightKg, reps, durationSeconds: null };
}

describe('ajustarPeso', () => {
  it('anda no passo de cada equipamento', () => {
    expect(ajustarPeso(BARRA, 60, 1)).toBe(62.5);
    expect(ajustarPeso(HALTER, 12, 1)).toBe(14);
    expect(ajustarPeso(MAQUINA, 40, 1)).toBe(45);
    expect(ajustarPeso(CORPO, 0, 1)).toBe(2.5);
    expect(ajustarPeso(SEM_EQUIPAMENTO, 20, 1)).toBe(22.5);
    expect(ajustarPeso(HALTER, 12, -1)).toBe(10);
  });

  it('na barra, não desce abaixo do peso dela', () => {
    expect(ajustarPeso(BARRA, 22.5, -1)).toBe(20);
    expect(ajustarPeso(BARRA, 20, -1)).toBe(20);
    expect(ajustarPeso(BARRA_W, 10, -1)).toBe(10);
  });

  it('nos outros, para em zero', () => {
    expect(ajustarPeso(HALTER, 2, -1)).toBe(0);
    expect(ajustarPeso(HALTER, 0, -1)).toBe(0);
    expect(ajustarPeso(LEG_PRESS, 2.5, -1)).toBe(0);
    expect(ajustarPeso(CORPO, 2.5, -1)).toBe(0);
  });

  it('não passa do que cabe na tela e no servidor', () => {
    expect(ajustarPeso(BARRA, 997.5, 1)).toBe(999);
    expect(ajustarPeso(BARRA, 999, 1)).toBe(999);
  });

  it('não acumula erro de ponto flutuante com barra de peso quebrado', () => {
    expect(ajustarPeso({ equipment: 'barbell', barWeightKg: 15.88 }, 15.88, 1)).toBe(18.38);
  });
});

describe('ajustarReps', () => {
  it('anda de um em um, de 1 a 99', () => {
    expect(ajustarReps(8, 1)).toBe(9);
    expect(ajustarReps(8, -1)).toBe(7);
    expect(ajustarReps(1, -1)).toBe(1);
    expect(ajustarReps(99, 1)).toBe(99);
  });
});

describe('sugerirCarga', () => {
  function exercicio(
    base: { equipment: ExercicioComCarga['equipment']; barWeightKg: number | null },
    feitas: Serie[],
    ultimaVez: Serie | undefined,
  ): ExercicioComCarga {
    return { ...base, feitas, ultimaVez, alvoDeReps: 8 };
  }

  it('repete a última série de hoje, mesmo que ela não seja a mais pesada', () => {
    const sugestao = sugerirCarga(exercicio(BARRA, [serie(80, 8), serie(75, 6)], serie(77.5, 8)));

    expect(sugestao).toEqual({ pesoKg: 75, reps: 6 });
  });

  it('sem série hoje, parte da última vez', () => {
    expect(sugerirCarga(exercicio(BARRA, [], serie(77.5, 9)))).toEqual({ pesoKg: 77.5, reps: 9 });
  });

  it('sem histórico, parte do equipamento, com o alvo de repetições', () => {
    expect(sugerirCarga(exercicio(BARRA, [], undefined))).toEqual({ pesoKg: 20, reps: 8 });
    expect(sugerirCarga(exercicio(BARRA_W, [], undefined))).toEqual({ pesoKg: 10, reps: 8 });
    expect(sugerirCarga(exercicio(LEG_PRESS, [], undefined))).toEqual({ pesoKg: 20, reps: 8 });
    expect(sugerirCarga(exercicio(HALTER, [], undefined))).toEqual({ pesoKg: 10, reps: 8 });
    expect(sugerirCarga(exercicio(MAQUINA, [], undefined))).toEqual({ pesoKg: 20, reps: 8 });
    expect(sugerirCarga(exercicio(CORPO, [], undefined))).toEqual({ pesoKg: 0, reps: 8 });
    expect(sugerirCarga(exercicio(SEM_EQUIPAMENTO, [], undefined))).toEqual({ pesoKg: 20, reps: 8 });
  });

  it('peso do corpo sem carga volta como zero, com as repetições da última vez', () => {
    expect(sugerirCarga(exercicio(CORPO, [], serie(null, 12)))).toEqual({ pesoKg: 0, reps: 12 });
    expect(sugerirCarga(exercicio(CORPO, [], serie(5, 8)))).toEqual({ pesoKg: 5, reps: 8 });
  });

  it('série sem repetições registradas usa o alvo', () => {
    expect(sugerirCarga(exercicio(BARRA, [], serie(60, null)))).toEqual({ pesoKg: 60, reps: 8 });
  });

  it('nunca sugere menos que o mínimo que os botões alcançam', () => {
    expect(sugerirCarga(exercicio(BARRA, [], serie(15, 10)))).toEqual({ pesoKg: 20, reps: 10 });
  });
});

describe('pesoParaGravar', () => {
  it('peso do corpo sem carga é nulo no banco; zero em outro equipamento é zero', () => {
    expect(pesoParaGravar(CORPO, 0)).toBeNull();
    expect(pesoParaGravar(CORPO, 5)).toBe(5);
    expect(pesoParaGravar(MAQUINA, 0)).toBe(0);
  });
});

describe('mostradorDoPeso', () => {
  it('escreve o número e a unidade de cada equipamento', () => {
    expect(mostradorDoPeso(BARRA, 77.5)).toEqual({ valor: '77,5', unidade: 'kg' });
    expect(mostradorDoPeso(HALTER, 12)).toEqual({ valor: '12', unidade: 'kg cada' });
    expect(mostradorDoPeso(MAQUINA, 40)).toEqual({ valor: '40', unidade: 'kg' });
    expect(mostradorDoPeso(CORPO, 0)).toEqual({ valor: 'corpo', unidade: '' });
    expect(mostradorDoPeso(CORPO, 2.5)).toEqual({ valor: '+2,5', unidade: 'kg' });
  });
});

describe('anilhasPorLado', () => {
  it('monta cada lado com as maiores anilhas possíveis', () => {
    expect(anilhasPorLado(80, 20)).toEqual([25, 5]);
    expect(anilhasPorLado(77.5, 20)).toEqual([25, 2.5, 1.25]);
    expect(anilhasPorLado(160, 0)).toEqual([25, 25, 25, 5]);
    expect(anilhasPorLado(100, 20)).toEqual([25, 15]);
  });

  it('barra vazia não tem anilha', () => {
    expect(anilhasPorLado(20, 20)).toEqual([]);
    expect(anilhasPorLado(0, 0)).toEqual([]);
  });

  it('o que nenhuma anilha fecha fica de fora do desenho', () => {
    expect(anilhasPorLado(21, 20)).toEqual([]);
    expect(anilhasPorLado(43, 20)).toEqual([10, 1.25]);
  });
});
