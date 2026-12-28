import { emTransacao, type Banco } from './banco';

/**
 * Schema local, espelhando o do servidor com os tipos do SQLite.
 *
 * Quatro coisas que não são óbvias lendo o DDL:
 *
 * 1. synced_at nulo significa pendente. É só isso que a fila de sincronização
 *    procura para saber o que mandar.
 *
 * 2. Datas são text em ISO-8601. SQLite não tem tipo de data, e ISO-8601 ordena
 *    corretamente como string, que é o que a consulta de "última vez" precisa.
 *
 * 3. exercise_photo e sync_state só existem no celular. A foto não sobe para o
 *    servidor, e a tabela guarda o nome do arquivo em vez do caminho: no iOS a
 *    pasta do aplicativo muda de endereço a cada atualização.
 *
 * 4. sync_state guarda o cursor do GET /api/changes e o server_id de quem o deu.
 *    O check trava em uma linha só, para não existir dúvida de qual valer.
 */
const CRIAR_TUDO = `
create table exercise (
    id text primary key,
    user_id text not null,
    name text not null,
    muscle_group text,
    equipment text,
    bar_weight_kg real,
    notes text,
    updated_at text not null,
    deleted_at text,
    synced_at text
);

create table routine (
    id text primary key,
    user_id text not null,
    name text not null,
    position integer not null default 1,
    updated_at text not null,
    deleted_at text,
    synced_at text
);

create table routine_exercise (
    id text primary key,
    user_id text not null,
    routine_id text not null references routine (id),
    exercise_id text not null references exercise (id),
    position integer not null,
    target_sets integer,
    target_reps integer,
    updated_at text not null,
    deleted_at text,
    synced_at text
);

create table session (
    id text primary key,
    user_id text not null,
    routine_id text references routine (id),
    started_at text not null,
    finished_at text,
    updated_at text not null,
    deleted_at text,
    synced_at text
);

create table set_log (
    id text primary key,
    user_id text not null,
    session_id text not null references session (id),
    exercise_id text not null references exercise (id),
    set_number integer not null,
    weight_kg real,
    reps integer,
    duration_seconds integer,
    done_at text not null,
    updated_at text not null,
    deleted_at text,
    synced_at text
);

create index idx_set_log_exercicio on set_log (exercise_id, done_at desc);

create table exercise_photo (
    exercise_id text primary key,
    arquivo text not null,
    updated_at text not null
);

create table sync_state (
    id integer primary key check (id = 1),
    cursor integer,
    ultimo_sync text,
    server_id text
);
`;

/** Filho antes do pai: com a chave estrangeira ligada, a ordem contrária é recusada. */
const APAGAR_TUDO = `
drop table if exists set_log;
drop table if exists session;
drop table if exists routine_exercise;
drop table if exists routine;
drop table if exists exercise;
drop table if exists sync_state;
`;

/**
 * O cursor volta a zero porque o da versão 1 vinha da resposta do POST, que pode
 * ser maior que o de linhas ainda não lidas. Zerado, o próximo GET traz tudo.
 */
const MIGRAR_DA_VERSAO_1 = `
alter table exercise add column equipment text;
alter table exercise add column bar_weight_kg real;
alter table routine add column position integer not null default 1;
alter table sync_state add column server_id text;

create table exercise_photo (
    exercise_id text primary key,
    arquivo text not null,
    updated_at text not null
);

update sync_state set cursor = 0;
`;

const VERSAO_DO_SCHEMA = 2;

function versaoDoBanco(banco: Banco): number {
  const linhas = banco.consultar<{ user_version: number }>('pragma user_version');
  return linhas[0].user_version;
}

function temSerieRegistrada(banco: Banco): boolean {
  const tabelas = banco.consultar<{ name: string }>(
    "select name from sqlite_master where type = 'table' and name = 'set_log'",
  );
  if (tabelas.length === 0) {
    return false;
  }

  // Sem filtrar deleted_at: a exclusão de uma série também precisa chegar ao servidor.
  const series = banco.consultar<{ id: string }>('select id from set_log limit 1');
  return series.length > 0;
}

/**
 * Deixa o banco na versão 2. A versão 1 nunca gravou user_version, então ela e o
 * banco recém-criado respondem 0, e quem decide o caminho é a existência de série:
 * sem nenhuma, não há o que perder e recriar é mais simples que migrar.
 */
export function aplicarSchema(banco: Banco): void {
  // Vale por conexão e é ignorado calado dentro de uma transação, por isso vem antes.
  banco.executar('pragma foreign_keys = on;');

  if (versaoDoBanco(banco) >= VERSAO_DO_SCHEMA) {
    return;
  }

  emTransacao(banco, () => {
    if (temSerieRegistrada(banco)) {
      banco.executar(MIGRAR_DA_VERSAO_1);
    } else {
      banco.executar(APAGAR_TUDO);
      banco.executar(CRIAR_TUDO);
    }

    banco.executar(`pragma user_version = ${VERSAO_DO_SCHEMA};`);
  });
}
