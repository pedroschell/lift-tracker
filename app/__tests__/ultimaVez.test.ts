import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, novoIdDeTeste } from './bancoNode';
import { aplicarSchema } from '../src/db/schema';
import { semear } from '../src/db/seed';
import { exerciciosDaRotina, registrarSerie, rotinas } from '../src/db/queries';
import { seriesDaUltimaVez } from '../src/db/ultimaVez';
import { USUARIO_FIXO, type Banco } from '../src/db/banco';
import { semearTreinos } from './treinosDeTeste';

describe('seriesDaUltimaVez', () => {
  let banco: Banco;
  let idRotina: string;
  let idExercicio: string;

  beforeEach(() => {
    banco = bancoDeTeste();
    aplicarSchema(banco);
    semear(banco);
    semearTreinos(banco);
    idRotina = rotinas(banco)[0].id;
    idExercicio = exerciciosDaRotina(banco, idRotina)[0].exerciseId;
  });

  /** Sessao com data controlada: a ordem por started_at e o que decide. */
  function sessaoEm(iso: string): string {
    const id = globalThis.crypto.randomUUID();
    banco.rodar(
      `insert into session (id, user_id, routine_id, started_at, finished_at,
                            updated_at, deleted_at, synced_at)
       values (?, ?, ?, ?, null, ?, null, null)`,
      [id, USUARIO_FIXO, idRotina, iso, iso],
    );
    return id;
  }

  it('devolve as series da ultima sessao em que o exercicio apareceu', () => {
    const antiga = sessaoEm('2026-11-01T10:00:00.000Z');
    const recente = sessaoEm('2026-11-20T10:00:00.000Z');
    const atual = sessaoEm('2026-12-09T10:00:00.000Z');

    registrarSerie(banco, { sessionId: antiga, exerciseId: idExercicio, setNumber: 1, weightKg: 60, reps: 12, durationSeconds: null }, novoIdDeTeste);
    registrarSerie(banco, { sessionId: recente, exerciseId: idExercicio, setNumber: 1, weightKg: 70, reps: 10, durationSeconds: null }, novoIdDeTeste);
    registrarSerie(banco, { sessionId: recente, exerciseId: idExercicio, setNumber: 2, weightKg: 72.5, reps: 8, durationSeconds: null }, novoIdDeTeste);

    const anteriores = seriesDaUltimaVez(banco, idExercicio, atual);

    expect(anteriores).toHaveLength(2);
    expect(anteriores[0]).toEqual({ setNumber: 1, weightKg: 70, reps: 10, durationSeconds: null });
    expect(anteriores[1].weightKg).toBe(72.5);
  });

  it('nunca devolve series da sessao atual', () => {
    const atual = sessaoEm('2026-12-09T10:00:00.000Z');
    registrarSerie(banco, { sessionId: atual, exerciseId: idExercicio, setNumber: 1, weightKg: 80, reps: 6, durationSeconds: null }, novoIdDeTeste);

    const anteriores = seriesDaUltimaVez(banco, idExercicio, atual);

    expect(anteriores).toHaveLength(0);
  });

  it('antes da primeira serie do dia nao ha sessao atual, e o historico aparece mesmo assim', () => {
    const anterior = sessaoEm('2026-11-20T10:00:00.000Z');
    registrarSerie(banco, { sessionId: anterior, exerciseId: idExercicio, setNumber: 1, weightKg: 70, reps: 10, durationSeconds: null }, novoIdDeTeste);

    const anteriores = seriesDaUltimaVez(banco, idExercicio, null);

    expect(anteriores).toEqual([{ setNumber: 1, weightKg: 70, reps: 10, durationSeconds: null }]);
  });

  it('devolve lista vazia quando o exercicio nunca foi treinado', () => {
    const atual = sessaoEm('2026-12-09T10:00:00.000Z');

    const anteriores = seriesDaUltimaVez(banco, idExercicio, atual);

    expect(anteriores).toEqual([]);
  });

  it('ignora series com deleted_at preenchido', () => {
    const anterior = sessaoEm('2026-11-20T10:00:00.000Z');
    const atual = sessaoEm('2026-12-09T10:00:00.000Z');
    registrarSerie(banco, { sessionId: anterior, exerciseId: idExercicio, setNumber: 1, weightKg: 70, reps: 10, durationSeconds: null }, novoIdDeTeste);
    banco.rodar('update set_log set deleted_at = ? where session_id = ?', ['2026-11-21T10:00:00.000Z', anterior]);

    const anteriores = seriesDaUltimaVez(banco, idExercicio, atual);

    expect(anteriores).toEqual([]);
  });

  it('preserva peso nulo, para a barra fixa', () => {
    const anterior = sessaoEm('2026-11-20T10:00:00.000Z');
    const atual = sessaoEm('2026-12-09T10:00:00.000Z');
    registrarSerie(banco, { sessionId: anterior, exerciseId: idExercicio, setNumber: 1, weightKg: null, reps: 10, durationSeconds: null }, novoIdDeTeste);

    const anteriores = seriesDaUltimaVez(banco, idExercicio, atual);

    expect(anteriores[0].weightKg).toBeNull();
    expect(anteriores[0].reps).toBe(10);
  });

  it('escolhe a sessao, nao a serie mais recente solta', () => {
    const antiga = sessaoEm('2026-11-01T10:00:00.000Z');
    const recente = sessaoEm('2026-11-20T10:00:00.000Z');
    const atual = sessaoEm('2026-12-09T10:00:00.000Z');

    registrarSerie(banco, { sessionId: recente, exerciseId: idExercicio, setNumber: 1, weightKg: 70, reps: 10, durationSeconds: null }, novoIdDeTeste);
    // Serie gravada depois, mas pertencente a sessao antiga: done_at e mais novo.
    registrarSerie(banco, { sessionId: antiga, exerciseId: idExercicio, setNumber: 1, weightKg: 60, reps: 12, durationSeconds: null }, novoIdDeTeste);

    const anteriores = seriesDaUltimaVez(banco, idExercicio, atual);

    expect(anteriores).toHaveLength(1);
    expect(anteriores[0].weightKg).toBe(70);
  });
});
