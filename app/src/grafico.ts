/**
 * As contas do gráfico de evolução, separadas do desenho para dar para testar sem
 * abrir a tela. As medidas são em pixels, com o zero no canto de cima.
 */
const MARGEM_LATERAL = 22;
const TOPO = 54;
const BASE = 180;

const LETRA = 14;
const LETRA_DO_ULTIMO = 17;
const LETRA_DA_DATA = 12.5;

/** Do centro do ponto até o pé do número escrito em cima dele. */
const FOLGA = 19;
const FOLGA_DO_ULTIMO = 26;

/** Quando a linha sobe, o número recua um pouco para a esquerda, sempre. */
const RECUO_NA_SUBIDA = 7;

/** Mais que isso, e o número deixa de parecer do ponto dele: melhor ir para baixo. */
const DESVIO_MAXIMO = 8;

/** Metade da espessura da linha, medida na diagonal, e mais um respiro. */
const DISTANCIA_DA_LINHA = 6;

export type Ponto = {
  x: number;
  y: number;
  ultimo: boolean;
  /** Centro do número na horizontal. */
  numeroX: number;
  /** Linha em que o número se apoia, em cima ou embaixo do ponto. */
  numeroPe: number;
};

export function tamanhoDoNumero(ultimo: boolean, escala: number): number {
  if (ultimo) {
    return LETRA_DO_ULTIMO * escala;
  }
  return LETRA * escala;
}

export function tamanhoDaData(escala: number): number {
  return LETRA_DA_DATA * escala;
}

/** Os algarismos da Rubik têm cerca de dois terços do tamanho da letra; a vírgula, um quarto. */
export function larguraDoNumero(texto: string, tamanho: number): number {
  let largura = 0;
  for (const caractere of texto) {
    if (caractere === ',') {
      largura = largura + 0.28 * tamanho;
    } else {
      largura = largura + 0.67 * tamanho;
    }
  }
  return largura;
}

/** Da base dos pontos até embaixo: cabe o número do último ponto e, sob ele, a data. */
export function alturaDoGrafico(escala: number): number {
  return Math.ceil(BASE + FOLGA_DO_ULTIMO + tamanhoDoNumero(true, escala) * 0.75 + tamanhoDaData(escala) * 1.4);
}

/**
 * Quanto o número pode avançar para o lado do vizinho antes de a linha encostar
 * nele. Só atrapalha a linha que sobe, porque o número está em cima do ponto.
 */
function espacoAteALinha(folga: number, distancia: number, subida: number): number {
  if (subida <= 0) {
    return Infinity;
  }
  return (folga * distancia) / subida - DISTANCIA_DA_LINHA;
}

export function montarGrafico(valores: number[], textos: string[], largura: number, escala: number): Ponto[] {
  const ultimoIndice = valores.length - 1;
  const menor = Math.min(...valores);
  const maior = Math.max(...valores);

  const xDe = (indice: number): number => {
    if (ultimoIndice === 0) {
      return largura / 2;
    }
    return MARGEM_LATERAL + (indice * (largura - 2 * MARGEM_LATERAL)) / ultimoIndice;
  };

  const yDe = (indice: number): number => {
    if (maior === menor) {
      return (TOPO + BASE) / 2;
    }
    return BASE - ((valores[indice] - menor) / (maior - menor)) * (BASE - TOPO);
  };

  const pontos: Ponto[] = [];

  for (let indice = 0; indice <= ultimoIndice; indice = indice + 1) {
    const x = xDe(indice);
    const y = yDe(indice);
    const ultimo = indice === ultimoIndice;
    const tamanho = tamanhoDoNumero(ultimo, escala);
    const metade = larguraDoNumero(textos[indice], tamanho) / 2;

    let folga = FOLGA;
    if (ultimo) {
      folga = FOLGA_DO_ULTIMO;
    }

    let espacoAEsquerda = Infinity;
    let linhaDesceAEsquerda = false;
    if (indice > 0) {
      espacoAEsquerda = espacoAteALinha(folga, x - xDe(indice - 1), y - yDe(indice - 1));
      linhaDesceAEsquerda = yDe(indice - 1) > y;
    }

    let espacoADireita = Infinity;
    let linhaDesceADireita = false;
    if (ultimo === false) {
      espacoADireita = espacoAteALinha(folga, xDe(indice + 1) - x, y - yDe(indice + 1));
      linhaDesceADireita = yDe(indice + 1) > y;
    }

    // Positivo empurra o número para a direita, negativo para a esquerda.
    let desvio = 0;
    if (espacoAEsquerda < metade) {
      desvio = metade - espacoAEsquerda;
    } else if (espacoADireita < Infinity) {
      desvio = Math.min(espacoADireita - metade, -RECUO_NA_SUBIDA);
    }

    const cabeEmCima = metade + desvio <= espacoADireita && metade - desvio <= espacoAEsquerda;
    const longeDoPonto = cabeEmCima === false || Math.abs(desvio) > DESVIO_MAXIMO;
    const livreEmbaixo = linhaDesceAEsquerda === false && linhaDesceADireita === false;

    if (longeDoPonto && livreEmbaixo) {
      pontos.push({ x, y, ultimo, numeroX: x, numeroPe: y + folga + tamanho * 0.7 });
    } else {
      pontos.push({ x, y, ultimo, numeroX: x + desvio, numeroPe: y - folga });
    }
  }

  return pontos;
}
