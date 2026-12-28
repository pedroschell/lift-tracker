package dev.schell.lifttracker.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * weightKg, reps e durationSeconds sao tipos de referencia de proposito: nulo e
 * valor valido. Barra fixa nao tem peso, prancha nao tem repeticao.
 */
public record SetLogDto(
        UUID id,
        UUID sessionId,
        UUID exerciseId,
        int setNumber,
        BigDecimal weightKg,
        Integer reps,
        Integer durationSeconds,
        OffsetDateTime doneAt,
        OffsetDateTime updatedAt,
        OffsetDateTime deletedAt) {
}
