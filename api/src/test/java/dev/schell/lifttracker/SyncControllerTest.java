package dev.schell.lifttracker;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class SyncControllerTest {

    @Autowired
    private TestRestTemplate rest;

    @Autowired
    private JdbcClient jdbc;

    @MockitoSpyBean
    private SyncRepository repositorio;

    @Test
    void healthRespondeUp() {
        ResponseEntity<String> resposta = rest.getForEntity("/actuator/health", String.class);

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resposta.getBody()).contains("\"status\":\"UP\"");
    }

    @Test
    void syncSemTokenDevolve401() {
        ResponseEntity<String> resposta = postSync(null);

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void syncComTokenErradoDevolve401() {
        ResponseEntity<String> resposta = postSync("token-errado");

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void loteComFilhoEPaiJuntosAplicaNaOrdemCerta() {
        String exercicio = java.util.UUID.randomUUID().toString();
        String rotina = java.util.UUID.randomUUID().toString();
        String rotinaExercicio = java.util.UUID.randomUUID().toString();
        String sessao = java.util.UUID.randomUUID().toString();
        String serie = java.util.UUID.randomUUID().toString();
        String agora = java.time.OffsetDateTime.now().toString();

        // Tudo inedito no mesmo lote: e o caso real do primeiro sync de um
        // celular, em que a serie, a sessao e o exercicio nascem juntos.
        String corpo = """
                {
                  "exercises": [{"id": "%s", "name": "Supino reto", "muscle_group": "Peito",
                                 "notes": null, "updated_at": "%s", "deleted_at": null}],
                  "routines": [{"id": "%s", "name": "Treino A",
                                "updated_at": "%s", "deleted_at": null}],
                  "routine_exercises": [{"id": "%s", "routine_id": "%s", "exercise_id": "%s",
                                         "position": 1, "target_sets": 3, "target_reps": 10,
                                         "updated_at": "%s", "deleted_at": null}],
                  "sessions": [{"id": "%s", "routine_id": "%s", "started_at": "%s",
                                "finished_at": null, "updated_at": "%s", "deleted_at": null}],
                  "set_logs": [{"id": "%s", "session_id": "%s", "exercise_id": "%s",
                                "set_number": 1, "weight_kg": 70.0, "reps": 10,
                                "duration_seconds": null, "done_at": "%s",
                                "updated_at": "%s", "deleted_at": null}]
                }
                """.formatted(exercicio, agora,
                rotina, agora,
                rotinaExercicio, rotina, exercicio, agora,
                sessao, rotina, agora, agora,
                serie, sessao, exercicio, agora, agora);

        HttpHeaders cabecalhos = new HttpHeaders();
        cabecalhos.setContentType(MediaType.APPLICATION_JSON);
        cabecalhos.set("X-Sync-Token", "token-de-teste");
        HttpEntity<String> pedido = new HttpEntity<>(corpo, cabecalhos);

        ResponseEntity<String> resposta = rest.exchange("/api/sync", HttpMethod.POST, pedido, String.class);

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resposta.getBody()).contains("cursor");
        assertThat(resposta.getBody()).contains("synced_at");
    }

    @Test
    void loteComPesoAcimaDoLimiteDevolve400() {
        String exercicio = java.util.UUID.randomUUID().toString();
        String rotina = java.util.UUID.randomUUID().toString();
        String sessao = java.util.UUID.randomUUID().toString();
        String serie = java.util.UUID.randomUUID().toString();
        String agora = java.time.OffsetDateTime.now().toString();

        // 70000 kg nao cabe em numeric(6,2). Sem validacao, o Postgres responde
        // overflow, a transacao cai e o cliente recebe 500 — e, como a linha
        // nunca sai da fila dele, todo sync seguinte falha para sempre.
        String corpo = """
                {
                  "exercises": [{"id": "%s", "name": "Supino reto", "muscle_group": "Peito",
                                 "notes": null, "updated_at": "%s", "deleted_at": null}],
                  "routines": [{"id": "%s", "name": "Treino A",
                                "updated_at": "%s", "deleted_at": null}],
                  "routine_exercises": [],
                  "sessions": [{"id": "%s", "routine_id": "%s", "started_at": "%s",
                                "finished_at": null, "updated_at": "%s", "deleted_at": null}],
                  "set_logs": [{"id": "%s", "session_id": "%s", "exercise_id": "%s",
                                "set_number": 1, "weight_kg": 70000, "reps": 10,
                                "duration_seconds": null, "done_at": "%s",
                                "updated_at": "%s", "deleted_at": null}]
                }
                """.formatted(exercicio, agora,
                rotina, agora,
                sessao, rotina, agora, agora,
                serie, sessao, exercicio, agora, agora);

        HttpHeaders cabecalhos = new HttpHeaders();
        cabecalhos.setContentType(MediaType.APPLICATION_JSON);
        cabecalhos.set("X-Sync-Token", "token-de-teste");
        HttpEntity<String> pedido = new HttpEntity<>(corpo, cabecalhos);

        ResponseEntity<String> resposta = rest.exchange("/api/sync", HttpMethod.POST, pedido, String.class);

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(resposta.getBody()).contains("weight_kg");
    }

    @Test
    void equipamentoForaDaListaDevolve400() throws JSONException {
        ResponseEntity<String> resposta = enviarLote(loteComExercicio(UUID.randomUUID(), "\"esteira\"", "null"));

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(erro(resposta)).contains("equipment");
    }

    @Test
    void osQuatroEquipamentosENuloSaoAceitos() {
        List<String> aceitos = List.of("\"barbell\"", "\"dumbbell\"", "\"stack\"", "\"bodyweight\"", "null");

        for (String equipamento : aceitos) {
            ResponseEntity<String> resposta = enviarLote(loteComExercicio(UUID.randomUUID(), equipamento, "null"));

            assertThat(resposta.getStatusCode()).as("equipment " + equipamento).isEqualTo(HttpStatus.OK);
        }
    }

    @Test
    void pesoDaBarraForaDaFaixaDevolve400() throws JSONException {
        // 999.995 é menor que 1000, mas o Postgres arredonda para 1000.00 ao gravar
        // e a coluna numeric(5,2) estoura.
        List<String> foraDaFaixa = List.of("-0.01", "999.995", "1000");

        for (String peso : foraDaFaixa) {
            ResponseEntity<String> resposta = enviarLote(loteComExercicio(UUID.randomUUID(), "\"barbell\"", peso));

            assertThat(resposta.getStatusCode()).as("bar_weight_kg " + peso).isEqualTo(HttpStatus.BAD_REQUEST);
            assertThat(erro(resposta)).contains("bar_weight_kg");
        }
    }

    @Test
    void pesoDaBarraNosLimitesEAceito() {
        List<String> noLimite = List.of("0", "999.99");

        for (String peso : noLimite) {
            ResponseEntity<String> resposta = enviarLote(loteComExercicio(UUID.randomUUID(), "\"barbell\"", peso));

            assertThat(resposta.getStatusCode()).as("bar_weight_kg " + peso).isEqualTo(HttpStatus.OK);
        }
    }

    @Test
    void posicaoDaRotinaAbaixoDeUmDevolve400() throws JSONException {
        String lote = """
                {"routines": [{"id": "%s", "name": "Treino A", "position": 0,
                               "updated_at": "2026-03-01T10:00:00.000Z"}]}
                """.formatted(UUID.randomUUID());

        ResponseEntity<String> resposta = enviarLote(lote);

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(erro(resposta)).contains("position");
    }

    /**
     * Campo obrigatório vazio estouraria o not null do banco e viraria 500, que
     * para o celular parece falha passageira e convida a reenviar para sempre.
     */
    @Test
    void campoObrigatorioAusenteDevolve400ComONomeDoCampo() throws JSONException {
        String id = UUID.randomUUID().toString();
        String quando = "2026-03-01T10:00:00.000Z";

        JSONObject exercicio = new JSONObject().put("id", id).put("name", "Supino reto").put("updated_at", quando);
        conferirObrigatorios("exercises", exercicio, List.of("id", "name", "updated_at"));

        JSONObject rotina = new JSONObject().put("id", id).put("name", "Treino A").put("updated_at", quando);
        conferirObrigatorios("routines", rotina, List.of("id", "name", "updated_at"));

        JSONObject rotinaExercicio = new JSONObject().put("id", id).put("routine_id", id)
                .put("exercise_id", id).put("position", 1).put("updated_at", quando);
        conferirObrigatorios("routine_exercises", rotinaExercicio,
                List.of("id", "routine_id", "exercise_id", "updated_at"));

        JSONObject sessao = new JSONObject().put("id", id).put("started_at", quando).put("updated_at", quando);
        conferirObrigatorios("sessions", sessao, List.of("id", "started_at", "updated_at"));

        JSONObject serie = new JSONObject().put("id", id).put("session_id", id).put("exercise_id", id)
                .put("set_number", 1).put("done_at", quando).put("updated_at", quando);
        conferirObrigatorios("set_logs", serie,
                List.of("id", "session_id", "exercise_id", "done_at", "updated_at"));
    }

    @Test
    void linhaNulaDevolve400ComONomeDaLista() throws JSONException {
        List<String> listas = List.of("exercises", "routines", "routine_exercises", "sessions", "set_logs");

        for (String lista : listas) {
            ResponseEntity<String> resposta = enviarLote("{\"" + lista + "\": [null]}");

            assertThat(resposta.getStatusCode()).as(lista).isEqualTo(HttpStatus.BAD_REQUEST);
            assertThat(erro(resposta)).contains(lista);
        }
    }

    @Test
    void chaveEstrangeiraInexistenteDevolve400ENaoGravaNadaDoLote() throws JSONException {
        UUID exercicio = UUID.randomUUID();
        UUID sessaoQueNaoExiste = UUID.randomUUID();
        // O exercício é válido e entra antes da série: se o lote não fosse tudo ou
        // nada, ele ficaria gravado.
        String lote = """
                {"exercises": [{"id": "%s", "name": "Supino reto", "updated_at": "2026-03-01T10:00:00.000Z"}],
                 "set_logs": [{"id": "%s", "session_id": "%s", "exercise_id": "%s", "set_number": 1,
                               "done_at": "2026-03-01T10:00:00.000Z", "updated_at": "2026-03-01T10:00:00.000Z"}]}
                """.formatted(exercicio, UUID.randomUUID(), sessaoQueNaoExiste, exercicio);

        ResponseEntity<String> resposta = enviarLote(lote);

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(erro(resposta)).contains("session_id").contains(sessaoQueNaoExiste.toString());
        assertSemDetalheInterno(resposta);

        Long gravados = jdbc.sql("select count(*) from exercise where id = :id")
                .param("id", exercicio)
                .query(Long.class)
                .single();
        assertThat(gravados).isZero();
    }

    @Test
    void cadaChaveEstrangeiraInexistenteENomeada() throws JSONException {
        String inexistente = UUID.randomUUID().toString();
        String id = UUID.randomUUID().toString();
        String quando = "2026-03-01T10:00:00.000Z";

        JSONArray exercicios = new JSONArray().put(new JSONObject()
                .put("id", id).put("name", "Supino reto").put("updated_at", quando));
        JSONArray rotinas = new JSONArray().put(new JSONObject()
                .put("id", id).put("name", "Treino A").put("updated_at", quando));
        JSONArray sessoes = new JSONArray().put(new JSONObject()
                .put("id", id).put("started_at", quando).put("updated_at", quando));

        JSONObject itemSemRotina = new JSONObject().put("id", id).put("routine_id", inexistente)
                .put("exercise_id", id).put("position", 1).put("updated_at", quando);
        conferirChaveInexistente("routine_id", inexistente, new JSONObject()
                .put("exercises", exercicios).put("routine_exercises", new JSONArray().put(itemSemRotina)));

        JSONObject itemSemExercicio = new JSONObject().put("id", id).put("routine_id", id)
                .put("exercise_id", inexistente).put("position", 1).put("updated_at", quando);
        conferirChaveInexistente("exercise_id", inexistente, new JSONObject()
                .put("routines", rotinas).put("routine_exercises", new JSONArray().put(itemSemExercicio)));

        JSONObject sessaoSemRotina = new JSONObject().put("id", id).put("routine_id", inexistente)
                .put("started_at", quando).put("updated_at", quando);
        conferirChaveInexistente("routine_id", inexistente, new JSONObject()
                .put("sessions", new JSONArray().put(sessaoSemRotina)));

        JSONObject serieSemExercicio = new JSONObject().put("id", id).put("session_id", id)
                .put("exercise_id", inexistente).put("set_number", 1)
                .put("done_at", quando).put("updated_at", quando);
        conferirChaveInexistente("exercise_id", inexistente, new JSONObject()
                .put("sessions", sessoes).put("set_logs", new JSONArray().put(serieSemExercicio)));
    }

    @Test
    void corpoQueNaoEUmLoteDevolve400() throws JSONException {
        List<String> malformados = List.of("", "isto não é json", "{\"exercises\": [", "[]", "null");

        for (String malformado : malformados) {
            ResponseEntity<String> resposta = enviarLote(malformado);

            assertThat(resposta.getStatusCode()).as("corpo: " + malformado).isEqualTo(HttpStatus.BAD_REQUEST);
            assertThat(erro(resposta)).as("corpo: " + malformado).isNotBlank();
            assertSemDetalheInterno(resposta);
        }
    }

    @Test
    void valorDeTipoErradoDevolve400ComONomeDoCampo() throws JSONException {
        String exercicioComDataRuim = """
                {"exercises": [{"id": "%s", "name": "Supino reto", "updated_at": "ontem"}]}
                """.formatted(UUID.randomUUID());
        String serieComRepsRuim = """
                {"set_logs": [{"id": "%s", "set_number": 1, "reps": 99999999999}]}
                """.formatted(UUID.randomUUID());
        String rotinaComIdRuim = """
                {"routines": [{"id": "123", "name": "Treino A", "updated_at": "2026-03-01T10:00:00.000Z"}]}
                """;

        ResponseEntity<String> dataRuim = enviarLote(exercicioComDataRuim);
        ResponseEntity<String> repsRuim = enviarLote(serieComRepsRuim);
        ResponseEntity<String> idRuim = enviarLote(rotinaComIdRuim);

        assertThat(dataRuim.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(erro(dataRuim)).contains("updated_at");
        assertThat(repsRuim.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(erro(repsRuim)).contains("reps");
        assertThat(idRuim.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(erro(idRuim)).contains("id");
        assertSemDetalheInterno(dataRuim);
        assertSemDetalheInterno(repsRuim);
        assertSemDetalheInterno(idRuim);
    }

    @Test
    void valorQueSoOBancoRecusaDevolve400SemDetalhe() throws JSONException {
        // O caractere nulo é JSON válido e texto Java válido, mas o Postgres não
        // guarda. Serve de amostra do que nenhuma validação nossa previu.
        String lote = """
                {"exercises": [{"id": "%s", "name": "Supino\\u0000reto",
                                "updated_at": "2026-03-01T10:00:00.000Z"}]}
                """.formatted(UUID.randomUUID());

        ResponseEntity<String> resposta = enviarLote(lote);

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(erro(resposta)).isNotBlank();
        assertSemDetalheInterno(resposta);
    }

    @Test
    void falhaInternaDevolve500SemDetalhe() {
        // Falha que ninguém previu: a mensagem dela não pode chegar ao cliente.
        doThrow(new IllegalStateException("detalhe interno"))
                .when(repositorio).upsertExercise(any(), anyString());

        ResponseEntity<String> resposta = enviarLote(loteComExercicio(UUID.randomUUID(), "null", "null"));

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(resposta.getBody()).doesNotContain("detalhe interno");
        assertSemDetalheInterno(resposta);
    }

    private void conferirObrigatorios(String lista, JSONObject linhaCompleta, List<String> campos)
            throws JSONException {
        for (String campo : campos) {
            JSONObject linha = new JSONObject(linhaCompleta.toString());
            linha.remove(campo);
            JSONObject lote = new JSONObject().put(lista, new JSONArray().put(linha));

            ResponseEntity<String> resposta = enviarLote(lote.toString());

            assertThat(resposta.getStatusCode()).as(lista + " sem " + campo).isEqualTo(HttpStatus.BAD_REQUEST);
            assertThat(erro(resposta)).as(lista + " sem " + campo).startsWith(campo + " ");
        }
    }

    private void conferirChaveInexistente(String campo, String inexistente, JSONObject lote) throws JSONException {
        ResponseEntity<String> resposta = enviarLote(lote.toString());

        assertThat(resposta.getStatusCode()).as(lote.toString()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(erro(resposta)).startsWith(campo + " ").contains(inexistente);
        assertSemDetalheInterno(resposta);
    }

    /** Trocar o SYNC_USER_ID num banco já usado: o app precisa saber que não é falta de rede. */
    @Test
    void linhaDeOutroUsuarioDevolve400ComOMotivo() throws JSONException {
        UUID id = UUID.randomUUID();
        enviarLote(loteComExercicio(id, "null", "null"));
        jdbc.sql("update exercise set user_id = 'outro-usuario' where id = :id")
                .param("id", id)
                .update();

        ResponseEntity<String> resposta = enviarLote(loteComExercicio(id, "null", "null"));

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(erro(resposta)).contains(id.toString()).contains("SYNC_USER_ID");
        assertSemDetalheInterno(resposta);
    }

    /** Nome de tabela, SQL, classe Java ou pilha no corpo é vazamento, em 400 ou em 500. */
    private void assertSemDetalheInterno(ResponseEntity<String> resposta) {
        assertThat(resposta.getBody()).doesNotContainIgnoringCase("insert into", "constraint", "exception",
                "dev.schell", "org.", "java.", "trace", "relation", "table", "_fkey");
    }

    private String erro(ResponseEntity<String> resposta) throws JSONException {
        return new JSONObject(resposta.getBody()).getString("erro");
    }

    /** Equipamento e peso da barra entram como JSON cru: o texto já vem entre aspas. */
    private String loteComExercicio(UUID id, String equipamento, String pesoDaBarra) {
        return """
                {"exercises": [{"id": "%s", "name": "Supino reto", "muscle_group": "Peito",
                                "equipment": %s, "bar_weight_kg": %s, "notes": null,
                                "updated_at": "2026-03-01T10:00:00.000Z", "deleted_at": null}]}
                """.formatted(id, equipamento, pesoDaBarra);
    }

    private ResponseEntity<String> enviarLote(String corpo) {
        HttpHeaders cabecalhos = new HttpHeaders();
        cabecalhos.setContentType(MediaType.APPLICATION_JSON);
        cabecalhos.set("X-Sync-Token", "token-de-teste");

        return rest.exchange("/api/sync", HttpMethod.POST, new HttpEntity<>(corpo, cabecalhos), String.class);
    }

    private ResponseEntity<String> postSync(String token) {
        HttpHeaders cabecalhos = new HttpHeaders();
        cabecalhos.setContentType(MediaType.APPLICATION_JSON);
        if (token != null) {
            cabecalhos.set("X-Sync-Token", token);
        }

        HttpEntity<String> pedido = new HttpEntity<>("{}", cabecalhos);
        return rest.exchange("/api/sync", HttpMethod.POST, pedido, String.class);
    }
}
