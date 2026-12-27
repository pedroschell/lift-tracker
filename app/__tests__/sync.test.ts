import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bancoDeTeste, novoIdDeTeste } from './bancoNode';
import { CONFIG, cursorLocal, servidorFalso, type ServidorFalso } from './syncServidorFalso';
import { aplicarSchema } from '../src/db/schema';
import { semear } from '../src/db/seed';
import { atualizarLinha, exerciciosDaRotina, iniciarSessao, registrarSerie, rotinas } from '../src/db/queries';
import {
  coletarPendentes,
  contarPendentes,
  sincronizar,
  type Rede,
  type Resposta,
  type ResultadoSync,
} from '../src/sync/queue';
import { TABELAS } from '../src/sync/tabelas';
import type { Banco } from '../src/db/banco';
import { semearTreinos } from './treinosDeTeste';

const redeCaida: Rede = async () => {
  throw new TypeError('Network request failed');
};

function redeQueResponde(resposta: Resposta): Rede {
  return async () => resposta;
}

describe('fila de sincronizacao', () => {
  let banco: Banco;
  let idSessao: string;
  let servidor: ServidorFalso;

  function sincronizarPor(rede: Rede): Promise<ResultadoSync> {
    return sincronizar(banco, CONFIG, rede, () => {});
  }

  /** O GET responde normal e só o POST recebe esta resposta. */
  function envioQueResponde(resposta: Resposta): Rede {
    return async (pedido) => {
      if (pedido.metodo === 'POST') {
        return resposta;
      }
      return servidor.rede(pedido);
    };
  }

  beforeEach(() => {
    servidor = servidorFalso();
    banco = bancoDeTeste();
    aplicarSchema(banco);
    semear(banco);
    semearTreinos(banco);
    const idRotina = rotinas(banco)[0].id;
    idSessao = iniciarSessao(banco, idRotina, novoIdDeTeste);
    const idExercicio = exerciciosDaRotina(banco, idRotina)[0].exerciseId;
    registrarSerie(banco, {
      sessionId: idSessao,
      exerciseId: idExercicio,
      setNumber: 1,
      weightKg: 70,
      reps: 10,
      durationSeconds: null,
    }, novoIdDeTeste);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('o lote inclui exercise, routine e routine_exercise, nao so as sessoes', () => {
    const lote = coletarPendentes(banco);

    expect(lote.exercises).toHaveLength(46);
    expect(lote.routines).toHaveLength(3);
    expect(lote.routine_exercises).toHaveLength(16);
    expect(lote.sessions).toHaveLength(1);
    expect(lote.set_logs).toHaveLength(1);
  });

  it('o lote usa as chaves em snake_case que a API espera', () => {
    const lote = coletarPendentes(banco);

    expect(Object.keys(lote.set_logs[0]).sort()).toEqual(
      ['deleted_at', 'done_at', 'duration_seconds', 'exercise_id', 'id', 'reps', 'session_id', 'set_number', 'updated_at', 'weight_kg'].sort(),
    );
  });

  it('toda coluna das cinco tabelas trafega, menos user_id e synced_at', () => {
    // Coluna nova no schema que não entre na lista seria apagada no servidor a cada envio.
    for (const tabela of TABELAS) {
      const noBanco = banco.consultar<{ name: string }>(`pragma table_info(${tabela.nome})`);
      const esperadas = noBanco
        .map((coluna) => coluna.name)
        .filter((nome) => nome !== 'user_id' && nome !== 'synced_at');

      expect([...tabela.colunas].sort()).toEqual(esperadas.sort());
    }
  });

  it('o lote leva equipamento, peso da barra e ordem do treino', () => {
    const lote = coletarPendentes(banco);
    const supino = lote.exercises.find((exercicio) => exercicio.name === 'Supino reto');

    expect(supino).toMatchObject({ equipment: 'barbell', bar_weight_kg: 20 });
    expect(lote.routines.map((rotina) => rotina.position).sort()).toEqual([1, 2, 3]);
  });

  it('marca synced_at depois do 200 e nao reenvia na chamada seguinte', async () => {
    const primeira = await sincronizarPor(servidor.rede);
    const segunda = await sincronizarPor(servidor.rede);

    expect(primeira).toEqual({ ok: true, enviadas: 67, recebidas: 0 });
    expect(segunda).toEqual({ ok: true, enviadas: 0, recebidas: 0 });
  });

  it('envia so as linhas com synced_at nulo', async () => {
    await sincronizarPor(servidor.rede);

    const idRotina = rotinas(banco)[0].id;
    const idExercicio = exerciciosDaRotina(banco, idRotina)[0].exerciseId;
    registrarSerie(banco, {
      sessionId: idSessao,
      exerciseId: idExercicio,
      setNumber: 2,
      weightKg: 72.5,
      reps: 8,
      durationSeconds: null,
    }, novoIdDeTeste);

    const lote = coletarPendentes(banco);

    expect(lote.set_logs).toHaveLength(1);
    expect(lote.exercises).toHaveLength(0);
  });

  it('sem rede, devolve ok:false motivo rede e nao lanca', async () => {
    const resultado = await sincronizarPor(redeCaida);

    expect(resultado).toEqual({ ok: false, motivo: 'rede' });
  });

  it('sem rede, as linhas continuam pendentes', async () => {
    await sincronizarPor(redeCaida);

    const lote = coletarPendentes(banco);

    expect(lote.set_logs).toHaveLength(1);
    expect(lote.sessions).toHaveLength(1);
  });

  it('cada resposta de erro vira um motivo, na leitura e no envio, e nada e marcado', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const casos = [
      { status: 400, motivo: 'recusado' },
      { status: 401, motivo: 'token' },
      { status: 404, motivo: 'servidor' },
      { status: 500, motivo: 'servidor' },
    ];

    for (const { status, motivo } of casos) {
      const erro = { status, body: { erro: 'reps precisa estar entre 0 e 999' } };

      expect(await sincronizarPor(redeQueResponde(erro))).toEqual({ ok: false, motivo });
      expect(await sincronizarPor(envioQueResponde(erro))).toEqual({ ok: false, motivo });
      expect(coletarPendentes(banco).set_logs).toHaveLength(1);
    }
  });

  it('lote recusado deixa no log o motivo que o servidor deu', async () => {
    const avisos = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await sincronizarPor(envioQueResponde({ status: 400, body: { erro: 'reps precisa estar entre 0 e 999' } }));

    expect(String(avisos.mock.calls)).toContain('reps precisa estar entre 0 e 999');
  });

  it('200 que nao veio da API nao marca nada como enviado', async () => {
    // Wi-Fi com página de login responde 200 a qualquer endereço, com o HTML dela.
    const paginaDeLogin = { status: 200, body: null };
    const outroJson = { status: 200, body: { ok: true } };
    const avisos = vi.spyOn(console, 'warn').mockImplementation(() => {});

    for (const resposta of [paginaDeLogin, outroJson]) {
      expect(await sincronizarPor(redeQueResponde(resposta))).toEqual({ ok: false, motivo: 'servidor' });
      expect(await sincronizarPor(envioQueResponde(resposta))).toEqual({ ok: false, motivo: 'servidor' });
      expect(coletarPendentes(banco).set_logs).toHaveLength(1);
    }
    // Aqui é a rede, e não defeito do aplicativo: o log fica para o que é inesperado.
    expect(avisos).not.toHaveBeenCalled();
  });

  it('nada pendente so pergunta o que mudou, sem enviar', async () => {
    await sincronizarPor(servidor.rede);
    servidor.chamadas.length = 0;

    await sincronizarPor(servidor.rede);

    expect(servidor.chamadas).toEqual(['GET 0']);
  });

  it('guarda o cursor da leitura, e nao o do envio, numa linha so', async () => {
    await sincronizarPor(servidor.rede);
    // O POST devolveu 67, mas nenhuma leitura chegou lá ainda.
    expect(cursorLocal(banco)).toBe(0);

    await sincronizarPor(servidor.rede);
    expect(cursorLocal(banco)).toBe(67);
    expect(banco.consultar('select id from sync_state')).toHaveLength(1);
  });

  it('a hora do ultimo envio so anda quando a sincronizacao termina', async () => {
    function ultimoSync(): string | null {
      return banco.consultar<{ ultimo_sync: string | null }>('select ultimo_sync from sync_state')[0].ultimo_sync;
    }

    await sincronizarPor(envioQueResponde({ status: 500, body: null }));
    expect(ultimoSync()).toBeNull();

    await sincronizarPor(servidor.rede);
    expect(ultimoSync()).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
  });

  it('pendentes conta o que a pessoa mudou, e nao a semente que ja vem no aplicativo', async () => {
    const recemInstalado = bancoDeTeste();
    aplicarSchema(recemInstalado);
    semear(recemInstalado);
    semearTreinos(recemInstalado);
    expect(contarPendentes(recemInstalado)).toBe(0);

    atualizarLinha(recemInstalado, 'routine', rotinas(recemInstalado)[0].id, { name: 'Costas' }, new Date());
    expect(contarPendentes(recemInstalado)).toBe(1);

    // A sessão e a série do beforeEach.
    expect(contarPendentes(banco)).toBe(2);
    await sincronizarPor(servidor.rede);
    expect(contarPendentes(banco)).toBe(0);
  });

  it('serie sem peso, sem reps e sem duracao nao e gravada', () => {
    const idRotina = rotinas(banco)[0].id;
    const idExercicio = exerciciosDaRotina(banco, idRotina)[0].exerciseId;
    const antes = coletarPendentes(banco).set_logs.length;

    registrarSerie(banco, {
      sessionId: idSessao,
      exerciseId: idExercicio,
      setNumber: 9,
      weightKg: null,
      reps: null,
      durationSeconds: null,
    }, novoIdDeTeste);

    expect(coletarPendentes(banco).set_logs).toHaveLength(antes);
  });

  it('peso acima do que o Postgres aceita e recusado no aparelho, antes de entrar na fila', () => {
    const idRotina = rotinas(banco)[0].id;
    const idExercicio = exerciciosDaRotina(banco, idRotina)[0].exerciseId;
    const antes = coletarPendentes(banco).set_logs.length;

    // numeric(6,2) no Postgres estoura acima de 9999,99. Se a linha entrar na
    // fila, o lote inteiro passa a falhar para sempre e o backup para calado.
    expect(() => {
      registrarSerie(banco, {
        sessionId: idSessao,
        exerciseId: idExercicio,
        setNumber: 8,
        weightKg: 70000,
        reps: 10,
        durationSeconds: null,
      }, novoIdDeTeste);
    }).toThrow(RangeError);

    expect(coletarPendentes(banco).set_logs).toHaveLength(antes);
  });
});
