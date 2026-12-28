package dev.schell.lifttracker;

import dev.schell.lifttracker.dto.ChangesResponse;
import dev.schell.lifttracker.dto.ExerciseDto;
import dev.schell.lifttracker.dto.SessionDto;
import dev.schell.lifttracker.dto.SetLogDto;
import dev.schell.lifttracker.dto.SyncRequest;
import dev.schell.lifttracker.dto.SyncResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;

/**
 * As duas garantias que só dá para ver com duas transações abertas ao mesmo tempo.
 * São threads e conexões de verdade, e ninguém dorme: cada passo espera o anterior
 * acontecer, com tempo limite para o teste falhar em vez de travar.
 */
@SpringBootTest
@ActiveProfiles("test")
class SyncConcorrenciaTest {

    private static final long LIMITE_SEGUNDOS = 10;

    @Autowired
    private SyncService servico;

    @Autowired
    private TransactionTemplate transacao;

    @Autowired
    private JdbcClient jdbc;

    // Repositório de verdade, com SQL de verdade. O spy só serve para os dois testes
    // de leitura entrarem no meio dela, entre uma consulta e a seguinte.
    @MockitoSpyBean
    private SyncRepository repositorio;

    private ExecutorService threads;

    @BeforeEach
    void preparar() {
        jdbc.sql("truncate exercise, routine, routine_exercise, session, set_log").update();
        threads = Executors.newFixedThreadPool(2);
    }

    @AfterEach
    void encerrar() {
        threads.shutdownNow();
    }

    /**
     * O primeiro lote pega os números menores e demora a commitar. Se o segundo
     * commitasse antes, o aparelho leria os números maiores, guardaria esse cursor e
     * nunca mais pediria os menores.
     */
    @Test
    void segundoLoteEsperaOPrimeiroENenhumaLinhaSePerde() throws Exception {
        UUID doPrimeiroLote = UUID.randomUUID();
        UUID doSegundoLote = UUID.randomUUID();
        CountDownLatch primeiroJaTemSequencia = new CountDownLatch(1);
        CountDownLatch primeiroPodeCommitar = new CountDownLatch(1);

        // A transação aberta por fora do serviço deixa o lote gravado e sem commit.
        Future<SyncResponse> primeiro = threads.submit(() -> transacao.execute(status -> {
            SyncResponse resposta = servico.aplicar(loteComExercicio(doPrimeiroLote));
            primeiroJaTemSequencia.countDown();
            aguardar(primeiroPodeCommitar);
            return resposta;
        }));
        aguardar(primeiroJaTemSequencia);

        Future<SyncResponse> segundo = threads.submit(() -> servico.aplicar(loteComExercicio(doSegundoLote)));
        aguardarFilaOuFim(segundo);
        boolean segundoPassouNaFrente = segundo.isDone();

        // O aparelho lê agora, com o primeiro lote ainda aberto, e depois continua
        // do cursor que recebeu.
        ChangesResponse leituraNoMeio = servico.mudancasDepoisDe(0);
        primeiroPodeCommitar.countDown();
        long cursorDoPrimeiro = primeiro.get(LIMITE_SEGUNDOS, TimeUnit.SECONDS).cursor();
        long cursorDoSegundo = segundo.get(LIMITE_SEGUNDOS, TimeUnit.SECONDS).cursor();
        ChangesResponse leituraSeguinte = servico.mudancasDepoisDe(leituraNoMeio.cursor());

        List<UUID> recebidos = new ArrayList<>();
        for (ExerciseDto exercicio : leituraNoMeio.exercises()) {
            recebidos.add(exercicio.id());
        }
        for (ExerciseDto exercicio : leituraSeguinte.exercises()) {
            recebidos.add(exercicio.id());
        }

        assertAll(
                () -> assertThat(segundoPassouNaFrente)
                        .as("segundo lote commitou com o primeiro ainda aberto")
                        .isFalse(),
                () -> assertThat(recebidos)
                        .as("linhas que chegaram ao aparelho somando as duas leituras")
                        .containsExactly(doPrimeiroLote, doSegundoLote),
                () -> assertThat(cursorDoSegundo)
                        .as("ordem de commit igual à ordem da sequência")
                        .isGreaterThan(cursorDoPrimeiro));
    }

    @Test
    void usuariosDiferentesNaoEsperamUmPeloOutro() throws Exception {
        CountDownLatch primeiroJaTemATrava = new CountDownLatch(1);
        CountDownLatch primeiroPodeSoltar = new CountDownLatch(1);

        Future<?> primeiro = threads.submit(() -> transacao.executeWithoutResult(status -> {
            repositorio.travarEscrita("um-usuario");
            primeiroJaTemATrava.countDown();
            aguardar(primeiroPodeSoltar);
        }));
        aguardar(primeiroJaTemATrava);

        Future<?> deOutroUsuario = threads.submit(() -> transacao.executeWithoutResult(
                status -> repositorio.travarEscrita("outro-usuario")));
        aguardarFilaOuFim(deOutroUsuario);
        boolean passouSemEsperar = deOutroUsuario.isDone();
        primeiroPodeSoltar.countDown();
        primeiro.get(LIMITE_SEGUNDOS, TimeUnit.SECONDS);
        deOutroUsuario.get(LIMITE_SEGUNDOS, TimeUnit.SECONDS);

        assertThat(passouSemEsperar).isTrue();
    }

    /**
     * Um lote inteiro commita depois da consulta de exercícios e antes da de séries.
     * Se cada consulta enxergasse um momento, a resposta traria a série sem o
     * exercício dela, com um cursor que já passou do exercício.
     */
    @Test
    void leituraNaoMisturaLoteQueCommitouNoMeioDela() throws Exception {
        UUID exercicio = UUID.randomUUID();
        SyncRequest lote = loteComSerie(exercicio);

        doAnswer(chamada -> {
            Future<SyncResponse> gravacao = threads.submit(() -> servico.aplicar(lote));
            gravacao.get(LIMITE_SEGUNDOS, TimeUnit.SECONDS);
            return chamada.callRealMethod();
        }).doCallRealMethod().when(repositorio).mudancasDeSetLog(anyString(), anyLong());

        ChangesResponse leituraNoMeio = servico.mudancasDepoisDe(0);
        ChangesResponse leituraSeguinte = servico.mudancasDepoisDe(leituraNoMeio.cursor());

        assertAll(
                () -> assertThat(leituraNoMeio.setLogs())
                        .as("séries na leitura que começou antes do lote")
                        .isEmpty(),
                () -> assertThat(leituraNoMeio.cursor())
                        .as("cursor da leitura que começou antes do lote")
                        .isZero(),
                () -> assertThat(leituraSeguinte.exercises())
                        .as("exercício que chega na leitura seguinte")
                        .hasSize(1),
                () -> assertThat(leituraSeguinte.setLogs())
                        .as("série que chega na leitura seguinte")
                        .hasSize(1));
    }

    @Test
    void leituraRodaEmTransacaoSomenteLeitura() {
        List<String> modo = new ArrayList<>();
        // De dentro da leitura, na mesma conexão: quem responde é o Postgres.
        doAnswer(chamada -> {
            modo.add(jdbc.sql("show transaction_isolation").query(String.class).single());
            modo.add(jdbc.sql("show transaction_read_only").query(String.class).single());
            return chamada.callRealMethod();
        }).when(repositorio).mudancasDeSetLog(anyString(), anyLong());

        servico.mudancasDepoisDe(0);

        assertThat(modo).containsExactly("repeatable read", "on");
    }

    /**
     * Devolve quando a gravação ficou parada na fila ou quando terminou. Quem responde
     * se ela está na fila é o Postgres. Conferir só "ainda não terminou" não provaria
     * nada: uma thread lenta também passaria.
     */
    private void aguardarFilaOuFim(Future<?> gravacao) {
        long prazo = System.nanoTime() + TimeUnit.SECONDS.toNanos(LIMITE_SEGUNDOS);
        while (!gravacao.isDone() && !haAlguemNaFila()) {
            if (System.nanoTime() > prazo) {
                throw new IllegalStateException("A segunda gravação nem entrou na fila nem terminou.");
            }
        }
    }

    private boolean haAlguemNaFila() {
        Long esperando = jdbc.sql("""
                select count(*) from pg_locks
                where locktype = 'advisory' and not granted
                  and database = (select oid from pg_database where datname = current_database())
                """)
                .query(Long.class)
                .single();

        return esperando > 0;
    }

    private void aguardar(CountDownLatch sinal) {
        try {
            boolean chegou = sinal.await(LIMITE_SEGUNDOS, TimeUnit.SECONDS);
            if (!chegou) {
                throw new IllegalStateException("O outro lado não deu o sinal a tempo.");
            }
        } catch (InterruptedException interrupcao) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(interrupcao);
        }
    }

    private SyncRequest loteComExercicio(UUID id) {
        return new SyncRequest(List.of(exercicio(id)), null, null, null, null);
    }

    private SyncRequest loteComSerie(UUID idExercicio) {
        OffsetDateTime agora = OffsetDateTime.now();
        SessionDto sessao = new SessionDto(UUID.randomUUID(), null, agora, null, agora, null);
        SetLogDto serie = new SetLogDto(UUID.randomUUID(), sessao.id(), idExercicio, 1,
                new BigDecimal("70.00"), 10, null, agora, agora, null);

        return new SyncRequest(List.of(exercicio(idExercicio)), null, null, List.of(sessao), List.of(serie));
    }

    private ExerciseDto exercicio(UUID id) {
        return new ExerciseDto(id, "Supino reto", "Peito", "barbell", new BigDecimal("20.00"),
                null, OffsetDateTime.now(), null);
    }
}
