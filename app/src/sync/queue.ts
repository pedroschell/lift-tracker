import { emTransacao, USUARIO_FIXO, type Banco } from '../db/banco';
import { VERSAO_DA_SEMENTE } from '../db/seed';
import { aplicarMudancas, lerEstado, normalizarData, recomecar, type Mudancas } from './receber';
import { TABELAS, type Linha, type Lote } from './tabelas';

export type SyncConfig = {
  baseUrl: string;
  token: string;
};

export type Pedido = {
  metodo: 'GET' | 'POST';
  url: string;
  token: string;
  corpo?: Lote;
};

export type Resposta = {
  status: number;
  body: unknown;
};

/**
 * A rede entra como parâmetro em vez de fetch direto. Dois motivos: dá para testar o
 * caminho sem rede sem subir servidor nem substituir global, e a decisão do que fazer
 * com falha fica aqui, não espalhada na tela.
 */
export type Rede = (pedido: Pedido) => Promise<Resposta>;

export type MotivoDaFalha = 'rede' | 'token' | 'servidor' | 'recusado';

export type ResultadoSync =
  | { ok: true; enviadas: number; recebidas: number }
  | { ok: false; motivo: MotivoDaFalha };

/** Aqui dentro a falha é exceção, para o caminho que dá certo se ler em ordem. */
class FalhaDaApi extends Error {
  motivo: MotivoDaFalha;

  constructor(motivo: MotivoDaFalha, detalhe: string) {
    super(detalhe);
    this.motivo = motivo;
  }
}

export function coletarPendentes(banco: Banco): Lote {
  const lote: Lote = { exercises: [], routines: [], routine_exercises: [], sessions: [], set_logs: [] };

  for (const tabela of TABELAS) {
    lote[tabela.lista] = banco.consultar<Linha>(
      `select ${tabela.colunas.join(', ')}
       from ${tabela.nome}
       where user_id = ? and synced_at is null
       order by updated_at`,
      [USUARIO_FIXO],
    );
  }

  return lote;
}

/**
 * O que a pessoa mudou e ainda não está no servidor. A semente também sobe, mas não
 * conta: ela já vem no aplicativo, e "65 mudanças a enviar" num celular recém-instalado
 * assustaria sem motivo.
 */
export function contarPendentes(banco: Banco): number {
  let total = 0;

  for (const tabela of TABELAS) {
    const contagem = banco.consultar<{ linhas: number }>(
      `select count(*) as linhas
       from ${tabela.nome}
       where user_id = ? and synced_at is null and updated_at <> ?`,
      [USUARIO_FIXO, VERSAO_DA_SEMENTE],
    );
    total = total + contagem[0].linhas;
  }

  return total;
}

/**
 * Recebe e depois envia, nesta ordem: uma edição que está sozinha no servidor precisa
 * chegar aqui antes de este aparelho mandar as dele.
 *
 * Nunca lança. Quem chama é a tela, e a tela não pode quebrar no meio do treino por
 * causa do wifi da academia. Falha de rede é um resultado, não uma exceção.
 */
export async function sincronizar(
  banco: Banco,
  config: SyncConfig,
  rede: Rede,
  aoReceber: () => void,
): Promise<ResultadoSync> {
  try {
    const recebidas = await receber(banco, config, rede);
    // Antes do envio, que pode falhar ou demorar: o que chegou já está no banco.
    if (recebidas > 0) {
      aoReceber();
    }

    const enviadas = await enviar(banco, config, rede);
    guardarHoraDoSync(banco);

    return { ok: true, enviadas, recebidas };
  } catch (falha) {
    return { ok: false, motivo: motivoDaFalha(falha) };
  }
}

async function receber(banco: Banco, config: SyncConfig, rede: Rede): Promise<number> {
  const { cursor, serverId } = lerEstado(banco);
  let mudancas = await lerMudancas(config, rede, cursor);

  if (mudancas.server_id !== serverId) {
    recomecar(banco, mudancas.server_id);
    // Quem já perguntou do zero tem tudo na mão: repetir baixaria o histórico duas vezes.
    if (cursor > 0) {
      mudancas = await lerMudancas(config, rede, 0);
    }
  }

  return aplicarMudancas(banco, mudancas);
}

function lerMudancas(config: SyncConfig, rede: Rede, since: number): Promise<Mudancas> {
  return pedir(rede, {
    metodo: 'GET',
    url: `${config.baseUrl}/api/changes?since=${since}`,
    token: config.token,
  }) as Promise<Mudancas>;
}

async function enviar(banco: Banco, config: SyncConfig, rede: Rede): Promise<number> {
  const lote = coletarPendentes(banco);
  const total = contarLinhas(lote);
  if (total === 0) {
    return 0;
  }

  const resposta = await pedir(rede, {
    metodo: 'POST',
    url: `${config.baseUrl}/api/sync`,
    token: config.token,
    corpo: lote,
  });

  // O cursor desta resposta não é guardado: entre a leitura de agora há pouco e este
  // envio, outro aparelho pode ter gravado linhas que ficariam para trás dele.
  marcarSincronizado(banco, lote, normalizarData(resposta.synced_at));
  return total;
}

type RespostaDaApi = Pick<Mudancas, 'cursor' | 'synced_at' | 'server_id'>;

/**
 * Wifi com página de login responde 200 a qualquer endereço. Sem conferir o corpo, a
 * página dela passaria por sucesso e a série seria dada como enviada sem ter saído.
 */
function veioDaApi(corpo: unknown): corpo is RespostaDaApi {
  const campos = corpo as Partial<RespostaDaApi> | null;

  return (
    typeof campos?.cursor === 'number' &&
    typeof campos.synced_at === 'string' &&
    typeof campos.server_id === 'string'
  );
}

async function pedir(rede: Rede, pedido: Pedido): Promise<RespostaDaApi> {
  let resposta: Resposta;
  try {
    resposta = await rede(pedido);
  } catch {
    throw new FalhaDaApi('rede', 'A chamada não chegou ao servidor, ou não voltou.');
  }

  if (resposta.status === 401) {
    throw new FalhaDaApi('token', 'O servidor não aceitou o token.');
  }
  if (resposta.status === 400) {
    const corpo = resposta.body as { erro?: string } | null;
    throw new FalhaDaApi('recusado', corpo?.erro ?? 'sem explicação');
  }

  const deuCerto = resposta.status >= 200 && resposta.status <= 299;
  if (deuCerto === false || veioDaApi(resposta.body) === false) {
    throw new FalhaDaApi('servidor', `Resposta ${resposta.status} que não serve.`);
  }

  return resposta.body;
}

function motivoDaFalha(falha: unknown): MotivoDaFalha {
  if (falha instanceof FalhaDaApi) {
    // A tela só diz que foi recusado. O campo que o servidor apontou fica no log.
    if (falha.motivo === 'recusado') {
      console.warn(`O servidor recusou a sincronização: ${falha.message}`);
    }
    return falha.motivo;
  }

  // Não foi a rede nem uma resposta de erro: o que chegou não pôde ser gravado, e a
  // transação desfez tudo. Sem este aviso, o defeito sumiria sem deixar rastro.
  console.warn('A sincronização parou por um erro inesperado:', falha);
  return 'servidor';
}

/**
 * Marca como sincronizada só a linha cuja versão foi de fato enviada, travando
 * em updated_at.
 *
 * Sem essa trava, uma edição feita enquanto a requisição está em voo seria
 * marcada como sincronizada e nunca mais seria enviada: o aparelho ficaria com
 * o valor novo e o servidor com o antigo, para sempre, e a correção
 * desapareceria numa restauração.
 */
function marcarSincronizado(banco: Banco, lote: Lote, quando: string): void {
  // Numa transação só, senão cada linha esperaria o disco do celular.
  emTransacao(banco, () => {
    for (const tabela of TABELAS) {
      for (const linha of lote[tabela.lista]) {
        banco.rodar(
          `update ${tabela.nome} set synced_at = ? where id = ? and user_id = ? and updated_at = ?`,
          [quando, linha.id, USUARIO_FIXO, linha.updated_at],
        );
      }
    }
  });
}

function contarLinhas(lote: Lote): number {
  let total = 0;
  for (const tabela of TABELAS) {
    total = total + lote[tabela.lista].length;
  }
  return total;
}

/** Relógio do aparelho, e não o do servidor: é só para a tela dizer há quanto tempo foi. */
function guardarHoraDoSync(banco: Banco): void {
  banco.rodar('update sync_state set ultimo_sync = ? where id = 1', [new Date().toISOString()]);
}
