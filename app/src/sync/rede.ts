import type { Rede, SyncConfig } from './queue';

/**
 * No Android e no iOS a chamada não tem prazo nenhum de fábrica. Num wifi que aceita a
 * conexão e não responde, ela ficaria pendurada para sempre, e a sincronização com ela.
 */
const PRAZO_EM_MS = 15_000;

/**
 * Adaptador de rede. Como o bancoExpo, não decide nada: só traduz a chamada e corta a que
 * passa do prazo. Toda decisão sobre falha está no sincronizar().
 */
export const redePorFetch: Rede = async (pedido) => {
  const headers: Record<string, string> = { 'X-Sync-Token': pedido.token };
  let corpo: string | undefined = undefined;
  if (pedido.corpo !== undefined) {
    headers['Content-Type'] = 'application/json';
    corpo = JSON.stringify(pedido.corpo);
  }

  const corte = new AbortController();
  const relogio = setTimeout(() => corte.abort(), PRAZO_EM_MS);

  try {
    const resposta = await fetch(pedido.url, {
      method: pedido.metodo,
      headers,
      body: corpo,
      signal: corte.signal,
    });
    // Lido como texto e dentro do prazo: se a conexão cair no meio do corpo, isto lança,
    // e a falha é de rede. Só o texto que chegou inteiro pode não ser JSON.
    const texto = await resposta.text();

    return { status: resposta.status, body: lerJson(texto) };
  } finally {
    clearTimeout(relogio);
  }
};

function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

/**
 * Configuração do sync vinda do ambiente. Sem o endereço da API devolve nulo, e a
 * sincronização fica desligada: o aplicativo funciona igual, só neste aparelho.
 *
 * Variável EXPO_PUBLIC_* é embutida no bundle pelo Expo — ou seja, o token fica no
 * aplicativo. Isso é consequência direta da v1 ser de usuário único com token fixo, e
 * está documentado no README como limitação conhecida. A v2, com Supabase Auth, troca
 * isso por JWT por usuário, que é o jeito certo.
 */
export function configDoAmbiente(): SyncConfig | null {
  const baseUrl = process.env.EXPO_PUBLIC_API_URL;
  if (baseUrl === undefined || baseUrl === '') {
    return null;
  }

  return { baseUrl, token: process.env.EXPO_PUBLIC_SYNC_TOKEN ?? '' };
}
