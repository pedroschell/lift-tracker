import type { Equipamento } from './equipamento';
import { formatarNumero, type Serie } from './serie';

type ComEquipamento = {
  equipment: Equipamento | null;
  barWeightKg: number | null;
};

export type ExercicioComCarga = ComEquipamento & {
  alvoDeReps: number;
  feitas: Serie[];
  ultimaVez: Serie | undefined;
};

export type Carga = {
  pesoKg: number;
  reps: number;
};

/** Três algarismos: é o que cabe no número grande da tela, e bem menos do que o servidor aceita. */
const PESO_MAXIMO_KG = 999;
const REPS_MAXIMO = 99;

/**
 * O menor aumento que existe na academia: na barra, uma anilha de 1,25 de cada
 * lado; no halter, o par seguinte da estante; na máquina, uma placa.
 */
const PASSO_KG: Record<Equipamento, number> = {
  barbell: 2.5,
  dumbbell: 2,
  stack: 5,
  bodyweight: 2.5,
};
const PASSO_SEM_EQUIPAMENTO_KG = 2.5;

/** De onde partir quando o exercício nunca foi feito. */
const PESO_INICIAL_KG: Record<Equipamento, number> = {
  barbell: 20,
  dumbbell: 10,
  stack: 20,
  bodyweight: 0,
};
const PESO_INICIAL_SEM_EQUIPAMENTO_KG = 20;

/** Do que existe em uma academia comum, da maior para a menor. */
const ANILHAS_KG = [25, 20, 15, 10, 5, 2.5, 1.25];

function pesoMinimo(exercicio: ComEquipamento): number {
  if (exercicio.equipment === 'barbell') {
    return exercicio.barWeightKg ?? 0;
  }
  return 0;
}

function pesoInicial(exercicio: ComEquipamento): number {
  if (exercicio.equipment === null) {
    return PESO_INICIAL_SEM_EQUIPAMENTO_KG;
  }

  // Leg press e cavalinho têm barra de peso zero, e começar em zero não ajuda ninguém.
  if (exercicio.equipment === 'barbell' && exercicio.barWeightKg !== null && exercicio.barWeightKg > 0) {
    return exercicio.barWeightKg;
  }

  return PESO_INICIAL_KG[exercicio.equipment];
}

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.min(Math.max(valor, minimo), maximo);
}

/** Um toque no + ou no − do peso. */
export function ajustarPeso(exercicio: ComEquipamento, pesoKg: number, direcao: 1 | -1): number {
  let passo = PASSO_SEM_EQUIPAMENTO_KG;
  if (exercicio.equipment !== null) {
    passo = PASSO_KG[exercicio.equipment];
  }

  // Arredonda no centésimo: com uma barra de 35 libras, 15,88 + 2,5 dá 18,380000000000003.
  const novoPeso = Math.round((pesoKg + direcao * passo) * 100) / 100;

  return limitar(novoPeso, pesoMinimo(exercicio), PESO_MAXIMO_KG);
}

export function ajustarReps(reps: number, direcao: 1 | -1): number {
  return limitar(reps + direcao, 1, REPS_MAXIMO);
}

/**
 * O que a tela já traz preenchido. A última série de hoje vem antes do histórico
 * porque, dentro do treino, a próxima série quase sempre repete a anterior.
 */
export function sugerirCarga(exercicio: ExercicioComCarga): Carga {
  let referencia = exercicio.ultimaVez;
  if (exercicio.feitas.length > 0) {
    referencia = exercicio.feitas[exercicio.feitas.length - 1];
  }

  if (referencia === undefined) {
    return { pesoKg: pesoInicial(exercicio), reps: exercicio.alvoDeReps };
  }

  const pesoAnterior = referencia.weightKg ?? 0;
  return {
    pesoKg: limitar(pesoAnterior, pesoMinimo(exercicio), PESO_MAXIMO_KG),
    reps: referencia.reps ?? exercicio.alvoDeReps,
  };
}

/** No peso do corpo, "sem carga" é nulo: um zero viraria marca de 0 kg na evolução. */
export function pesoParaGravar(exercicio: ComEquipamento, pesoKg: number): number | null {
  if (exercicio.equipment === 'bodyweight' && pesoKg === 0) {
    return null;
  }
  return pesoKg;
}

/** O número grande da tela de carga e a unidade ao lado dele. */
export function mostradorDoPeso(exercicio: ComEquipamento, pesoKg: number): { valor: string; unidade: string } {
  if (exercicio.equipment === 'bodyweight') {
    if (pesoKg === 0) {
      return { valor: 'corpo', unidade: '' };
    }
    return { valor: `+${formatarNumero(pesoKg)}`, unidade: 'kg' };
  }

  if (exercicio.equipment === 'dumbbell') {
    return { valor: formatarNumero(pesoKg), unidade: 'kg cada' };
  }

  return { valor: formatarNumero(pesoKg), unidade: 'kg' };
}

/** As anilhas de um lado da barra, de dentro para fora, da mais pesada para a mais leve. */
export function anilhasPorLado(pesoKg: number, barraKg: number): number[] {
  const anilhas: number[] = [];
  let falta = (pesoKg - barraKg) / 2;

  for (const anilha of ANILHAS_KG) {
    while (falta >= anilha) {
      anilhas.push(anilha);
      falta = falta - anilha;
    }
  }

  return anilhas;
}
