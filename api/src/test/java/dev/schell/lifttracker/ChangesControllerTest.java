package dev.schell.lifttracker;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.skyscreamer.jsonassert.JSONAssert;
import org.skyscreamer.jsonassert.JSONCompareMode;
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

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.zip.GZIPInputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertAll;

/**
 * O GET /api/changes por HTTP, do jeito que o aparelho usa: o que subiu num POST
 * tem de descer igual.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class ChangesControllerTest {

    private static final String TOKEN = "token-de-teste";

    // Duas linhas por tabela: a primeira com todo campo preenchido, a segunda com
    // nulo em todo campo que aceita nulo. As datas são todas diferentes para que
    // uma coluna trocada pela outra apareça como erro. E a primeira tem o id maior,
    // para a ordem da sequência não coincidir com a ordem do id.
    private static final String EXERCICIOS = """
            [{"id": "e0000000-0000-4000-8000-000000000002", "name": "Supino reto",
              "muscle_group": "Peito", "equipment": "barbell", "bar_weight_kg": 20.25,
              "notes": "Banco no terceiro furo",
              "updated_at": "2026-03-01T10:15:30.123Z", "deleted_at": "2026-03-02T08:00:00.000Z"},
             {"id": "e0000000-0000-4000-8000-000000000001", "name": "Prancha",
              "muscle_group": null, "equipment": null, "bar_weight_kg": null,
              "notes": null,
              "updated_at": "2026-01-01T00:00:00.000Z", "deleted_at": null}]
            """;

    private static final String ROTINAS = """
            [{"id": "a0000000-0000-4000-8000-000000000002", "name": "Treino A", "position": 2,
              "updated_at": "2026-03-03T11:00:00.500Z", "deleted_at": "2026-03-04T12:00:00.010Z"},
             {"id": "a0000000-0000-4000-8000-000000000001", "name": "Treino B", "position": 3,
              "updated_at": "2026-03-05T13:00:00.000Z", "deleted_at": null}]
            """;

    private static final String ROTINA_EXERCICIOS = """
            [{"id": "b0000000-0000-4000-8000-000000000002",
              "routine_id": "a0000000-0000-4000-8000-000000000002",
              "exercise_id": "e0000000-0000-4000-8000-000000000002",
              "position": 5, "target_sets": 4, "target_reps": 12,
              "updated_at": "2026-03-06T14:00:00.000Z", "deleted_at": "2026-03-07T15:00:00.000Z"},
             {"id": "b0000000-0000-4000-8000-000000000001",
              "routine_id": "a0000000-0000-4000-8000-000000000001",
              "exercise_id": "e0000000-0000-4000-8000-000000000001",
              "position": 1, "target_sets": null, "target_reps": null,
              "updated_at": "2026-03-08T16:00:00.000Z", "deleted_at": null}]
            """;

    private static final String SESSOES = """
            [{"id": "c0000000-0000-4000-8000-000000000002",
              "routine_id": "a0000000-0000-4000-8000-000000000002",
              "started_at": "2026-03-09T17:00:00.000Z", "finished_at": "2026-03-09T18:10:00.000Z",
              "updated_at": "2026-03-09T18:10:00.001Z", "deleted_at": "2026-03-10T09:00:00.000Z"},
             {"id": "c0000000-0000-4000-8000-000000000001",
              "routine_id": null,
              "started_at": "2026-03-11T19:00:00.000Z", "finished_at": null,
              "updated_at": "2026-03-11T19:00:00.002Z", "deleted_at": null}]
            """;

    private static final String SERIES = """
            [{"id": "d0000000-0000-4000-8000-000000000002",
              "session_id": "c0000000-0000-4000-8000-000000000002",
              "exercise_id": "e0000000-0000-4000-8000-000000000002",
              "set_number": 3, "weight_kg": 72.75, "reps": 8, "duration_seconds": 45,
              "done_at": "2026-03-09T17:20:00.000Z",
              "updated_at": "2026-03-09T17:21:00.000Z", "deleted_at": "2026-03-09T17:22:00.000Z"},
             {"id": "d0000000-0000-4000-8000-000000000001",
              "session_id": "c0000000-0000-4000-8000-000000000001",
              "exercise_id": "e0000000-0000-4000-8000-000000000001",
              "set_number": 1, "weight_kg": null, "reps": null, "duration_seconds": null,
              "done_at": "2026-03-11T19:05:00.000Z",
              "updated_at": "2026-03-11T19:06:00.000Z", "deleted_at": null}]
            """;

    @Autowired
    private TestRestTemplate rest;

    @Autowired
    private JdbcClient jdbc;

    @BeforeEach
    void limpar() {
        jdbc.sql("truncate exercise, routine, routine_exercise, session, set_log").update();
    }

    @Test
    void cadaTabelaDesceComoSubiu() throws JSONException {
        sincronizar(loteCompleto());

        conferirAsCincoTabelas(mudancasDepoisDe(0), EXERCICIOS, ROTINAS, ROTINA_EXERCICIOS, SESSOES, SERIES);
    }

    /**
     * O mesmo para linha que já existe, que passa pelo "do update" e não pelo insert.
     * Trocar os ids entre as duas linhas muda o valor de todo campo de uma vez, e faz
     * valor virar nulo e nulo virar valor. Coluna esquecida no update aparece aqui.
     */
    @Test
    void linhaEditadaDesceComTodosOsCamposNovos() throws JSONException {
        long cursor = sincronizar(loteCompleto()).getLong("cursor");
        String exercicios = comIdsTrocados(EXERCICIOS);
        String rotinas = comIdsTrocados(ROTINAS);
        String rotinaExercicios = comIdsTrocados(ROTINA_EXERCICIOS);
        String sessoes = comIdsTrocados(SESSOES);
        String series = comIdsTrocados(SERIES);

        sincronizar(lote(exercicios, rotinas, rotinaExercicios, sessoes, series));

        conferirAsCincoTabelas(mudancasDepoisDe(cursor), exercicios, rotinas, rotinaExercicios, sessoes, series);
    }

    @Test
    void respostaTemSoOsCamposDoContrato() throws JSONException {
        JSONObject mudancas = mudancasDepoisDe(0);

        List<String> campos = new ArrayList<>();
        JSONArray nomes = mudancas.names();
        for (int i = 0; i < nomes.length(); i++) {
            campos.add(nomes.getString(i));
        }

        assertThat(campos).containsExactlyInAnyOrder("exercises", "routines", "routine_exercises",
                "sessions", "set_logs", "cursor", "synced_at", "server_id");
    }

    @Test
    void linhaExcluidaDepoisDesceComDeletedAt() throws JSONException {
        String id = UUID.randomUUID().toString();
        long cursor = sincronizar(loteComExercicio(id, "Supino reto", "null")).getLong("cursor");

        sincronizar(loteComExercicio(id, "Supino reto", "\"2026-03-02T08:00:00.000Z\""));

        JSONArray exercicios = mudancasDepoisDe(cursor).getJSONArray("exercises");
        assertThat(exercicios.length()).isEqualTo(1);
        assertThat(exercicios.getJSONObject(0).getString("id")).isEqualTo(id);
        assertThat(exercicios.getJSONObject(0).getString("deleted_at")).isEqualTo("2026-03-02T08:00:00.000Z");
    }

    @Test
    void sinceNoMeioTrazSoOQueVeioDepois() throws JSONException {
        String antigo = UUID.randomUUID().toString();
        String novo = UUID.randomUUID().toString();
        long cursorDoMeio = sincronizar(loteComExercicio(antigo, "Supino reto", "null")).getLong("cursor");
        long cursorDoFim = sincronizar(loteComExercicio(novo, "Remada baixa", "null")).getLong("cursor");

        JSONObject mudancas = mudancasDepoisDe(cursorDoMeio);

        assertThat(ids(mudancas.getJSONArray("exercises"))).containsExactly(novo);
        assertThat(mudancas.getLong("cursor")).isEqualTo(cursorDoFim);
    }

    @Test
    void sinceIgualAoUltimoCursorTrazListasVaziasEOMesmoCursor() throws JSONException {
        for (String lote : umLotePorTabela()) {
            long cursor = sincronizar(lote).getLong("cursor");

            JSONObject mudancas = mudancasDepoisDe(cursor);

            assertThat(quantidadeDeLinhas(mudancas)).as(lote).isZero();
            assertThat(mudancas.getLong("cursor")).as(lote).isEqualTo(cursor);
        }
    }

    @Test
    void cursorEOMaiorNumeroDevolvidoSejaQualForATabela() throws JSONException {
        for (String lote : umLotePorTabela()) {
            long cursorDoPost = sincronizar(lote).getLong("cursor");

            assertThat(mudancasDepoisDe(0).getLong("cursor")).as(lote).isEqualTo(cursorDoPost);
        }
    }

    @Test
    void linhaReenviadaMudaDeSequenciaEReaparece() throws JSONException {
        String primeiro = UUID.randomUUID().toString();
        String segundo = UUID.randomUUID().toString();
        sincronizar(loteComExercicio(primeiro, "Supino reto", "null"));
        long cursor = sincronizar(loteComExercicio(segundo, "Remada baixa", "null")).getLong("cursor");
        assertThat(ids(mudancasDepoisDe(cursor).getJSONArray("exercises"))).isEmpty();

        sincronizar(loteComExercicio(primeiro, "Supino reto", "null"));

        JSONObject depoisDoCursor = mudancasDepoisDe(cursor);
        assertThat(ids(depoisDoCursor.getJSONArray("exercises"))).containsExactly(primeiro);
        assertThat(depoisDoCursor.getLong("cursor")).isGreaterThan(cursor);

        // Na leitura completa ela passa para o fim: a ordem é a da sequência.
        assertThat(ids(mudancasDepoisDe(0).getJSONArray("exercises"))).containsExactly(segundo, primeiro);
    }

    @Test
    void sinceAusenteValeZero() throws JSONException {
        String id = UUID.randomUUID().toString();
        sincronizar(loteComExercicio(id, "Supino reto", "null"));

        ResponseEntity<String> resposta = chamar(HttpMethod.GET, "/api/changes", TOKEN, null);

        assertThat(resposta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(ids(new JSONObject(resposta.getBody()).getJSONArray("exercises"))).containsExactly(id);
    }

    @Test
    void sinceNegativoOuNaoNumericoDevolve400() throws JSONException {
        List<String> invalidos = List.of("-1", "abc", "1.5", "99999999999999999999");

        for (String invalido : invalidos) {
            ResponseEntity<String> resposta =
                    chamar(HttpMethod.GET, "/api/changes?since=" + invalido, TOKEN, null);

            assertThat(resposta.getStatusCode()).as("since=" + invalido).isEqualTo(HttpStatus.BAD_REQUEST);
            assertThat(new JSONObject(resposta.getBody()).getString("erro")).contains("since");
        }
    }

    @Test
    void tokenAusenteOuErradoDevolve401SemCorpo() {
        ResponseEntity<String> semToken = chamar(HttpMethod.GET, "/api/changes?since=0", null, null);
        ResponseEntity<String> tokenErrado = chamar(HttpMethod.GET, "/api/changes?since=0", "token-errado", null);

        assertThat(semToken.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(semToken.getBody()).isNull();
        assertThat(tokenErrado.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(tokenErrado.getBody()).isNull();
    }

    @Test
    void linhaDeOutroUsuarioNuncaAparece() throws JSONException {
        String meu = UUID.randomUUID().toString();
        long meuCursor = sincronizar(loteComExercicio(meu, "Supino reto", "null")).getLong("cursor");
        gravarUmaLinhaPorTabelaDeOutroUsuario();

        JSONObject mudancas = mudancasDepoisDe(0);

        assertThat(quantidadeDeLinhas(mudancas)).isEqualTo(1);
        assertThat(ids(mudancas.getJSONArray("exercises"))).containsExactly(meu);
        // As linhas do outro têm números maiores. Se entrassem na conta do cursor,
        // o aparelho pularia o que este usuário gravar em seguida.
        assertThat(mudancas.getLong("cursor")).isEqualTo(meuCursor);
    }

    @Test
    void serverIdEOMesmoNoPostENoGetENaoMudaEntreChamadas() throws JSONException {
        String doPrimeiroPost = sincronizar("{}").getString("server_id");
        String doPrimeiroGet = mudancasDepoisDe(0).getString("server_id");
        String doSegundoPost = sincronizar("{}").getString("server_id");
        String doSegundoGet = mudancasDepoisDe(0).getString("server_id");

        // fromString lança se não for UUID.
        assertThat(UUID.fromString(doPrimeiroPost)).isNotNull();
        assertThat(doPrimeiroGet).isEqualTo(doPrimeiroPost);
        assertThat(doSegundoPost).isEqualTo(doPrimeiroPost);
        assertThat(doSegundoGet).isEqualTo(doPrimeiroPost);
    }

    @Test
    void posicaoAusenteDaRotinaValeUm() throws JSONException {
        String lote = """
                {"routines": [{"id": "%s", "name": "Treino A",
                               "updated_at": "2026-03-03T11:00:00.000Z", "deleted_at": null}]}
                """.formatted(UUID.randomUUID());
        sincronizar(lote);

        JSONObject rotina = mudancasDepoisDe(0).getJSONArray("routines").getJSONObject(0);

        assertThat(rotina.getInt("position")).isEqualTo(1);
    }

    @Test
    void dataComOutroFusoDesceNoMesmoInstanteEmUtc() throws JSONException {
        String id = UUID.randomUUID().toString();
        sincronizar(loteComExercicio(id, "Supino reto", "\"2026-03-02T08:00:00-03:00\""));

        JSONObject exercicio = mudancasDepoisDe(0).getJSONArray("exercises").getJSONObject(0);

        // Três casas sempre, como o toISOString() do celular: lá a data é texto e a
        // ordenação é de texto, então o tamanho tem de ser um só.
        assertThat(exercicio.getString("deleted_at")).isEqualTo("2026-03-02T11:00:00.000Z");
    }

    @Test
    void respostaVaiComprimidaParaQuemAceitaGzip() throws IOException {
        for (int i = 0; i < 30; i++) {
            sincronizarSemConferir(loteComExercicio(UUID.randomUUID().toString(), "Supino reto", "null"));
        }

        HttpHeaders cabecalhos = new HttpHeaders();
        cabecalhos.set("X-Sync-Token", TOKEN);
        cabecalhos.set(HttpHeaders.ACCEPT_ENCODING, "gzip");
        ResponseEntity<byte[]> resposta = rest.exchange("/api/changes?since=0", HttpMethod.GET,
                new HttpEntity<>(cabecalhos), byte[].class);

        assertThat(resposta.getHeaders().getFirst(HttpHeaders.CONTENT_ENCODING)).isEqualTo("gzip");
        GZIPInputStream descomprimido = new GZIPInputStream(new ByteArrayInputStream(resposta.getBody()));
        String corpo = new String(descomprimido.readAllBytes(), StandardCharsets.UTF_8);
        assertThat(corpo).startsWith("{\"exercises\":[{");
        assertThat(resposta.getBody().length).isLessThan(corpo.length());
    }

    /** STRICT também reprova campo a mais, então pega user_id ou server_seq vazando. */
    private void conferirAsCincoTabelas(JSONObject mudancas, String exercicios, String rotinas,
            String rotinaExercicios, String sessoes, String series) {
        assertAll(
                () -> JSONAssert.assertEquals(exercicios,
                        mudancas.getJSONArray("exercises"), JSONCompareMode.STRICT),
                () -> JSONAssert.assertEquals(rotinas,
                        mudancas.getJSONArray("routines"), JSONCompareMode.STRICT),
                () -> JSONAssert.assertEquals(rotinaExercicios,
                        mudancas.getJSONArray("routine_exercises"), JSONCompareMode.STRICT),
                () -> JSONAssert.assertEquals(sessoes,
                        mudancas.getJSONArray("sessions"), JSONCompareMode.STRICT),
                () -> JSONAssert.assertEquals(series,
                        mudancas.getJSONArray("set_logs"), JSONCompareMode.STRICT));
    }

    private String comIdsTrocados(String linhas) throws JSONException {
        JSONArray lista = new JSONArray(linhas);
        JSONObject primeira = lista.getJSONObject(0);
        JSONObject segunda = lista.getJSONObject(1);
        String idDaPrimeira = primeira.getString("id");
        primeira.put("id", segunda.getString("id"));
        segunda.put("id", idDaPrimeira);

        return lista.toString();
    }

    private String loteCompleto() {
        return lote(EXERCICIOS, ROTINAS, ROTINA_EXERCICIOS, SESSOES, SERIES);
    }

    private String lote(String exercicios, String rotinas, String rotinaExercicios, String sessoes, String series) {
        return """
                {"exercises": %s, "routines": %s, "routine_exercises": %s, "sessions": %s, "set_logs": %s}
                """.formatted(exercicios, rotinas, rotinaExercicios, sessoes, series);
    }

    /** Uma tabela em cada lote, pai antes de filho, para o maior número cair em todas elas. */
    private List<String> umLotePorTabela() {
        return List.of(
                "{\"exercises\": " + EXERCICIOS + "}",
                "{\"routines\": " + ROTINAS + "}",
                "{\"routine_exercises\": " + ROTINA_EXERCICIOS + "}",
                "{\"sessions\": " + SESSOES + "}",
                "{\"set_logs\": " + SERIES + "}");
    }

    private int quantidadeDeLinhas(JSONObject mudancas) throws JSONException {
        List<String> tabelas = List.of("exercises", "routines", "routine_exercises", "sessions", "set_logs");
        int quantidade = 0;
        for (String tabela : tabelas) {
            quantidade = quantidade + mudancas.getJSONArray(tabela).length();
        }

        return quantidade;
    }

    /** O deletedAt entra como JSON cru: "null" ou a data já entre aspas. */
    private String loteComExercicio(String id, String nome, String deletedAt) {
        return """
                {"exercises": [{"id": "%s", "name": "%s", "muscle_group": "Peito",
                                "equipment": "barbell", "bar_weight_kg": 20, "notes": null,
                                "updated_at": "2026-03-01T10:15:30.123Z", "deleted_at": %s}]}
                """.formatted(id, nome, deletedAt);
    }

    private void gravarUmaLinhaPorTabelaDeOutroUsuario() {
        UUID exercicio = UUID.randomUUID();
        UUID rotina = UUID.randomUUID();
        UUID sessao = UUID.randomUUID();

        jdbc.sql("""
                insert into exercise (id, user_id, name, updated_at, server_seq, synced_at)
                values (:id, 'outro', 'Exercicio do outro', now(), nextval('sync_seq'), now())
                """).param("id", exercicio).update();
        jdbc.sql("""
                insert into routine (id, user_id, name, updated_at, server_seq, synced_at)
                values (:id, 'outro', 'Treino do outro', now(), nextval('sync_seq'), now())
                """).param("id", rotina).update();
        jdbc.sql("""
                insert into routine_exercise (id, user_id, routine_id, exercise_id, position,
                                              updated_at, server_seq, synced_at)
                values (:id, 'outro', :rotina, :exercicio, 1, now(), nextval('sync_seq'), now())
                """).param("id", UUID.randomUUID()).param("rotina", rotina).param("exercicio", exercicio).update();
        jdbc.sql("""
                insert into session (id, user_id, routine_id, started_at, updated_at, server_seq, synced_at)
                values (:id, 'outro', :rotina, now(), now(), nextval('sync_seq'), now())
                """).param("id", sessao).param("rotina", rotina).update();
        jdbc.sql("""
                insert into set_log (id, user_id, session_id, exercise_id, set_number,
                                     done_at, updated_at, server_seq, synced_at)
                values (:id, 'outro', :sessao, :exercicio, 1, now(), now(), nextval('sync_seq'), now())
                """).param("id", UUID.randomUUID()).param("sessao", sessao).param("exercicio", exercicio).update();
    }

    private JSONObject sincronizar(String lote) throws JSONException {
        ResponseEntity<String> resposta = sincronizarSemConferir(lote);
        assertThat(resposta.getStatusCode()).as(resposta.getBody()).isEqualTo(HttpStatus.OK);
        return new JSONObject(resposta.getBody());
    }

    private ResponseEntity<String> sincronizarSemConferir(String lote) {
        return chamar(HttpMethod.POST, "/api/sync", TOKEN, lote);
    }

    private JSONObject mudancasDepoisDe(long since) throws JSONException {
        ResponseEntity<String> resposta = chamar(HttpMethod.GET, "/api/changes?since=" + since, TOKEN, null);
        assertThat(resposta.getStatusCode()).as(resposta.getBody()).isEqualTo(HttpStatus.OK);
        return new JSONObject(resposta.getBody());
    }

    private ResponseEntity<String> chamar(HttpMethod metodo, String caminho, String token, String corpo) {
        HttpHeaders cabecalhos = new HttpHeaders();
        cabecalhos.setContentType(MediaType.APPLICATION_JSON);
        if (token != null) {
            cabecalhos.set("X-Sync-Token", token);
        }

        return rest.exchange(caminho, metodo, new HttpEntity<>(corpo, cabecalhos), String.class);
    }

    private List<String> ids(JSONArray linhas) throws JSONException {
        List<String> ids = new ArrayList<>();
        for (int i = 0; i < linhas.length(); i++) {
            ids.add(linhas.getJSONObject(i).getString("id"));
        }

        return ids;
    }
}
