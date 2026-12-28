import { describe, expect, it } from 'vitest';
import { formatarSerie, formatarSerieCurta, melhorSerie, type Serie } from '../src/db/serie';

function serie(weightKg: number | null, reps: number | null, durationSeconds: number | null = null): Serie {
  return { setNumber: 1, weightKg, reps, durationSeconds };
}

/** O espaço depois do × é fixo (ver o último teste de formatarSerieCurta); aqui ele vira comum para ler melhor. */
function escrita(texto: string): string {
  return texto.replaceAll('\u00a0', ' ');
}

describe('formatarSerie', () => {
  it('peso e reps viram "70 kg × 10"', () => {
    expect(escrita(formatarSerie(serie(70, 10), 'barbell'))).toBe('70 kg × 10');
  });

  it('peso quebrado usa vírgula', () => {
    expect(escrita(formatarSerie(serie(77.5, 8), 'barbell'))).toBe('77,5 kg × 8');
  });

  it('corpo sem carga vira só as repetições', () => {
    expect(escrita(formatarSerie(serie(null, 12), 'bodyweight'))).toBe('12 reps');
    expect(escrita(formatarSerie(serie(0, 12), 'bodyweight'))).toBe('12 reps');
  });

  it('corpo com carga mostra o que foi somado', () => {
    expect(escrita(formatarSerie(serie(5, 8), 'bodyweight'))).toBe('+5 kg × 8');
  });

  it('zero quilo em equipamento de verdade continua sendo um peso', () => {
    expect(escrita(formatarSerie(serie(0, 15), 'stack'))).toBe('0 kg × 15');
  });

  it('exercício sem equipamento definido mostra o que tiver', () => {
    expect(escrita(formatarSerie(serie(70, 10), null))).toBe('70 kg × 10');
    expect(escrita(formatarSerie(serie(null, 10), null))).toBe('10 reps');
    expect(escrita(formatarSerie(serie(70, null), null))).toBe('70 kg');
  });

  it('duração aparece sozinha ou junto do resto', () => {
    expect(escrita(formatarSerie(serie(null, null, 60), null))).toBe('60s');
    expect(escrita(formatarSerie(serie(70, null, 60), 'barbell'))).toBe('70 kg · 60s');
    expect(escrita(formatarSerie(serie(null, 10, 60), 'bodyweight'))).toBe('10 reps · 60s');
  });

  it('série sem nenhum número vira travessão, em vez de texto vazio', () => {
    expect(escrita(formatarSerie(serie(null, null), 'barbell'))).toBe('—');
  });
});

describe('formatarSerieCurta', () => {
  it('cabe no quadradinho: tira a unidade do peso', () => {
    expect(escrita(formatarSerieCurta(serie(80, 8), 'barbell'))).toBe('80 × 8');
    expect(escrita(formatarSerieCurta(serie(77.5, 12), 'barbell'))).toBe('77,5 × 12');
    expect(escrita(formatarSerieCurta(serie(5, 8), 'bodyweight'))).toBe('+5 × 8');
  });

  it('sem peso, mantém a palavra: um número solto não diz o que é', () => {
    expect(escrita(formatarSerieCurta(serie(null, 12), 'bodyweight'))).toBe('12 reps');
  });

  it('quando não cabe em uma linha, parte antes do ×, nunca entre o × e o número', () => {
    expect(formatarSerieCurta(serie(77.5, 12), 'barbell')).toBe('77,5 ×\u00a012');
  });
});

describe('melhorSerie', () => {
  it('é a de maior carga, não a última', () => {
    const melhor = melhorSerie([serie(70, 10), serie(80, 6), serie(60, 15)]);

    expect(melhor).toEqual(serie(80, 6));
  });

  it('com a mesma carga, é a de mais repetições', () => {
    const melhor = melhorSerie([serie(80, 6), serie(80, 8), serie(80, 7)]);

    expect(melhor).toEqual(serie(80, 8));
  });

  it('sem carga nenhuma, é a de mais repetições', () => {
    const melhor = melhorSerie([serie(null, 9), serie(null, 12), serie(null, 10)]);

    expect(melhor).toEqual(serie(null, 12));
  });

  it('lista vazia não tem melhor', () => {
    expect(melhorSerie([])).toBeUndefined();
  });
});
