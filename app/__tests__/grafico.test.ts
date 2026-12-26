import { describe, expect, it } from 'vitest';
import { alturaDoGrafico, larguraDoNumero, montarGrafico, tamanhoDoNumero, type Ponto } from '../src/grafico';

/** Larguras úteis em celular de 360, 390 e 412, já sem os 20 de margem de cada lado. */
const LARGURAS = [320, 350, 372];

/** Metade da espessura da linha: um número a menos que isso já encosta. */
const MEIA_LINHA = 3;

function textoDe(valor: number): string {
  return String(valor).replace('.', ',');
}

function montar(valores: number[], largura = 350, escala = 1): Ponto[] {
  return montarGrafico(valores, valores.map(textoDe), largura, escala);
}

/**
 * Confere por fora: caminha pela linha de ponta a ponta e mede a distância até a
 * caixa de cada número. Não usa a conta que o gráfico fez para posicionar.
 */
function numerosAtropelados(valores: number[], largura: number, escala: number): string[] {
  const pontos = montar(valores, largura, escala);
  const atropelados: string[] = [];

  pontos.forEach((ponto, indice) => {
    const tamanho = tamanhoDoNumero(ponto.ultimo, escala);
    const metade = larguraDoNumero(textoDe(valores[indice]), tamanho) / 2;
    const esquerda = ponto.numeroX - metade;
    const direita = ponto.numeroX + metade;
    const topo = ponto.numeroPe - tamanho * 0.7;

    for (let trecho = 1; trecho < pontos.length; trecho = trecho + 1) {
      const de = pontos[trecho - 1];
      const ate = pontos[trecho];
      for (let passo = 0; passo <= 400; passo = passo + 1) {
        const x = de.x + ((ate.x - de.x) * passo) / 400;
        const y = de.y + ((ate.y - de.y) * passo) / 400;
        const longeX = Math.max(esquerda - x, 0, x - direita);
        const longeY = Math.max(topo - y, 0, y - ponto.numeroPe);
        if (Math.hypot(longeX, longeY) < MEIA_LINHA) {
          atropelados.push(`${textoDe(valores[indice])} no trecho ${trecho}`);
          return;
        }
      }
    }
  });

  return atropelados;
}

describe('montarGrafico', () => {
  it('o maior valor fica no topo, o menor na base, e os pontos ocupam a largura toda', () => {
    const pontos = montar([70, 72.5, 75, 80]);

    expect(pontos[0]).toMatchObject({ x: 22, y: 180 });
    expect(pontos[3]).toMatchObject({ x: 328, y: 54, ultimo: true });
    expect(pontos[1].x - pontos[0].x).toBeCloseTo(102);
  });

  it('com um registro só, o ponto fica no meio em vez de num canto', () => {
    expect(montar([80])).toEqual([
      expect.objectContaining({ x: 175, y: 117, numeroX: 175, ultimo: true }),
    ]);
  });

  it('carga que não mudou vira uma linha reta no meio', () => {
    expect(montar([80, 80, 80]).map((ponto) => ponto.y)).toEqual([117, 117, 117]);
  });

  it('sem registro não há ponto', () => {
    expect(montar([])).toEqual([]);
  });

  it('a linha nunca passa por cima de um número', () => {
    const historias = [
      [70, 72.5, 75, 77.5, 77.5, 80],
      [80, 77.5, 75, 72.5, 70, 67.5],
      [77.5, 80, 77.5, 80, 77.5, 80],
      [80, 77.5, 80, 77.5, 80, 77.5],
      [102.5, 60, 60, 102.5, 102.5, 60],
      [60, 60, 102.5, 60, 60, 60],
      [100, 102.5, 112.5, 112.5, 100, 112.5],
      [12, 14],
      [14, 12],
      [122.5, 120, 122.5],
      [0, 5, 0, 0, 7.5, 0],
    ];

    for (const valores of historias) {
      for (const largura of LARGURAS) {
        for (const escala of [1, 1.3]) {
          const atropelados = numerosAtropelados(valores, largura, escala);
          expect(atropelados, `${valores.join(' ')} em ${largura} com letra ${escala}`).toEqual([]);
        }
      }
    }
  });

  it('todo número cabe na altura do gráfico, sem encostar nas datas', () => {
    for (const escala of [1, 1.3]) {
      for (const valores of [[60, 80, 60], [80, 60, 80], [80, 70, 60]]) {
        for (const ponto of montar(valores, 350, escala)) {
          expect(ponto.numeroPe - tamanhoDoNumero(ponto.ultimo, escala)).toBeGreaterThanOrEqual(0);
          expect(ponto.numeroPe).toBeLessThan(alturaDoGrafico(escala) - 16 * escala);
        }
      }
    }
  });
});
