package dev.schell.lifttracker.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record RoutineExerciseDto(
        UUID id,
        UUID routineId,
        UUID exerciseId,
        int position,
        Integer targetSets,
        Integer targetReps,
        OffsetDateTime updatedAt,
        OffsetDateTime deletedAt) {
}
