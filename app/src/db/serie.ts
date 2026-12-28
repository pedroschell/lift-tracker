import type { Equipamento } from './equipamento';

export type Serie = {
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
};

/** Espaço que não quebra: a linha pode partir antes do ×, nunca entre ele e o número. */
const VEZES = '×\u00a0';

export function formatarNumero(numero: number): string {
  return String(numero).replace('.', ',');
}

/** Nulo quando não há peso a mostrar: no peso do corpo, zero quer dizer "sem carga". */
function escreverPeso(serie: Serie, equipamento: Equipamento | null, unidade: string): string | null {
  if (serie.weightKg === null) {
    return null;
  }

  const peso = `${formatarNumero(serie.weightKg)}${unidade}`;

  if (equipamento === 'bodyweight') {
    if (serie.weightKg === 0) {
      return null;
    }
    return `+${peso}`;
  }

  return peso;
}

/**
 * Monta as partes que existem e junta, em vez de cair num texto padrão: série com
 * peso e sem repetições também é registro, e um travessão a esconderia.
 */
function escreverSerie(serie: Serie, equipamento: Equipamento | null, unidade: string): string {
  const partes: string[] = [];
  const peso = escreverPeso(serie, equipamento, unidade);

  if (peso !== null && serie.reps !== null) {
    partes.push(`${peso} ${VEZES}${serie.reps}`);
  } else {
    if (peso !== null) {
      partes.push(peso);
    }
    if (serie.reps !== null) {
      partes.push(`${serie.reps} reps`);
    }
  }

  if (serie.durationSeconds !== null) {
    partes.push(`${serie.durationSeconds}s`);
  }

  if (partes.length === 0) {
    return '—';
  }

  return partes.join(' · ');
}

/** "77,5 kg × 8", "+5 kg × 8" ou "12 reps". */
export function formatarSerie(serie: Serie, equipamento: Equipamento | null): string {
  return escreverSerie(serie, equipamento, ' kg');
}

/** A mesma série sem a unidade, para caber no quadradinho da tela de carga. */
export function formatarSerieCurta(serie: Serie, equipamento: Equipamento | null): string {
  return escreverSerie(serie, equipamento, '');
}

function maisForte(a: Serie, b: Serie): boolean {
  const cargaDeA = a.weightKg ?? 0;
  const cargaDeB = b.weightKg ?? 0;
  if (cargaDeA !== cargaDeB) {
    return cargaDeA > cargaDeB;
  }

  const repsDeA = a.reps ?? 0;
  const repsDeB = b.reps ?? 0;
  return repsDeA > repsDeB;
}

/**
 * A marca da sessão: a maior carga e, empatando, mais repetições. Sem carga
 * nenhuma sobra a comparação de repetições, que é a regra do peso do corpo.
 */
export function melhorSerie(series: Serie[]): Serie | undefined {
  let melhor: Serie | undefined = undefined;

  for (const serie of series) {
    if (melhor === undefined || maisForte(serie, melhor)) {
      melhor = serie;
    }
  }

  return melhor;
}
