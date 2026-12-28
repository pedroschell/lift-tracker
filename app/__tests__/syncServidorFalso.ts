import { bancoDeTeste, novoIdDeTeste } from './bancoNode';
import type { Banco } from '../src/db/banco';
import { aplicarSchema } from '../src/db/schema';
import { semear } from '../src/db/seed';
import { sincronizar, type Pedido, type Rede, type Resposta, type ResultadoSync, type SyncConfig } from '../src/sync/queue';
import { TABELAS, type Linha, type Lote, type NomeDaLista } from '../src/sync/tabelas';
import { semearTreinos } from './treinosDeTeste';

export const CONFIG: SyncConfig = {
  baseUrl: 'http://servidor-de-teste',
  token: 'token-de-teste',
};

/** Coluna que aponta para outra tabela, como as chaves estrangeiras do Postgres. */
const APONTA_PARA: Record<NomeDaLista, Record<string, NomeDaLista>> = {
  exercises: {},
  routines: {},
  routine_exercises: { routine_id: 'routines', exercise_id: 'exercises' },
  sessions: { routine_id: 'routines' },
  set_logs: { session_id: 'sessions', exercise_id: 'exercises' },
};

type LinhaDoServidor = { lista: NomeDaLista; sequencia: number; linha: Linha };

export type ServidorFalso = {
  rede: Rede;
  /** Um texto por chamada, na ordem: "GET 0", "POST 67". */
  chamadas: string[];
  linha: (id: string) => Linha | undefined;
  total: () => number;
  /** Banco apagado e criado de novo: vazio, com a sequência do zero e outro server_id. */
  recriar: () => void;
};

/**
 * A API em memória, só com o que muda a vida do aparelho: um número de sequência por
 * linha aceita, lote tudo ou nada, chave estrangeira e server_id. Quem confere que
 * ela imita a de verdade é o syncReal.test.ts.
 */
export function servidorFalso(): ServidorFalso {
  const chamadas: string[] = [];
  let guardadas = new Map<string, LinhaDoServidor>();
  let sequencia = 0;
  let serverId = novoIdDeTeste();

  function responder(status: number, body: unknown): Resposta {
    // Passa por texto como na rede: o aparelho nunca recebe o mesmo objeto do servidor.
    return { status, body: JSON.parse(JSON.stringify(body)) };
  }

  function mudancas(since: number): Resposta {
    const lote: Lote = { exercises: [], routines: [], routine_exercises: [], sessions: [], set_logs: [] };
    let cursor = since;

    const emOrdem = [...guardadas.values()].sort((a, b) => a.sequencia - b.sequencia);
    for (const guardada of emOrdem) {
      if (guardada.sequencia > since) {
        lote[guardada.lista].push(guardada.linha);
        cursor = guardada.sequencia;
      }
    }

    return responder(200, { ...lote, cursor, synced_at: new Date().toISOString(), server_id: serverId });
  }

  function receber(lote: Lote): Resposta {
    // Trabalha numa cópia: se uma linha for recusada, nada do lote fica.
    const novas = new Map(guardadas);

    for (const tabela of TABELAS) {
      for (const linha of lote[tabela.lista]) {
        for (const [coluna, listaDoPai] of Object.entries(APONTA_PARA[tabela.lista])) {
          const idDoPai = linha[coluna];
          if (idDoPai !== null && novas.get(String(idDoPai))?.lista !== listaDoPai) {
            return responder(400, { erro: `${coluna} aponta para uma linha que não existe: ${idDoPai}` });
          }
        }
        sequencia = sequencia + 1;
        novas.set(linha.id, { lista: tabela.lista, sequencia, linha });
      }
    }

    guardadas = novas;
    return responder(200, { synced_at: new Date().toISOString(), cursor: sequencia, server_id: serverId });
  }

  return {
    chamadas,
    rede: async (pedido: Pedido) => {
      if (pedido.token !== CONFIG.token) {
        return { status: 401, body: null };
      }

      const url = new URL(pedido.url);
      if (pedido.metodo === 'GET' && url.pathname === '/api/changes') {
        const since = Number(url.searchParams.get('since'));
        chamadas.push(`GET ${since}`);
        return mudancas(since);
      }
      if (pedido.metodo === 'POST' && url.pathname === '/api/sync' && pedido.corpo !== undefined) {
        chamadas.push(`POST ${contar(pedido.corpo)}`);
        return receber(JSON.parse(JSON.stringify(pedido.corpo)) as Lote);
      }
      return { status: 404, body: null };
    },
    linha: (id) => guardadas.get(id)?.linha,
    total: () => guardadas.size,
    recriar: () => {
      guardadas = new Map();
      sequencia = 0;
      serverId = novoIdDeTeste();
    },
  };
}

function contar(lote: Lote): number {
  let total = 0;
  for (const linhas of Object.values(lote)) {
    total = total + linhas.length;
  }
  return total;
}

export type Aparelho = {
  banco: Banco;
  /** Quantas vezes a tela foi avisada de que chegou dado novo. */
  avisos: () => number;
  /** Sem parâmetro, usa a rede com que o aparelho nasceu. */
  sincronizar: (outraRede?: Rede) => Promise<ResultadoSync>;
};

/** Um celular recém-instalado: schema e semente, sem nada do servidor. */
export function novoAparelho(rede: Rede, config: SyncConfig = CONFIG): Aparelho {
  const banco = bancoDeTeste();
  aplicarSchema(banco);
  semear(banco);
  semearTreinos(banco);
  let avisos = 0;

  return {
    banco,
    avisos: () => avisos,
    sincronizar: (outraRede = rede) => {
      return sincronizar(banco, config, outraRede, () => {
        avisos = avisos + 1;
      });
    },
  };
}

/** Tudo que trafega, linha por linha, para comparar dois aparelhos inteiros. */
export function conteudo(banco: Banco): Record<string, Linha[]> {
  const tudo: Record<string, Linha[]> = {};
  for (const tabela of TABELAS) {
    tudo[tabela.nome] = banco.consultar<Linha>(
      `select ${tabela.colunas.join(', ')} from ${tabela.nome} order by id`,
    );
  }
  return tudo;
}

export function linhaLocal(banco: Banco, tabela: string, id: string): Linha {
  return banco.consultar<Linha>(`select * from ${tabela} where id = ?`, [id])[0];
}

export function cursorLocal(banco: Banco): number | null {
  const estado = banco.consultar<{ cursor: number }>('select cursor from sync_state');
  if (estado.length === 0) {
    return null;
  }
  return estado[0].cursor;
}
