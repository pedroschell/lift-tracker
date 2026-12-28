package dev.schell.lifttracker;

import dev.schell.lifttracker.dto.ExerciseDto;
import dev.schell.lifttracker.dto.RoutineDto;
import dev.schell.lifttracker.dto.RoutineExerciseDto;
import dev.schell.lifttracker.dto.SessionDto;
import dev.schell.lifttracker.dto.SetLogDto;
import dev.schell.lifttracker.dto.SyncRequest;
import dev.schell.lifttracker.dto.SyncResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("test")
class SyncRepositoryTest {

    private static final String USUARIO = "pedro";
    private static final String OUTRO_USUARIO = "outro";

    @Autowired
    private SyncRepository repositorio;

    @Autowired
    private SyncService servico;

    @Autowired
    private JdbcClient jdbc;

    private UUID idExercicio;
    private UUID idRotina;
    private UUID idSessao;
    private OffsetDateTime agora;

    @BeforeEach
    void limparEPreparar() {
        jdbc.sql("delete from set_log").update();
        jdbc.sql("delete from session").update();
        jdbc.sql("delete from routine_exercise").update();
        jdbc.sql("delete from routine").update();
        jdbc.sql("delete from exercise").update();

        idExercicio = UUID.randomUUID();
        idRotina = UUID.randomUUID();
        idSessao = UUID.randomUUID();
        agora = OffsetDateTime.now();
    }

    @Test
    void loteNovoInsereEAtribuiSequenciaCrescente() {
        long sequenciaExercicio = repositorio.upsertExercise(exercicio("Supino reto"), USUARIO);
        long sequenciaRotina = repositorio.upsertRoutine(rotina(), USUARIO);
        long sequenciaSessao = repositorio.upsertSession(sessao(), USUARIO);
        long sequenciaSerie = repositorio.upsertSetLog(serie(1, new BigDecimal("70.00"), 10, null), USUARIO);

        assertThat(sequenciaRotina).isGreaterThan(sequenciaExercicio);
        assertThat(sequenciaSessao).isGreaterThan(sequenciaRotina);
        assertThat(sequenciaSerie).isGreaterThan(sequenciaSessao);
    }

    @Test
    void mesmoLoteDuasVezesNaoDuplica() {
        SyncRequest lote = loteCompleto();

        SyncResponse primeira = servico.aplicar(lote);
        long contagemDepoisDaPrimeira = repositorio.contarSetLogs(USUARIO);

        SyncResponse segunda = servico.aplicar(lote);
        long contagemDepoisDaSegunda = repositorio.contarSetLogs(USUARIO);

        assertThat(contagemDepoisDaPrimeira).isEqualTo(2L);
        assertThat(contagemDepoisDaSegunda).isEqualTo(2L);
        assertThat(segunda.cursor()).isGreaterThan(primeira.cursor());
    }

    @Test
    void reenvioAposRespostaPerdidaNaoDuplica() {
        SyncRequest lote = loteCompleto();

        servico.aplicar(lote);
        // A resposta foi descartada: o celular nao soube que o servidor gravou.
        servico.aplicar(lote);

        assertThat(contar("exercise")).isEqualTo(1L);
        assertThat(contar("routine")).isEqualTo(1L);
        assertThat(contar("routine_exercise")).isEqualTo(1L);
        assertThat(contar("session")).isEqualTo(1L);
        assertThat(contar("set_log")).isEqualTo(2L);
    }

    @Test
    void setLogAceitaPesoEMaisNulos() {
        repositorio.upsertExercise(exercicio("Barra fixa"), USUARIO);
        repositorio.upsertRoutine(rotina(), USUARIO);
        repositorio.upsertSession(sessao(), USUARIO);

        UUID idPrancha = UUID.randomUUID();
        UUID idBarraFixa = UUID.randomUUID();

        // Prancha: sem peso e sem repeticao, so tempo.
        repositorio.upsertSetLog(serieComId(idPrancha, 1, null, null, 60), USUARIO);
        // Barra fixa: sem peso, com repeticao.
        repositorio.upsertSetLog(serieComId(idBarraFixa, 2, null, 10, null), USUARIO);

        assertThat(colunaNula(idPrancha, "weight_kg")).isTrue();
        assertThat(colunaNula(idPrancha, "reps")).isTrue();
        assertThat(colunaNula(idPrancha, "duration_seconds")).isFalse();
        assertThat(colunaNula(idBarraFixa, "weight_kg")).isTrue();
        assertThat(colunaNula(idBarraFixa, "reps")).isFalse();
    }

    @Test
    void tombstonePropaga() {
        repositorio.upsertExercise(exercicio("Supino reto"), USUARIO);
        repositorio.upsertRoutine(rotina(), USUARIO);
        repositorio.upsertSession(sessao(), USUARIO);

        UUID idSerie = UUID.randomUUID();
        repositorio.upsertSetLog(serieComId(idSerie, 1, new BigDecimal("70.00"), 10, null), USUARIO);

        SetLogDto apagada = new SetLogDto(idSerie, idSessao, idExercicio, 1,
                new BigDecimal("70.00"), 10, null, agora, agora, agora);
        repositorio.upsertSetLog(apagada, USUARIO);

        assertThat(contar("set_log")).isEqualTo(1L);
        assertThat(colunaNula(idSerie, "deleted_at")).isFalse();
    }

    @Test
    void consultaFiltraPorUserId() {
        servico.aplicar(loteCompleto());

        // Linha de outro usuario inserida direto no banco. Sem ela o teste
        // passaria mesmo com o filtro quebrado, porque so existiria um usuario.
        jdbc.sql("""
                insert into set_log (id, user_id, session_id, exercise_id, set_number,
                                     weight_kg, reps, duration_seconds, done_at,
                                     updated_at, deleted_at, server_seq, synced_at)
                values (:id, :userId, :sessionId, :exerciseId, 9, 50, 10, null, now(),
                        now(), null, nextval('sync_seq'), now())
                """)
                .param("id", UUID.randomUUID())
                .param("userId", OUTRO_USUARIO)
                .param("sessionId", idSessao)
                .param("exerciseId", idExercicio)
                .update();

        assertThat(contar("set_log")).isEqualTo(3L);
        assertThat(repositorio.contarSetLogs(USUARIO)).isEqualTo(2L);
        assertThat(repositorio.contarSetLogs(OUTRO_USUARIO)).isEqualTo(1L);
    }

    @Test
    void upsertDeOutroUsuarioNaoSobrescreve() {
        repositorio.upsertExercise(exercicio("Supino reto"), USUARIO);

        assertThatThrownBy(() -> {
            repositorio.upsertExercise(exercicio("Nome invadido"), OUTRO_USUARIO);
        }).isInstanceOf(IllegalArgumentException.class);

        String nome = jdbc.sql("select name from exercise where id = :id")
                .param("id", idExercicio)
                .query(String.class)
                .single();
        assertThat(nome).isEqualTo("Supino reto");
    }

    private SyncRequest loteCompleto() {
        List<ExerciseDto> exercicios = new ArrayList<>();
        exercicios.add(exercicio("Supino reto"));

        List<RoutineDto> rotinas = new ArrayList<>();
        rotinas.add(rotina());

        List<RoutineExerciseDto> rotinaExercicios = new ArrayList<>();
        rotinaExercicios.add(new RoutineExerciseDto(UUID.randomUUID(), idRotina, idExercicio,
                1, 3, 10, agora, null));

        List<SessionDto> sessoes = new ArrayList<>();
        sessoes.add(sessao());

        List<SetLogDto> series = new ArrayList<>();
        series.add(serie(1, new BigDecimal("70.00"), 10, null));
        series.add(serie(2, new BigDecimal("72.50"), 8, null));

        return new SyncRequest(exercicios, rotinas, rotinaExercicios, sessoes, series);
    }

    private ExerciseDto exercicio(String nome) {
        return new ExerciseDto(idExercicio, nome, "Peito", "barbell", new BigDecimal("20.00"), null, agora, null);
    }

    private RoutineDto rotina() {
        return new RoutineDto(idRotina, "Treino A", 1, agora, null);
    }

    private SessionDto sessao() {
        return new SessionDto(idSessao, idRotina, agora, null, agora, null);
    }

    private SetLogDto serie(int numero, BigDecimal peso, Integer reps, Integer segundos) {
        return serieComId(UUID.nameUUIDFromBytes(("serie-" + numero).getBytes()), numero, peso, reps, segundos);
    }

    private SetLogDto serieComId(UUID id, int numero, BigDecimal peso, Integer reps, Integer segundos) {
        return new SetLogDto(id, idSessao, idExercicio, numero, peso, reps, segundos, agora, agora, null);
    }

    private long contar(String tabela) {
        return jdbc.sql("select count(*) from " + tabela).query(Long.class).single();
    }

    private boolean colunaNula(UUID idSerie, String coluna) {
        Long quantidade = jdbc.sql("select count(*) from set_log where id = :id and " + coluna + " is null")
                .param("id", idSerie)
                .query(Long.class)
                .single();
        return quantidade == 1L;
    }
}
