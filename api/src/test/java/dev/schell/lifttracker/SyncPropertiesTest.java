package dev.schell.lifttracker;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/**
 * A API não sobe sem token nem sem usuário. O teste lê o application.yml de verdade,
 * sem banco e sem servidor, porque o defeito possível está lá: para uma variável que
 * não existe, o Spring não reclama e usa o texto "${SYNC_TOKEN}" como valor.
 */
class SyncPropertiesTest {

    private final ApplicationContextRunner aplicacao = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withUserConfiguration(SoAsPropriedades.class);

    @EnableConfigurationProperties(SyncProperties.class)
    static class SoAsPropriedades {
    }

    @Test
    void semAsVariaveisNaoSobe() {
        // Quem exportou as variáveis no terminal não tem como simular a falta delas.
        assumeTrue(System.getenv("SYNC_TOKEN") == null);
        assumeTrue(System.getenv("SYNC_USER_ID") == null);

        aplicacao.run(contexto -> assertThat(contexto).hasFailed());
    }

    @Test
    void comTokenVazioNaoSobe() {
        aplicacao.withPropertyValues("SYNC_TOKEN=", "SYNC_USER_ID=um-usuario").run(contexto -> {
            assertThat(contexto).hasFailed();
            assertThat(contexto.getStartupFailure()).rootCause().hasMessageContaining("SYNC_TOKEN");
        });
    }

    @Test
    void comUsuarioVazioNaoSobe() {
        aplicacao.withPropertyValues("SYNC_TOKEN=um-token", "SYNC_USER_ID=").run(contexto -> {
            assertThat(contexto).hasFailed();
            assertThat(contexto.getStartupFailure()).rootCause().hasMessageContaining("SYNC_USER_ID");
        });
    }

    @Test
    void comAsDuasVariaveisSobe() {
        aplicacao.withPropertyValues("SYNC_TOKEN=um-token", "SYNC_USER_ID=um-usuario").run(contexto -> {
            SyncProperties propriedades = contexto.getBean(SyncProperties.class);
            assertThat(propriedades.token()).isEqualTo("um-token");
            assertThat(propriedades.userId()).isEqualTo("um-usuario");
        });
    }
}
