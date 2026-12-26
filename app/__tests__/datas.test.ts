import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { diaCurto, diasEntre, mesmoDiaLocal } from '../src/db/datas';

/**
 * O fuso é o do aparelho, então o teste troca o fuso do processo. Sem isso, um
 * cálculo feito em UTC passaria aqui e erraria o dia de quem treina à noite.
 */
describe('datas no fuso do aparelho', () => {
  const fusoOriginal = process.env.TZ;

  beforeEach(() => {
    process.env.TZ = 'America/Sao_Paulo';
  });

  afterEach(() => {
    process.env.TZ = fusoOriginal;
  });

  it('22h e 8h do mesmo dia em São Paulo são o mesmo dia, mesmo caindo em dias diferentes em UTC', () => {
    const manha = new Date('2026-12-24T11:00:00.000Z');
    const noite = new Date('2026-12-25T01:00:00.000Z');

    expect(mesmoDiaLocal(manha, noite)).toBe(true);
  });

  it('23h50 e 0h10 são dias diferentes, mesmo a vinte minutos um do outro', () => {
    const antes = new Date('2026-12-25T02:50:00.000Z');
    const depois = new Date('2026-12-25T03:10:00.000Z');

    expect(mesmoDiaLocal(antes, depois)).toBe(false);
  });

  it('o mesmo par de horários muda de resposta quando o fuso muda', () => {
    const antes = new Date('2026-12-25T02:50:00.000Z');
    const depois = new Date('2026-12-25T03:10:00.000Z');

    process.env.TZ = 'Europe/Lisbon';

    expect(mesmoDiaLocal(antes, depois)).toBe(true);
  });

  it('diasEntre conta dias de calendário, não blocos de 24 horas', () => {
    const noite = new Date('2026-12-24T01:00:00.000Z'); // 23 dez, 22h
    const manhaSeguinte = new Date('2026-12-24T11:00:00.000Z'); // 24 dez, 8h

    expect(diasEntre(noite, manhaSeguinte)).toBe(1);
    expect(diasEntre(manhaSeguinte, manhaSeguinte)).toBe(0);
  });

  it('diasEntre não perde um dia na virada do horário de verão', () => {
    process.env.TZ = 'America/New_York';
    const antes = new Date('2026-03-07T17:00:00.000Z');
    const depois = new Date('2026-03-14T16:00:00.000Z');

    expect(diasEntre(antes, depois)).toBe(7);
  });

  it('diaCurto escreve o dia e o mês em português', () => {
    expect(diaCurto(new Date('2026-11-19T15:00:00.000Z'))).toBe('19 nov');
    expect(diaCurto(new Date('2026-12-03T15:00:00.000Z'))).toBe('3 dez');
    expect(diaCurto(new Date('2027-01-01T01:00:00.000Z'))).toBe('31 dez');
  });
});
