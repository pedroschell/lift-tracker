package dev.schell.lifttracker.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record SessionDto(
        UUID id,
        UUID routineId,
        OffsetDateTime startedAt,
        OffsetDateTime finishedAt,
        OffsetDateTime updatedAt,
        OffsetDateTime deletedAt) {
}
