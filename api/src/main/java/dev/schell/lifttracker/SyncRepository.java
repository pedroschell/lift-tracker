package dev.schell.lifttracker;

import dev.schell.lifttracker.dto.ExerciseDto;
import dev.schell.lifttracker.dto.RoutineDto;
import dev.schell.lifttracker.dto.RoutineExerciseDto;
import dev.schell.lifttracker.dto.SessionDto;
import dev.schell.lifttracker.dto.SetLogDto;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * SQL do sync, escrito a mao. Sem JPA de proposito: o SQL e a parte que importa
 * aqui, e esconde-lo atras de um ORM esconderia justamente o que o projeto
 * demonstra.
 *
 * O padrao e o mesmo nas cinco tabelas:
 *
 * 1. "insert ... on conflict (id) do update" e o que torna o reenvio inofensivo.
 *    O id vem do celular, entao o servidor sempre sabe se ja viu aquela linha.
 *
 * 2. "server_seq = excluded.server_seq" no do-update reaproveita o nextval que o
 *    values ja consumiu. Chamar nextval de novo funcionaria e queimaria um
 *    numero — a sequencia tolera buraco, mas reaproveitar e mais limpo.
 *
 * 3. "where <tabela>.user_id = :userId" no do-update e a trava de multiusuario
 *    funcionando desde o primeiro dia: lote de um usuario nunca sobrescreve
 *    linha de outro, mesmo com UUID colidindo. Quando a trava bloqueia, o
 *    returning volta vazio e o metodo recusa em vez de mentir que gravou.
 */
@Repository
public class SyncRepository {

    private static final String UPSERT_EXERCISE = """
            insert into exercise (id, user_id, name, muscle_group, equipment, bar_weight_kg,
                                  notes, updated_at, deleted_at, server_seq, synced_at)
            values (:id, :userId, :name, :muscleGroup, :equipment, :barWeightKg,
                    :notes, :updatedAt, :deletedAt, nextval('sync_seq'), now())
            on conflict (id) do update set
                name = excluded.name,
                muscle_group = excluded.muscle_group,
                equipment = excluded.equipment,
                bar_weight_kg = excluded.bar_weight_kg,
                notes = excluded.notes,
                updated_at = excluded.updated_at,
                deleted_at = excluded.deleted_at,
                server_seq = excluded.server_seq,
                synced_at = excluded.synced_at
            where exercise.user_id = :userId
            returning server_seq
            """;

    private static final String UPSERT_ROUTINE = """
            insert into routine (id, user_id, name, position,
                                 updated_at, deleted_at, server_seq, synced_at)
            values (:id, :userId, :name, :position,
                    :updatedAt, :deletedAt, nextval('sync_seq'), now())
            on conflict (id) do update set
                name = excluded.name,
                position = excluded.position,
                updated_at = excluded.updated_at,
                deleted_at = excluded.deleted_at,
                server_seq = excluded.server_seq,
                synced_at = excluded.synced_at
            where routine.user_id = :userId
            returning server_seq
            """;

    private static final String UPSERT_ROUTINE_EXERCISE = """
            insert into routine_exercise (id, user_id, routine_id, exercise_id, position,
                                          target_sets, target_reps, updated_at, deleted_at,
                                          server_seq, synced_at)
            values (:id, :userId, :routineId, :exerciseId, :position,
                    :targetSets, :targetReps, :updatedAt, :deletedAt,
                    nextval('sync_seq'), now())
            on conflict (id) do update set
                routine_id = excluded.routine_id,
                exercise_id = excluded.exercise_id,
                position = excluded.position,
                target_sets = excluded.target_sets,
                target_reps = excluded.target_reps,
                updated_at = excluded.updated_at,
                deleted_at = excluded.deleted_at,
                server_seq = excluded.server_seq,
                synced_at = excluded.synced_at
            where routine_exercise.user_id = :userId
            returning server_seq
            """;

    private static final String UPSERT_SESSION = """
            insert into session (id, user_id, routine_id, started_at, finished_at,
                                 updated_at, deleted_at, server_seq, synced_at)
            values (:id, :userId, :routineId, :startedAt, :finishedAt,
                    :updatedAt, :deletedAt, nextval('sync_seq'), now())
            on conflict (id) do update set
                routine_id = excluded.routine_id,
                started_at = excluded.started_at,
                finished_at = excluded.finished_at,
                updated_at = excluded.updated_at,
                deleted_at = excluded.deleted_at,
                server_seq = excluded.server_seq,
                synced_at = excluded.synced_at
            where session.user_id = :userId
            returning server_seq
            """;

    private static final String UPSERT_SET_LOG = """
            insert into set_log (id, user_id, session_id, exercise_id, set_number,
                                 weight_kg, reps, duration_seconds, done_at,
                                 updated_at, deleted_at, server_seq, synced_at)
            values (:id, :userId, :sessionId, :exerciseId, :setNumber,
                    :weightKg, :reps, :durationSeconds, :doneAt,
                    :updatedAt, :deletedAt, nextval('sync_seq'), now())
            on conflict (id) do update set
                session_id = excluded.session_id,
                exercise_id = excluded.exercise_id,
                set_number = excluded.set_number,
                weight_kg = excluded.weight_kg,
                reps = excluded.reps,
                duration_seconds = excluded.duration_seconds,
                done_at = excluded.done_at,
                updated_at = excluded.updated_at,
                deleted_at = excluded.deleted_at,
                server_seq = excluded.server_seq,
                synced_at = excluded.synced_at
            where set_log.user_id = :userId
            returning server_seq
            """;

    // As cinco leituras do GET /api/changes. Sem filtro de deleted_at, de propósito:
    // o aparelho só fica sabendo que uma série foi apagada se a linha apagada descer.
    private static final String MUDANCAS_DE_EXERCISE = """
            select id, name, muscle_group, equipment, bar_weight_kg, notes,
                   updated_at, deleted_at
            from exercise
            where user_id = :userId and server_seq > :since
            order by server_seq
            """;

    private static final String MUDANCAS_DE_ROUTINE = """
            select id, name, position, updated_at, deleted_at
            from routine
            where user_id = :userId and server_seq > :since
            order by server_seq
            """;

    private static final String MUDANCAS_DE_ROUTINE_EXERCISE = """
            select id, routine_id, exercise_id, position, target_sets, target_reps,
                   updated_at, deleted_at
            from routine_exercise
            where user_id = :userId and server_seq > :since
            order by server_seq
            """;

    private static final String MUDANCAS_DE_SESSION = """
            select id, routine_id, started_at, finished_at, updated_at, deleted_at
            from session
            where user_id = :userId and server_seq > :since
            order by server_seq
            """;

    private static final String MUDANCAS_DE_SET_LOG = """
            select id, session_id, exercise_id, set_number, weight_kg, reps,
                   duration_seconds, done_at, updated_at, deleted_at
            from set_log
            where user_id = :userId and server_seq > :since
            order by server_seq
            """;

    // O greatest do Postgres ignora nulo, então tabela vazia não atrapalha. E se nada
    // passou do cursor que o aparelho mandou, ele recebe o próprio de volta.
    private static final String CURSOR_DEPOIS_DE = """
            select greatest(
                :since,
                (select max(server_seq) from exercise where user_id = :userId),
                (select max(server_seq) from routine where user_id = :userId),
                (select max(server_seq) from routine_exercise where user_id = :userId),
                (select max(server_seq) from session where user_id = :userId),
                (select max(server_seq) from set_log where user_id = :userId))
            """;

    private final JdbcClient jdbcClient;

    public SyncRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /**
     * Põe os lotes do mesmo usuário em fila: o segundo espera aqui até o primeiro
     * commitar ou desfazer. A trava se solta sozinha no fim da transação.
     *
     * É preciso porque o número sai no insert, mas a linha só aparece para os outros no
     * commit. Sem a fila, um lote com números menores pode commitar depois de o
     * aparelho já ter lido números maiores. O cursor dele passou, e aquelas linhas
     * nunca mais seriam pedidas. Ler num snapshot consistente não resolve: a linha
     * ainda não commitada não está em snapshot nenhum.
     *
     * Com a fila, ordem de commit é ordem de sequência. Depende também de a sync_seq
     * não ter cache (o padrão): com cache, cada conexão reservaria um bloco de números.
     */
    public void travarEscrita(String userId) {
        jdbcClient.sql("select pg_advisory_xact_lock(hashtextextended(:userId, 0))")
                .param("userId", userId)
                .query(linha -> { });
    }

    public long upsertExercise(ExerciseDto dto, String userId) {
        Optional<Long> sequencia = jdbcClient.sql(UPSERT_EXERCISE)
                .param("id", dto.id())
                .param("userId", userId)
                .param("name", dto.name())
                .param("muscleGroup", dto.muscleGroup())
                .param("equipment", dto.equipment())
                .param("barWeightKg", dto.barWeightKg())
                .param("notes", dto.notes())
                .param("updatedAt", dto.updatedAt())
                .param("deletedAt", dto.deletedAt())
                .query(Long.class)
                .optional();

        return sequenciaAtribuida(sequencia, dto.id());
    }

    public long upsertRoutine(RoutineDto dto, String userId) {
        Optional<Long> sequencia = jdbcClient.sql(UPSERT_ROUTINE)
                .param("id", dto.id())
                .param("userId", userId)
                .param("name", dto.name())
                .param("position", dto.position())
                .param("updatedAt", dto.updatedAt())
                .param("deletedAt", dto.deletedAt())
                .query(Long.class)
                .optional();

        return sequenciaAtribuida(sequencia, dto.id());
    }

    public long upsertRoutineExercise(RoutineExerciseDto dto, String userId) {
        Optional<Long> sequencia = jdbcClient.sql(UPSERT_ROUTINE_EXERCISE)
                .param("id", dto.id())
                .param("userId", userId)
                .param("routineId", dto.routineId())
                .param("exerciseId", dto.exerciseId())
                .param("position", dto.position())
                .param("targetSets", dto.targetSets())
                .param("targetReps", dto.targetReps())
                .param("updatedAt", dto.updatedAt())
                .param("deletedAt", dto.deletedAt())
                .query(Long.class)
                .optional();

        return sequenciaAtribuida(sequencia, dto.id());
    }

    public long upsertSession(SessionDto dto, String userId) {
        Optional<Long> sequencia = jdbcClient.sql(UPSERT_SESSION)
                .param("id", dto.id())
                .param("userId", userId)
                .param("routineId", dto.routineId())
                .param("startedAt", dto.startedAt())
                .param("finishedAt", dto.finishedAt())
                .param("updatedAt", dto.updatedAt())
                .param("deletedAt", dto.deletedAt())
                .query(Long.class)
                .optional();

        return sequenciaAtribuida(sequencia, dto.id());
    }

    public long upsertSetLog(SetLogDto dto, String userId) {
        Optional<Long> sequencia = jdbcClient.sql(UPSERT_SET_LOG)
                .param("id", dto.id())
                .param("userId", userId)
                .param("sessionId", dto.sessionId())
                .param("exerciseId", dto.exerciseId())
                .param("setNumber", dto.setNumber())
                .param("weightKg", dto.weightKg())
                .param("reps", dto.reps())
                .param("durationSeconds", dto.durationSeconds())
                .param("doneAt", dto.doneAt())
                .param("updatedAt", dto.updatedAt())
                .param("deletedAt", dto.deletedAt())
                .query(Long.class)
                .optional();

        return sequenciaAtribuida(sequencia, dto.id());
    }

    public List<ExerciseDto> mudancasDeExercise(String userId, long since) {
        return mudancas(MUDANCAS_DE_EXERCISE, ExerciseDto.class, userId, since);
    }

    public List<RoutineDto> mudancasDeRoutine(String userId, long since) {
        return mudancas(MUDANCAS_DE_ROUTINE, RoutineDto.class, userId, since);
    }

    public List<RoutineExerciseDto> mudancasDeRoutineExercise(String userId, long since) {
        return mudancas(MUDANCAS_DE_ROUTINE_EXERCISE, RoutineExerciseDto.class, userId, since);
    }

    public List<SessionDto> mudancasDeSession(String userId, long since) {
        return mudancas(MUDANCAS_DE_SESSION, SessionDto.class, userId, since);
    }

    public List<SetLogDto> mudancasDeSetLog(String userId, long since) {
        return mudancas(MUDANCAS_DE_SET_LOG, SetLogDto.class, userId, since);
    }

    /** O maior server_seq do usuário, ou o próprio since se nada passou dele. */
    public long cursorDepoisDe(String userId, long since) {
        Long cursor = jdbcClient.sql(CURSOR_DEPOIS_DE)
                .param("userId", userId)
                .param("since", since)
                .query(Long.class)
                .single();

        return cursor;
    }

    /** Criado uma vez, pela migration V2. É como o aparelho percebe que o banco é outro. */
    public UUID serverId() {
        return jdbcClient.sql("select server_id from sync_meta")
                .query(UUID.class)
                .single();
    }

    /** Toda consulta filtra por user_id desde o primeiro dia, mesmo com um usuario so. */
    public long contarSetLogs(String userId) {
        Long quantidade = jdbcClient.sql("select count(*) from set_log where user_id = :userId")
                .param("userId", userId)
                .query(Long.class)
                .single();

        return quantidade;
    }

    /** O JdbcClient casa coluna com campo do record pelo nome: muscle_group vira muscleGroup. */
    private <T> List<T> mudancas(String sql, Class<T> tipo, String userId, long since) {
        return jdbcClient.sql(sql)
                .param("userId", userId)
                .param("since", since)
                .query(tipo)
                .list();
    }

    private long sequenciaAtribuida(Optional<Long> sequencia, UUID id) {
        if (sequencia.isEmpty()) {
            throw new IllegalArgumentException(
                    "a linha " + id + " já existe para outro usuário: confira o SYNC_USER_ID da API");
        }

        return sequencia.get();
    }
}
