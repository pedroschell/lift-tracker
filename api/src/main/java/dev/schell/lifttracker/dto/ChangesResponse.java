package dev.schell.lifttracker.dto;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/**
 * O que mudou depois do cursor do aparelho. As linhas usam os mesmos DTOs do
 * SyncRequest de propósito: o que sobe e o que desce tem um formato só.
 */
public record ChangesResponse(
        List<ExerciseDto> exercises,
        List<RoutineDto> routines,
        List<RoutineExerciseDto> routineExercises,
        List<SessionDto> sessions,
        List<SetLogDto> setLogs,
        long cursor,
        OffsetDateTime syncedAt,
        UUID serverId) {
}
