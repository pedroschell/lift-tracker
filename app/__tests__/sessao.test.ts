import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, novoIdDeTeste } from './bancoNode';
import { aplicarSchema } from '../src/db/schema';
import { semear } from '../src/db/seed';
import {
  exerciciosDaRotina,
  finalizarSessao,
  iniciarSessao,
  registrarSerie,
  rotinas,
} from '../src/db/queries';
import type { Banco } from '../src/db/banco';
import { semearTreinos } from './treinosDeTeste';

const AGORA = new Date('2026-12-24T10:00:00.000Z');

describe('sessao de treino', () => {
  let banco: Banco;
  let idRotina: string;

  beforeEach(() => {
    banco = bancoDeTeste();
    aplicarSchema(banco);
    semear(banco);
    semearTreinos(banco);
    idRotina = rotinas(banco)[0].id;
  });

  it('iniciar sessao devolve o id e grava started_at', () => {
    const idSessao = iniciarSessao(banco, idRotina, novoIdDeTeste, AGORA);

    const encontradas = banco.consultar<{ started_at: string; finished_at: string | null }>(
      'select started_at, finished_at from session where id = ?',
      [idSessao],
    );

    expect(encontradas).toHaveLength(1);
    expect(encontradas[0].started_at).toBe(AGORA.toISOString());
    expect(encontradas[0].finished_at).toBeNull();
  });

  it('a sessao nasce pendente de sincronizacao', () => {
    const idSessao = iniciarSessao(banco, idRotina, novoIdDeTeste);

    const pendentes = banco.consultar<{ total: number }>(
      'select count(*) as total from session where id = ? and synced_at is null',
      [idSessao],
    );

    expect(pendentes[0].total).toBe(1);
  });

  it('exercicios da rotina vem na ordem de position', () => {
    const exercicios = exerciciosDaRotina(banco, idRotina);

    expect(exercicios).toHaveLength(5);
    expect(exercicios[0].name).toBe('Barra fixa');
    expect(exercicios[4].name).toBe('Rosca martelo');
    expect(exercicios[0].targetSets).toBe(4);
  });

  it('registrar serie grava peso, reps e synced_at nulo', () => {
    const idSessao = iniciarSessao(banco, idRotina, novoIdDeTeste);
    const idExercicio = exerciciosDaRotina(banco, idRotina)[0].exerciseId;

    registrarSerie(banco, {
      sessionId: idSessao,
      exerciseId: idExercicio,
      setNumber: 1,
      weightKg: 70,
      reps: 10,
      durationSeconds: null,
    }, novoIdDeTeste);

    const series = banco.consultar<{
      weight_kg: number | null;
      reps: number | null;
      synced_at: string | null;
    }>('select weight_kg, reps, synced_at from set_log where session_id = ?', [idSessao]);

    expect(series).toHaveLength(1);
    expect(series[0].weight_kg).toBe(70);
    expect(series[0].reps).toBe(10);
    expect(series[0].synced_at).toBeNull();
  });

  it('registrar a mesma serie de novo atualiza em vez de duplicar', () => {
    const idSessao = iniciarSessao(banco, idRotina, novoIdDeTeste);
    const idExercicio = exerciciosDaRotina(banco, idRotina)[0].exerciseId;
    const entrada = {
      sessionId: idSessao,
      exerciseId: idExercicio,
      setNumber: 1,
      weightKg: 70,
      reps: 10,
      durationSeconds: null,
    };

    registrarSerie(banco, entrada, novoIdDeTeste);
    registrarSerie(banco, { ...entrada, weightKg: 72.5 }, novoIdDeTeste);

    const series = banco.consultar<{ weight_kg: number | null }>(
      'select weight_kg from set_log where session_id = ?',
      [idSessao],
    );

    expect(series).toHaveLength(1);
    expect(series[0].weight_kg).toBe(72.5);
  });

  it('registrar de novo um número apagado revive a mesma linha', () => {
    const idSessao = iniciarSessao(banco, idRotina, novoIdDeTeste, AGORA);
    const idExercicio = exerciciosDaRotina(banco, idRotina)[0].exerciseId;
    const entrada = {
      sessionId: idSessao,
      exerciseId: idExercicio,
      setNumber: 1,
      weightKg: 70,
      reps: 10,
      durationSeconds: null,
    };
    registrarSerie(banco, entrada, novoIdDeTeste, AGORA);
    banco.rodar('update set_log set deleted_at = ?', [AGORA.toISOString()]);

    registrarSerie(banco, { ...entrada, reps: 8 }, novoIdDeTeste, AGORA);

    const series = banco.consultar('select reps, deleted_at from set_log');
    expect(series).toEqual([{ reps: 8, deleted_at: null }]);
  });

  it('a hora da serie e a que entrou por parametro', () => {
    const idSessao = iniciarSessao(banco, idRotina, novoIdDeTeste, AGORA);
    const idExercicio = exerciciosDaRotina(banco, idRotina)[0].exerciseId;

    registrarSerie(banco, {
      sessionId: idSessao,
      exerciseId: idExercicio,
      setNumber: 1,
      weightKg: 70,
      reps: 10,
      durationSeconds: null,
    }, novoIdDeTeste, AGORA);

    const series = banco.consultar('select done_at, updated_at from set_log');
    expect(series).toEqual([{ done_at: AGORA.toISOString(), updated_at: AGORA.toISOString() }]);
  });

  it('registrar serie sem peso e sem reps grava so a duracao', () => {
    const idSessao = iniciarSessao(banco, idRotina, novoIdDeTeste);
    const idExercicio = exerciciosDaRotina(banco, idRotina)[0].exerciseId;

    registrarSerie(banco, {
      sessionId: idSessao,
      exerciseId: idExercicio,
      setNumber: 1,
      weightKg: null,
      reps: null,
      durationSeconds: 60,
    }, novoIdDeTeste);

    const series = banco.consultar<{
      weight_kg: number | null;
      reps: number | null;
      duration_seconds: number | null;
    }>('select weight_kg, reps, duration_seconds from set_log where session_id = ?', [idSessao]);

    expect(series[0].weight_kg).toBeNull();
    expect(series[0].reps).toBeNull();
    expect(series[0].duration_seconds).toBe(60);
  });

  it('finalizar sessao grava a hora informada e deixa pendente de novo', () => {
    const idSessao = iniciarSessao(banco, idRotina, novoIdDeTeste, AGORA);
    const fimDoTreino = '2026-12-24T11:05:00.000Z';
    banco.rodar('update session set synced_at = ?', [AGORA.toISOString()]);

    finalizarSessao(banco, idSessao, fimDoTreino, AGORA);

    const encontradas = banco.consultar<{ finished_at: string | null; synced_at: string | null }>(
      'select finished_at, synced_at from session where id = ?',
      [idSessao],
    );

    expect(encontradas[0].finished_at).toBe(fimDoTreino);
    expect(encontradas[0].synced_at).toBeNull();
  });
});
