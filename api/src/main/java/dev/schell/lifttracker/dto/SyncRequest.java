package dev.schell.lifttracker.dto;

import java.util.List;

/**
 * Envelope unico, com todas as tabelas no mesmo corpo.
 *
 * Unico e nao um endpoint por tabela porque o lote inteiro precisa caber numa
 * transacao so: aplicar metade e falhar na outra deixaria o servidor com serie
 * apontando para sessao que nao existe.
 *
 * O lote inclui exercise, routine e routine_exercise, nao so as sessoes. Sem
 * isso, um celular novo recebe set_log apontando para exercicio inexistente e o
 * restore nasce quebrado.
 */
public record SyncRequest(
        List<ExerciseDto> exercises,
        List<RoutineDto> routines,
        List<RoutineExerciseDto> routineExercises,
        List<SessionDto> sessions,
        List<SetLogDto> setLogs) {
}
