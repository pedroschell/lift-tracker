package dev.schell.lifttracker.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * O cursor é o maior número da sequência do servidor atribuído neste lote. É
 * informativo: o celular guarda só o cursor do GET /api/changes, porque entre o que
 * ele já leu e este número podem existir linhas de outro aparelho.
 */
public record SyncResponse(
        OffsetDateTime syncedAt,
        long cursor,
        UUID serverId) {
}
