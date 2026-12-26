import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, novoIdDeTeste } from './bancoNode';
import { aplicarSchema } from '../src/db/schema';
import { semear } from '../src/db/seed';
import { iniciarSessao, rotinas } from '../src/db/queries';
import {
  concluirSerie,
  desfazerUltimaSerie,
  exercicioAvulso,
  proximoIncompleto,
  seriesDaSessao,
  sessaoDoDia,
  treinoDoDia,
  treinoEmAndamento,
  treinoOuPrimeiro,
} from '../src/db/sessaoDoDia';
import type { Banco } from '../src/db/banco';
import { semearTreinos } from './treinosDeTeste';

/** Hora no relógio de São Paulo, que é UTC-3. */
function em(diaEHora: string): Date {
  return new Date(`${diaEHora}:00.000-03:00`);
}

type LinhaDeSessao = {
  id: string;
  routine_id: string;
  started_at: string;
  finished_at: string | null;
  synced_at: string | null;
};

const fusoOriginal = process.env.TZ;

let banco: Banco;
let costas: string;
let peito: string;
let barraFixa: string;
let remada: string;

beforeEach(() => {
  process.env.TZ = 'America/Sao_Paulo';
  banco = bancoDeTeste();
  aplicarSchema(banco);
  semear(banco);
  semearTreinos(banco);
  costas = rotinas(banco)[0].id;
  peito = rotinas(banco)[1].id;
  barraFixa = idDoExercicio('Barra fixa');
  remada = idDoExercicio('Remada curvada');
});

afterEach(() => {
  process.env.TZ = fusoOriginal;
});

function idDoExercicio(nome: string): string {
  return banco.consultar<{ id: string }>('select id from exercise where name = ?', [nome])[0].id;
}

function sessoes(): LinhaDeSessao[] {
  return banco.consultar<LinhaDeSessao>(
    'select id, routine_id, started_at, finished_at, synced_at from session order by started_at',
  );
}

function concluir(routineId: string, exerciseId: string, weightKg: number | null, reps: number, agora: Date): void {
  concluirSerie(banco, { routineId, exerciseId, weightKg, reps }, novoIdDeTeste, agora);
}

function marcarTudoComoEnviado(): void {
  for (const tabela of ['session', 'set_log']) {
    banco.rodar(`update ${tabela} set synced_at = '2026-12-24T23:59:00.000Z'`);
  }
}

describe('sessão do dia', () => {
  it('antes da primeira série não existe sessão', () => {
    expect(sessaoDoDia(banco, costas, em('2026-12-24T08:00'))).toBeNull();
    expect(sessoes()).toEqual([]);
  });

  it('a primeira série concluída cria a sessão do treino escolhido', () => {
    concluir(costas, remada, 60, 10, em('2026-12-24T08:00'));

    expect(sessoes()).toHaveLength(1);
    expect(sessoes()[0]).toMatchObject({
      routine_id: costas,
      started_at: em('2026-12-24T08:00').toISOString(),
      finished_at: null,
    });
    expect(sessaoDoDia(banco, costas, em('2026-12-24T08:05'))).toBe(sessoes()[0].id);
  });

  it('as séries seguintes entram na mesma sessão, numeradas em ordem', () => {
    concluir(costas, remada, 60, 10, em('2026-12-24T08:00'));
    concluir(costas, remada, 62.5, 8, em('2026-12-24T08:03'));
    concluir(costas, barraFixa, null, 9, em('2026-12-24T08:06'));

    const sessao = sessoes()[0].id;
    expect(sessoes()).toHaveLength(1);
    expect(seriesDaSessao(banco, sessao, remada)).toEqual([
      { setNumber: 1, weightKg: 60, reps: 10, durationSeconds: null },
      { setNumber: 2, weightKg: 62.5, reps: 8, durationSeconds: null },
    ]);
    expect(seriesDaSessao(banco, sessao, barraFixa)).toEqual([
      { setNumber: 1, weightKg: null, reps: 9, durationSeconds: null },
    ]);
  });

  it('manhã e noite do mesmo dia são a mesma sessão, mesmo com UTC já no dia seguinte', () => {
    concluir(costas, remada, 60, 10, em('2026-12-24T08:00'));
    concluir(costas, remada, 60, 10, em('2026-12-24T22:00'));

    expect(sessoes()).toHaveLength(1);
  });

  it('treino que atravessa a meia-noite continua na mesma sessão', () => {
    concluir(costas, remada, 60, 10, em('2026-12-24T23:30'));
    concluir(costas, remada, 60, 10, em('2026-12-25T00:30'));

    expect(sessoes()).toHaveLength(1);
  });

  it('no dia seguinte, seis horas depois do começo, já é outra sessão', () => {
    concluir(costas, remada, 60, 10, em('2026-12-24T23:00'));

    expect(sessaoDoDia(banco, costas, em('2026-12-25T04:59'))).not.toBeNull();
    expect(sessaoDoDia(banco, costas, em('2026-12-25T05:00'))).toBeNull();
  });

  it('sessão com data no futuro, de um relógio errado, não é a de hoje', () => {
    concluir(costas, remada, 60, 10, em('2026-12-30T08:00'));

    expect(sessaoDoDia(banco, costas, em('2026-12-24T08:00'))).toBeNull();
  });

  it('outro treino no mesmo dia tem a própria sessão', () => {
    concluir(costas, remada, 60, 10, em('2026-12-24T08:00'));
    concluir(peito, idDoExercicio('Supino reto'), 80, 8, em('2026-12-24T18:00'));

    expect(sessoes().map((sessao) => sessao.routine_id)).toEqual([costas, peito]);
  });

  it('criar uma sessão finaliza as abertas, com a hora da última série de cada uma', () => {
    concluir(costas, remada, 60, 10, em('2026-12-22T08:00'));
    concluir(costas, remada, 60, 8, em('2026-12-22T08:40'));
    marcarTudoComoEnviado();

    concluir(costas, remada, 62.5, 8, em('2026-12-24T08:00'));

    expect(sessoes()[0].finished_at).toBe(em('2026-12-22T08:40').toISOString());
    expect(sessoes()[0].synced_at).toBeNull();
    expect(sessoes()[1].finished_at).toBeNull();
  });

  it('sessão aberta sem nenhuma série termina na hora em que começou', () => {
    iniciarSessao(banco, costas, novoIdDeTeste, em('2026-12-22T08:00'));

    concluir(costas, remada, 62.5, 8, em('2026-12-24T08:00'));

    expect(sessoes()[0].finished_at).toBe(em('2026-12-22T08:00').toISOString());
  });

  it('voltar a um treino já finalizado hoje reabre a sessão dele', () => {
    concluir(costas, remada, 60, 10, em('2026-12-24T08:00'));
    concluir(peito, idDoExercicio('Supino reto'), 80, 8, em('2026-12-24T10:00'));
    expect(sessoes()[0].finished_at).not.toBeNull();

    concluir(costas, remada, 60, 9, em('2026-12-24T11:00'));

    expect(sessoes()).toHaveLength(2);
    expect(sessoes()[0].finished_at).toBeNull();
  });

  it('se a série é recusada, nem a sessão fica para trás', () => {
    expect(() => concluir(costas, remada, -5, 10, em('2026-12-24T08:00'))).toThrow(RangeError);

    expect(sessoes()).toEqual([]);
  });
});

describe('desfazer e refazer série', () => {
  const HOJE = em('2026-12-24T08:00');

  it('apaga só a última concluída, com deleted_at, e deixa a exclusão pendente de envio', () => {
    concluir(costas, remada, 60, 10, HOJE);
    concluir(costas, remada, 65, 8, em('2026-12-24T08:03'));
    marcarTudoComoEnviado();
    const sessao = sessoes()[0].id;

    desfazerUltimaSerie(banco, sessao, remada, em('2026-12-24T08:04'));

    expect(seriesDaSessao(banco, sessao, remada).map((serie) => serie.setNumber)).toEqual([1]);
    const linhas = banco.consultar('select set_number, deleted_at, synced_at from set_log order by set_number');
    expect(linhas).toEqual([
      { set_number: 1, deleted_at: null, synced_at: '2026-12-24T23:59:00.000Z' },
      { set_number: 2, deleted_at: em('2026-12-24T08:04').toISOString(), synced_at: null },
    ]);
  });

  it('refazer revive a mesma linha, com os números novos', () => {
    concluir(costas, remada, 60, 10, HOJE);
    const sessao = sessoes()[0].id;
    const idOriginal = banco.consultar<{ id: string }>('select id from set_log')[0].id;

    desfazerUltimaSerie(banco, sessao, remada, HOJE);
    concluir(costas, remada, 57.5, 12, HOJE);

    expect(banco.consultar('select id, weight_kg, reps, deleted_at from set_log')).toEqual([
      { id: idOriginal, weight_kg: 57.5, reps: 12, deleted_at: null },
    ]);
  });

  it('cada mudança tem versão maior que a anterior, mesmo com o relógio parado', () => {
    concluir(costas, remada, 60, 10, HOJE);
    const sessao = sessoes()[0].id;
    const versao = (): string => banco.consultar<{ updated_at: string }>('select updated_at from set_log')[0].updated_at;
    const aoConcluir = versao();

    desfazerUltimaSerie(banco, sessao, remada, HOJE);
    const aoDesfazer = versao();
    concluir(costas, remada, 60, 10, HOJE);
    const aoRefazer = versao();

    expect(aoDesfazer > aoConcluir).toBe(true);
    expect(aoRefazer > aoDesfazer).toBe(true);
  });

  it('sem série para desfazer, não faz nada', () => {
    concluir(costas, remada, 60, 10, HOJE);
    const sessao = sessoes()[0].id;

    desfazerUltimaSerie(banco, sessao, barraFixa, HOJE);

    expect(seriesDaSessao(banco, sessao, remada)).toHaveLength(1);
  });
});

describe('treino do dia', () => {
  it('soma as séries previstas e as feitas do treino inteiro', () => {
    concluir(costas, remada, 60, 10, em('2026-12-24T08:00'));
    concluir(costas, barraFixa, null, 9, em('2026-12-24T08:06'));

    const treino = treinoDoDia(banco, costas, em('2026-12-24T08:10'));

    expect(treino.seriesPrevistas).toBe(17);
    expect(treino.seriesFeitas).toBe(2);
    expect(treino.exercicios.map((exercicio) => exercicio.feitas.length)).toEqual([1, 1, 0, 0, 0]);
  });

  it('série além do alvo não faz o treino passar do total', () => {
    for (let numero = 1; numero <= 6; numero = numero + 1) {
      concluir(costas, barraFixa, null, 9, em('2026-12-24T08:00'));
    }

    expect(treinoDoDia(banco, costas, em('2026-12-24T08:10')).seriesFeitas).toBe(4);
  });

  it('a última vez é a melhor série do treino anterior, sem contar o de hoje', () => {
    concluir(costas, remada, 60, 10, em('2026-12-22T08:00'));
    concluir(costas, remada, 65, 8, em('2026-12-22T08:05'));
    concluir(costas, remada, 65, 7, em('2026-12-22T08:10'));
    concluir(costas, remada, 90, 1, em('2026-12-24T08:00'));

    const treino = treinoDoDia(banco, costas, em('2026-12-24T08:10'));

    expect(treino.exercicios[1].ultimaVez).toMatchObject({ weightKg: 65, reps: 8 });
    expect(treino.exercicios[0].ultimaVez).toBeUndefined();
  });

  it('item sem alvo definido conta como 3 séries de 10', () => {
    banco.rodar('update routine_exercise set target_sets = null, target_reps = null where routine_id = ? and position = 1', [costas]);

    const treino = treinoDoDia(banco, costas, em('2026-12-24T08:10'));

    expect(treino.exercicios[0]).toMatchObject({ alvoDeSeries: 3, alvoDeReps: 10 });
    expect(treino.seriesPrevistas).toBe(16);
  });
});

describe('próximo exercício', () => {
  const AGORA = em('2026-12-24T08:00');

  function completar(exerciseId: string, series: number): void {
    for (let numero = 1; numero <= series; numero = numero + 1) {
      concluir(costas, exerciseId, 20, 10, AGORA);
    }
  }

  function proximoDepoisDe(exerciseId: string | null): string | undefined {
    const treino = treinoDoDia(banco, costas, AGORA);
    return proximoIncompleto(treino.exercicios, exerciseId)?.name;
  }

  it('é o primeiro da lista quando o treino está começando', () => {
    expect(proximoDepoisDe(null)).toBe('Barra fixa');
  });

  it('segue a ordem da lista e pula o que já está feito', () => {
    completar(barraFixa, 4);
    completar(remada, 4);

    expect(proximoDepoisDe(barraFixa)).toBe('Remada baixa');
  });

  it('no fim da lista, volta para o que ficou para trás', () => {
    completar(idDoExercicio('Rosca martelo'), 3);

    expect(proximoDepoisDe(idDoExercicio('Rosca martelo'))).toBe('Barra fixa');
  });

  it('depois de um exercício de fora do treino, volta para o começo da lista', () => {
    completar(barraFixa, 4);

    expect(proximoDepoisDe(idDoExercicio('Supino reto'))).toBe('Remada curvada');
  });

  it('com tudo feito, não há próximo', () => {
    for (const exercicio of treinoDoDia(banco, costas, AGORA).exercicios) {
      completar(exercicio.exerciseId, exercicio.alvoDeSeries);
    }

    expect(proximoDepoisDe(remada)).toBeUndefined();
  });
});

describe('exercício fora do treino', () => {
  it('pode ser feito mesmo assim: as séries aparecem nele e não mexem no total do treino', () => {
    const supino = idDoExercicio('Supino reto');
    concluir(costas, supino, 80, 8, em('2026-12-22T08:00'));
    concluir(costas, supino, 82.5, 8, em('2026-12-24T08:00'));

    const treino = treinoDoDia(banco, costas, em('2026-12-24T08:10'));
    const avulso = exercicioAvulso(banco, supino, treino.sessionId);

    expect(avulso).toMatchObject({
      name: 'Supino reto',
      alvoDeSeries: 3,
      alvoDeReps: 10,
      feitas: [{ weightKg: 82.5 }],
      ultimaVez: { weightKg: 80 },
    });
    expect(treino.seriesFeitas).toBe(0);
  });

  it('exercício que não existe mais devolve indefinido', () => {
    expect(exercicioAvulso(banco, 'nao-existe', null)).toBeUndefined();
  });
});

describe('treino em andamento', () => {
  it('é o treino da sessão mais recente de hoje, para o app reabrir nele', () => {
    expect(treinoEmAndamento(banco, em('2026-12-24T08:00'))).toBeNull();

    concluir(costas, remada, 60, 10, em('2026-12-24T08:00'));
    concluir(peito, idDoExercicio('Supino reto'), 80, 8, em('2026-12-24T18:00'));

    expect(treinoEmAndamento(banco, em('2026-12-24T18:05'))).toBe(peito);
    expect(treinoEmAndamento(banco, em('2026-12-26T08:00'))).toBeNull();
  });

  it('treino apagado não volta a abrir', () => {
    concluir(costas, remada, 60, 10, em('2026-12-24T08:00'));
    banco.rodar('update routine set deleted_at = ? where id = ?', [em('2026-12-24T08:01').toISOString(), costas]);

    expect(treinoEmAndamento(banco, em('2026-12-24T08:05'))).toBeNull();
  });
});

describe('treino escolhido que pode ter sumido', () => {
  function apagar(routineId: string): void {
    banco.rodar('update routine set deleted_at = ? where id = ?', ['2026-12-24T12:00:00.000Z', routineId]);
  }

  it('enquanto existe, é ele mesmo', () => {
    expect(treinoOuPrimeiro(banco, peito)).toBe(peito);
  });

  it('apagado em outro aparelho, dá lugar ao primeiro que sobrou', () => {
    apagar(costas);

    expect(treinoOuPrimeiro(banco, costas)).toBe(peito);
  });

  it('sem nenhum pedido, é o primeiro', () => {
    expect(treinoOuPrimeiro(banco, null)).toBe(costas);
  });

  it('sem treino nenhum, fica vazio em vez de apontar para um que não existe', () => {
    for (const rotina of rotinas(banco)) {
      apagar(rotina.id);
    }

    expect(treinoOuPrimeiro(banco, costas)).toBe('');
  });
});
