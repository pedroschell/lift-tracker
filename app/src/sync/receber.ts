import { emTransacao, USUARIO_FIXO, type Banco, type Parametro } from '../db/banco';
import { VERSAO_DA_SEMENTE } from '../db/seed';
import { TABELAS, type Linha, type Lote, type Tabela } from './tabelas';

/** A resposta do GET /api/changes. */
export type Mudancas = Lote & {
  cursor: number;
  synced_at: string;
  server_id: string;
};

export type EstadoGuardado = {
  /** Até onde este aparelho já leu do servidor. */
  cursor: number;
  serverId: string | null;
  ultimoSync: string | null;
};

export function lerEstado(banco: Banco): EstadoGuardado {
  const linhas = banco.consultar<EstadoGuardado>(
    `select coalesce(cursor, 0) as cursor, server_id as serverId, ultimo_sync as ultimoSync
     from sync_state where id = 1`,
  );
  if (linhas.length === 0) {
    return { cursor: 0, serverId: null, ultimoSync: null };
  }
  return linhas[0];
}

/**
 * O servidor é outro, ou o banco dele foi criado de novo. O que este aparelho já tinha
 * enviado não vale mais lá, e o cursor contava a sequência do anterior: com ele, a
 * leitura não traria nada, sem erro nenhum. Fica tudo pendente e a leitura recomeça.
 */
export function recomecar(banco: Banco, serverId: string): void {
  emTransacao(banco, () => {
    for (const tabela of TABELAS) {
      banco.rodar(`update ${tabela.nome} set synced_at = null where user_id = ?`, [USUARIO_FIXO]);
    }

    banco.rodar(
      `insert into sync_state (id, cursor, ultimo_sync, server_id) values (1, 0, null, ?)
       on conflict (id) do update
       set cursor = excluded.cursor, ultimo_sync = excluded.ultimo_sync, server_id = excluded.server_id`,
      [serverId],
    );
  });
}

/** O servidor pode escrever a mesma hora de outro jeito, e aqui data é comparada como texto. */
export function normalizarData(data: string): string {
  return new Date(data).toISOString();
}

/** A linha com as colunas da tabela e as datas no formato do aparelho. */
function lerLinha(tabela: Tabela, recebida: Linha): Linha {
  const linha: Record<string, Parametro> = {};

  for (const coluna of tabela.colunas) {
    const valor = recebida[coluna];
    // O servidor manda nulo quando o campo é vazio. Campo ausente é resposta de outra
    // versão da API, e gravar nulo nele apagaria o valor que está aqui.
    if (valor === undefined) {
      throw new Error(`O servidor não mandou ${coluna} em ${tabela.nome}.`);
    }

    if (coluna.endsWith('_at') && valor !== null) {
      linha[coluna] = normalizarData(String(valor));
    } else {
      linha[coluna] = valor;
    }
  }

  return linha as Linha;
}

function saoIguais(tabela: Tabela, local: Linha, recebida: Linha): boolean {
  for (const coluna of tabela.colunas) {
    if (local[coluna] !== recebida[coluna]) {
      return false;
    }
  }
  return true;
}

/** Insere, ou troca a que existe. Não é "insert or replace", que apagaria a linha antes. */
function gravar(banco: Banco, tabela: Tabela, linha: Linha, quando: string): void {
  const colunas = [...tabela.colunas, 'user_id', 'synced_at'];
  const valores = [...tabela.colunas.map((coluna) => linha[coluna]), USUARIO_FIXO, quando];
  const trocas = colunas.map((coluna) => `${coluna} = excluded.${coluna}`);

  banco.rodar(
    `insert into ${tabela.nome} (${colunas.join(', ')})
     values (${colunas.map(() => '?').join(', ')})
     on conflict (id) do update set ${trocas.join(', ')}`,
    valores,
  );
}

/** Devolve se a linha mudou de verdade neste aparelho. */
function aplicarLinha(banco: Banco, tabela: Tabela, recebida: Linha, quando: string): boolean {
  const locais = banco.consultar<Linha>(
    `select ${tabela.colunas.join(', ')}, synced_at from ${tabela.nome} where id = ?`,
    [recebida.id],
  );

  if (locais.length === 0) {
    gravar(banco, tabela, recebida, quando);
    return true;
  }

  // Igual é o eco do que saiu daqui. Se ainda estava pendente, foi a resposta do envio
  // que se perdeu no caminho: marcar como enviada evita mandar de novo.
  const local = locais[0];
  if (saoIguais(tabela, local, recebida)) {
    gravar(banco, tabela, recebida, quando);
    return false;
  }

  // A edição feita aqui fica, e sobe em seguida. A semente intocada também está pendente,
  // mas ninguém a editou: se ela ficasse, um celular novo desfaria as edições do antigo.
  const pendente = local.synced_at === null;
  const editadaAqui = local.updated_at !== VERSAO_DA_SEMENTE;
  if (pendente && editadaAqui) {
    return false;
  }

  gravar(banco, tabela, recebida, quando);
  return true;
}

/**
 * Aplica tudo ou nada, e devolve quantas linhas mudaram. O cursor vai na mesma
 * transação: se ele andasse sem as linhas, elas nunca mais seriam pedidas.
 */
export function aplicarMudancas(banco: Banco, mudancas: Mudancas): number {
  const quando = normalizarData(mudancas.synced_at);

  return emTransacao(banco, () => {
    let recebidas = 0;

    for (const tabela of TABELAS) {
      for (const linha of mudancas[tabela.lista]) {
        const mudou = aplicarLinha(banco, tabela, lerLinha(tabela, linha), quando);
        if (mudou) {
          recebidas = recebidas + 1;
        }
      }
    }

    banco.rodar('update sync_state set cursor = ? where id = 1', [mudancas.cursor]);
    return recebidas;
  });
}
