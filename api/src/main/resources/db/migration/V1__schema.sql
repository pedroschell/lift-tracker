-- Lift Tracker — schema inicial do servidor.
--
-- Quatro decisoes que precisam de explicacao, porque nao sao obvias lendo o DDL:
--
-- 1. sync_seq e a sequencia global do servidor. Toda linha aceita num lote
--    recebe um numero dela, e o celular guarda "vi ate o 4312" para pedir o que
--    veio depois. Relogio de celular nao participa da decisao em momento nenhum:
--    com cursor de timestamp, uma transacao que comita depois carregando hora
--    anterior ao cursor do cliente nunca mais e vista, e o dado se perde calado.
--
-- 2. id e uuid gerado no celular, nao autoincremento. E isso que torna a
--    sincronizacao idempotente: o servidor faz upsert pela chave que o celular
--    escolheu, entao reenviar o mesmo lote nao duplica nada.
--
-- 3. user_id existe desde a primeira linha, preenchido com um valor fixo na v1.
--    Adicionar coluna em tabela vazia e trivial; adicionar em tabela com meses
--    de treino sincronizado nos dois lados, nao.
--
-- 4. routine_exercise tem id proprio, que o documento de design nao listava.
--    Sem ele seria a unica tabela sem upsert uniforme por UUID, e o
--    "on conflict (id)" deixaria de valer para todas.
--
-- Exclusao e sempre logica: deleted_at preenchido, nunca delete. Serie apagada
-- no celular precisa propagar como apagada, senao o restore num celular novo
-- ressuscita todo erro de digitacao que ja foi corrigido.

create sequence sync_seq as bigint start with 1 increment by 1;

create table exercise (
    id            uuid        primary key,
    user_id       text        not null,
    name          text        not null,
    muscle_group  text,
    notes         text,
    updated_at    timestamptz not null,
    deleted_at    timestamptz,
    server_seq    bigint      not null,
    synced_at     timestamptz not null
);

create table routine (
    id          uuid        primary key,
    user_id     text        not null,
    name        text        not null,
    updated_at  timestamptz not null,
    deleted_at  timestamptz,
    server_seq  bigint      not null,
    synced_at   timestamptz not null
);

create table routine_exercise (
    id           uuid        primary key,
    user_id      text        not null,
    routine_id   uuid        not null references routine (id),
    exercise_id  uuid        not null references exercise (id),
    position     integer     not null,
    target_sets  integer,
    target_reps  integer,
    updated_at   timestamptz not null,
    deleted_at   timestamptz,
    server_seq   bigint      not null,
    synced_at    timestamptz not null
);

create table session (
    id           uuid        primary key,
    user_id      text        not null,
    -- Nulo permitido: treino montado livre na hora, sem rotina.
    routine_id   uuid        references routine (id),
    started_at   timestamptz not null,
    finished_at  timestamptz,
    updated_at   timestamptz not null,
    deleted_at   timestamptz,
    server_seq   bigint      not null,
    synced_at    timestamptz not null
);

create table set_log (
    id                uuid        primary key,
    user_id           text        not null,
    session_id        uuid        not null references session (id),
    exercise_id       uuid        not null references exercise (id),
    set_number        integer     not null,
    -- Os tres opcionais, de proposito: barra fixa e paralela nao tem peso,
    -- maquina assistida tem peso que ajuda em vez de resistir, e prancha tem
    -- tempo e nao repeticao. Se nascerem obrigatorios, a primeira prancha custa
    -- migration nos dois bancos depois de ja ter sincronizado.
    weight_kg         numeric(6, 2),
    reps              integer,
    duration_seconds  integer,
    done_at           timestamptz not null,
    updated_at        timestamptz not null,
    deleted_at        timestamptz,
    server_seq        bigint      not null,
    synced_at         timestamptz not null
);

-- Indice do cursor: e por aqui que o GET /api/changes da fatia 2 le as mudancas
-- depois de um numero de sequencia, sem varrer a tabela inteira.
create index idx_set_log_cursor on set_log (user_id, server_seq);
