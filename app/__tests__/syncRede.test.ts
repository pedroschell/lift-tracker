import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configDoAmbiente, redePorFetch } from '../src/sync/rede';
import type { Pedido } from '../src/sync/queue';

const LEITURA: Pedido = { metodo: 'GET', url: 'http://servidor-de-teste/api/changes?since=0', token: 'segredo' };

const ENVIO: Pedido = {
  metodo: 'POST',
  url: 'http://servidor-de-teste/api/sync',
  token: 'segredo',
  corpo: { exercises: [], routines: [], routine_exercises: [], sessions: [], set_logs: [] },
};

/** Só termina se alguém abortar, como um Wi-Fi que aceita a conexão e não responde. */
function nuncaTermina<T>(sinal: AbortSignal | null | undefined): Promise<T> {
  return new Promise((_, rejeitar) => {
    sinal?.addEventListener('abort', () => rejeitar(sinal.reason));
  });
}

describe('chamada à API', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('a leitura leva o token e nenhum corpo', async () => {
    const fetchFalso = vi.fn(async () => new Response('{"cursor":7}', { status: 200 }));
    vi.stubGlobal('fetch', fetchFalso);

    const resposta = await redePorFetch(LEITURA);

    expect(resposta).toEqual({ status: 200, body: { cursor: 7 } });
    expect(fetchFalso).toHaveBeenCalledWith(
      LEITURA.url,
      expect.objectContaining({ method: 'GET', headers: { 'X-Sync-Token': 'segredo' }, body: undefined }),
    );
  });

  it('o envio leva o lote em JSON', async () => {
    const fetchFalso = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchFalso);

    await redePorFetch(ENVIO);

    expect(fetchFalso).toHaveBeenCalledWith(
      ENVIO.url,
      expect.objectContaining({
        method: 'POST',
        headers: { 'X-Sync-Token': 'segredo', 'Content-Type': 'application/json' },
        body: JSON.stringify(ENVIO.corpo),
      }),
    );
  });

  it('resposta sem corpo, ou que não é JSON, chega com corpo nulo e o status dela', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 401 }));
    expect(await redePorFetch(LEITURA)).toEqual({ status: 401, body: null });

    vi.stubGlobal('fetch', async () => new Response('<html>Entre na rede</html>', { status: 200 }));
    expect(await redePorFetch(LEITURA)).toEqual({ status: 200, body: null });
  });

  it('chamada pendurada é cortada em 15 segundos, e não antes', async () => {
    vi.stubGlobal('fetch', (_url: string, opcoes: RequestInit) => nuncaTermina(opcoes.signal));
    let cortada = false;
    const chamada = redePorFetch(LEITURA).catch(() => {
      cortada = true;
    });

    await vi.advanceTimersByTimeAsync(14_999);
    expect(cortada).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await chamada;
    expect(cortada).toBe(true);
  });

  it('o corte vale também para o corpo que começa a chegar e para', async () => {
    vi.stubGlobal('fetch', async (_url: string, opcoes: RequestInit) => {
      return { status: 200, text: () => nuncaTermina<string>(opcoes.signal) };
    });
    let cortada = false;
    const chamada = redePorFetch(LEITURA).catch(() => {
      cortada = true;
    });

    await vi.advanceTimersByTimeAsync(15_000);
    await chamada;
    expect(cortada).toBe(true);
  });

  it('chamada que termina não deixa o relógio do corte ligado', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    await redePorFetch(LEITURA);
    expect(vi.getTimerCount()).toBe(0);

    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Network request failed');
    });
    await expect(redePorFetch(LEITURA)).rejects.toThrow('Network request failed');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('configuração do ambiente', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('sem o endereço da API, não há configuração e a sincronização fica desligada', () => {
    vi.stubEnv('EXPO_PUBLIC_API_URL', undefined);
    expect(configDoAmbiente()).toBeNull();

    vi.stubEnv('EXPO_PUBLIC_API_URL', '');
    expect(configDoAmbiente()).toBeNull();
  });

  it('com o endereço, usa o token do ambiente, ou vazio se ele faltar', () => {
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'http://192.168.0.10:8080');
    vi.stubEnv('EXPO_PUBLIC_SYNC_TOKEN', 'segredo');
    expect(configDoAmbiente()).toEqual({ baseUrl: 'http://192.168.0.10:8080', token: 'segredo' });

    vi.stubEnv('EXPO_PUBLIC_SYNC_TOKEN', undefined);
    expect(configDoAmbiente()).toEqual({ baseUrl: 'http://192.168.0.10:8080', token: '' });
  });
});
