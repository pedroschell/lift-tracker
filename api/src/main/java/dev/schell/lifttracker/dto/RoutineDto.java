package dev.schell.lifttracker.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record RoutineDto(
        UUID id,
        String name,
        Integer position,
        OffsetDateTime updatedAt,
        OffsetDateTime deletedAt) {

    /** Posição ausente vale 1, o mesmo padrão da coluna no banco. */
    public RoutineDto {
        if (position == null) {
            position = 1;
        }
    }
}
