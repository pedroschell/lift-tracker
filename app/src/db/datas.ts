/**
 * O dia do treino é o do relógio de quem treina, nunca o de UTC: às 22h em São
 * Paulo já é amanhã em UTC, e a série da noite cairia no dia errado.
 */
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const DIA_EM_MS = 24 * 60 * 60 * 1000;

export function mesmoDiaLocal(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Dias de calendário entre as duas datas: de ontem à noite para hoje cedo é 1. */
export function diasEntre(inicio: Date, fim: Date): number {
  // O dia local remontado em UTC tira da conta a hora e a mudança de horário de verão.
  const diaInicial = Date.UTC(inicio.getFullYear(), inicio.getMonth(), inicio.getDate());
  const diaFinal = Date.UTC(fim.getFullYear(), fim.getMonth(), fim.getDate());
  return (diaFinal - diaInicial) / DIA_EM_MS;
}

/** "19 nov". Lista própria de meses: o nome não pode variar com o idioma do celular. */
export function diaCurto(data: Date): string {
  return `${data.getDate()} ${MESES[data.getMonth()]}`;
}

const DIAS_DA_SEMANA = [
  'no domingo',
  'na segunda',
  'na terça',
  'na quarta',
  'na quinta',
  'na sexta',
  'no sábado',
];

/** "hoje", "ontem", "na sexta" ou "em 12 dez": continua uma frase, por isso a preposição. */
export function quandoFoi(data: Date, agora: Date): string {
  const dias = diasEntre(data, agora);

  if (dias <= 0) {
    return 'hoje';
  }
  if (dias === 1) {
    return 'ontem';
  }
  // Com sete dias o nome seria o de hoje, e não daria para saber de qual semana.
  if (dias < 7) {
    return DIAS_DA_SEMANA[data.getDay()];
  }
  return `em ${diaCurto(data)}`;
}
