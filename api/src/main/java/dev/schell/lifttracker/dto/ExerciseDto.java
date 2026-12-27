package dev.schell.lifttracker.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

/** O id vem do celular: UUID gerado la, nao autoincremento daqui. */
public record ExerciseDto(
        UUID id,
        String name,
        String muscleGroup,
        String equipment,
        BigDecimal barWeightKg,
        String notes,
        OffsetDateTime updatedAt,
        OffsetDateTime deletedAt) {
}
