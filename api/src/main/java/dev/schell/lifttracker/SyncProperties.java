package dev.schell.lifttracker;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuracao externalizada do sync. Mesmo padrao de credencial do
 * ads-weekly-report: nada de valor real no repo, tudo por variavel de ambiente.
 *
 * O userId tem valor fixo na v1 porque o app e de usuario unico. Toda consulta
 * filtra por ele desde o primeiro dia, para a v2 nao precisar auditar query por
 * query procurando vazamento entre contas.
 */
@ConfigurationProperties("lifttracker.sync")
public record SyncProperties(String token, String userId) {

    /** Sem token a API subiria aberta; sem usuário, gravaria o treino em nome de ninguém. */
    public SyncProperties {
        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException("Defina SYNC_TOKEN antes de subir a API.");
        }

        if (userId == null || userId.isBlank()) {
            throw new IllegalArgumentException("Defina SYNC_USER_ID antes de subir a API.");
        }
    }
}
