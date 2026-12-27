-- Fatia 2: os campos do catálogo e o que o GET /api/changes precisa para existir.

-- Texto com check, e não enum do Postgres: o valor é o mesmo texto no JSON e no
-- SQLite do celular, e incluir um equipamento depois é trocar uma constraint.
--
-- Os dois campos aceitam nulo porque a V1 já tem exercício gravado sem eles, e
-- porque só equipamento de barra tem peso de barra.
alter table exercise
    add column equipment text
        check (equipment in ('barbell', 'dumbbell', 'stack', 'bodyweight')),
    add column bar_weight_kg numeric(5, 2)
        check (bar_weight_kg >= 0);

-- Ordem dos treinos na tela (A, B, C). O padrão 1 é o mesmo que a API usa quando
-- o campo não vem no lote.
alter table routine
    add column position integer not null default 1;

-- Identidade deste banco. O cursor que o celular guarda só faz sentido no banco que
-- o emitiu: num servidor novo a sequência recomeça do 1, e um celular pedindo
-- "depois do 4312" não receberia nada, sem erro nenhum. É comparando este id que ele
-- percebe a troca e recomeça do zero.
--
-- O check trava a tabela em uma linha só, como a sync_state do celular.
create table sync_meta (
    id         integer primary key check (id = 1),
    server_id  uuid    not null
);

insert into sync_meta (id, server_id) values (1, gen_random_uuid());

-- O mesmo índice que set_log tem desde a V1, agora nas outras quatro: é por ele que
-- a leitura acha o que veio depois do cursor sem varrer a tabela inteira.
create index idx_exercise_cursor on exercise (user_id, server_seq);
create index idx_routine_cursor on routine (user_id, server_seq);
create index idx_routine_exercise_cursor on routine_exercise (user_id, server_seq);
create index idx_session_cursor on session (user_id, server_seq);
