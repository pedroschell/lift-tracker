package dev.schell.lifttracker;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * CORS com e sem a propriedade. São duas aplicações diferentes, uma por classe
 * interna, porque o filtro é registrado (ou não) na subida.
 */
class CorsTest {

    private static final String ORIGEM_DO_APP = "http://localhost:8081";
    private static final String OUTRA_ORIGEM = "http://outro-site.exemplo";

    @Nested
    @SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
    @ActiveProfiles("test")
    class SemAPropriedade {

        @Autowired
        private TestRestTemplate rest;

        @Test
        void preflightNaoELiberado() {
            ResponseEntity<String> resposta = preflight(rest, ORIGEM_DO_APP);

            assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
            assertThat(resposta.getHeaders().getAccessControlAllowOrigin()).isNull();
        }

        @Test
        void pedidoComOrigemRespondeSemCabecalhoDeCors() {
            ResponseEntity<String> resposta = lerMudancas(rest, ORIGEM_DO_APP, "token-de-teste");

            assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(resposta.getHeaders().getAccessControlAllowOrigin()).isNull();
        }
    }

    @Nested
    @SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
            properties = "lifttracker.cors.allowed-origins=" + ORIGEM_DO_APP)
    @ActiveProfiles("test")
    class ComAPropriedade {

        @Autowired
        private TestRestTemplate rest;

        @Test
        void preflightDaOrigemLiberadaPassaSemToken() {
            ResponseEntity<String> resposta = preflight(rest, ORIGEM_DO_APP);

            assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(resposta.getHeaders().getAccessControlAllowOrigin()).isEqualTo(ORIGEM_DO_APP);
            assertThat(resposta.getHeaders().getAccessControlAllowMethods())
                    .contains(HttpMethod.GET, HttpMethod.POST);
            assertThat(resposta.getHeaders().getAccessControlAllowHeaders())
                    .contains("content-type", "x-sync-token");
        }

        @Test
        void preflightDeOutraOrigemERecusado() {
            ResponseEntity<String> resposta = preflight(rest, OUTRA_ORIGEM);

            assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(resposta.getHeaders().getAccessControlAllowOrigin()).isNull();
        }

        @Test
        void liberarAOrigemNaoDispensaOToken() {
            ResponseEntity<String> resposta = lerMudancas(rest, ORIGEM_DO_APP, null);

            assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
            // Sem este cabeçalho o navegador esconde o 401 do app, que mostraria
            // "sem rede" quando o problema é o token.
            assertThat(resposta.getHeaders().getAccessControlAllowOrigin()).isEqualTo(ORIGEM_DO_APP);
        }

        @Test
        void pedidoComTokenFunciona() {
            ResponseEntity<String> resposta = lerMudancas(rest, ORIGEM_DO_APP, "token-de-teste");

            assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(resposta.getHeaders().getAccessControlAllowOrigin()).isEqualTo(ORIGEM_DO_APP);
        }
    }

    /** O que o navegador manda sozinho antes do POST de verdade. Nunca leva o token. */
    private static ResponseEntity<String> preflight(TestRestTemplate rest, String origem) {
        HttpHeaders cabecalhos = new HttpHeaders();
        cabecalhos.setOrigin(origem);
        cabecalhos.set(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST");
        cabecalhos.set(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "content-type,x-sync-token");

        return rest.exchange("/api/sync", HttpMethod.OPTIONS, new HttpEntity<>(cabecalhos), String.class);
    }

    private static ResponseEntity<String> lerMudancas(TestRestTemplate rest, String origem, String token) {
        HttpHeaders cabecalhos = new HttpHeaders();
        cabecalhos.setOrigin(origem);
        if (token != null) {
            cabecalhos.set("X-Sync-Token", token);
        }

        return rest.exchange("/api/changes?since=0", HttpMethod.GET, new HttpEntity<>(cabecalhos), String.class);
    }
}
