/**
 * O DDL da versão 1 do aplicativo, copiado como estava. Serve só para os testes de
 * migração partirem de um banco antigo de verdade, e não de uma imitação que eu
 * montasse a partir do schema novo. Não atualize: ele é uma foto do passado.
 *
 * A versão 1 nunca gravou user_version, então um banco dela responde 0, igual a um
 * banco recém-criado. É por isso que a migração olha para as tabelas.
 */
export const SCHEMA_DA_VERSAO_1 = `
create table if not exists exercise (
    id text primary key,
    user_id text not null,
    name text not null,
    muscle_group text,
    notes text,
    updated_at text not null,
    deleted_at text,
    synced_at text
);

create table if not exists routine (
    id text primary key,
    user_id text not null,
    name text not null,
    updated_at text not null,
    deleted_at text,
    synced_at text
);

create table if not exists routine_exercise (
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

create table if not exists session (
    id text primary key,
    user_id text not null,
    routine_id text references routine (id),
    started_at text not null,
    finished_at text,
    updated_at text not null,
    deleted_at text,
    synced_at text
);

create table if not exists set_log (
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

create index if not exists idx_set_log_exercicio on set_log (exercise_id, done_at desc);

-- Tabela que so existe no celular e nunca sincroniza: guarda o cursor que o
-- servidor devolveu. O check trava em uma linha so, para nao existir duvida de
-- qual valer caso um bug tente inserir a segunda.
create table if not exists sync_state (
    id integer primary key check (id = 1),
    cursor integer,
    ultimo_sync text
);
`;
