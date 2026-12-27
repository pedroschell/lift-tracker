package dev.schell.lifttracker;

import dev.schell.lifttracker.dto.ChangesResponse;
import dev.schell.lifttracker.dto.ExerciseDto;
import dev.schell.lifttracker.dto.RoutineDto;
import dev.schell.lifttracker.dto.RoutineExerciseDto;
import dev.schell.lifttracker.dto.SessionDto;
import dev.schell.lifttracker.dto.SetLogDto;
import dev.schell.lifttracker.dto.SyncRequest;
import dev.schell.lifttracker.dto.SyncResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * O motor de sincronizacao, e a resposta para "se tem Supabase, por que nao o
 * app fala direto com o PostgREST?". Porque alguem precisa aplicar o lote
 * inteiro numa transacao, na ordem certa, atribuindo a sequencia do servidor.
 * PostgREST nao orquestra isso.
 */
@Service
public class SyncService {

    private final SyncRepository repositorio;
    private final SyncProperties propriedades;

    public SyncService(SyncRepository repositorio, SyncProperties propriedades) {
        this.repositorio = repositorio;
        this.propriedades = propriedades;
    }

    /**
     * Limites do schema, conferidos antes de qualquer insert.
     *
     * Sem isso, uma linha fora da faixa faz o Postgres responder overflow, a
     * transacao do lote cai inteira e o cliente recebe 500. Como a linha ruim
     * nunca sai da fila dele, todo sync seguinte falha — o backup para de
     * funcionar calado. Recusar com 400 e mensagem nomeando o campo e o que
     * torna a falha legivel em vez de permanente.
     */
    private static final BigDecimal PESO_MAXIMO_KG = new BigDecimal("9999.99");
    private static final int REPS_MAXIMO = 999;
    private static final int DURACAO_MAXIMA_SEGUNDOS = 86400;
    private static final BigDecimal PESO_MAXIMO_DA_BARRA_KG = new BigDecimal("999.99");
    private static final List<String> EQUIPAMENTOS = List.of("barbell", "dumbbell", "stack", "bodyweight");

    private void validar(SyncRequest pedido) {
        recusarLinhaNula(pedido.exercises(), "exercises");
        recusarLinhaNula(pedido.routines(), "routines");
        recusarLinhaNula(pedido.routineExercises(), "routine_exercises");
        recusarLinhaNula(pedido.sessions(), "sessions");
        recusarLinhaNula(pedido.setLogs(), "set_logs");

        for (ExerciseDto exercicio : ouVazia(pedido.exercises())) {
            String linha = "exercício " + exercicio.id();
            exigir(exercicio.id(), "id", linha);
            exigir(exercicio.name(), "name", linha);
            exigir(exercicio.updatedAt(), "updated_at", linha);

            if (exercicio.equipment() != null) {
                boolean equipamentoConhecido = EQUIPAMENTOS.contains(exercicio.equipment());
                if (!equipamentoConhecido) {
                    throw new IllegalArgumentException(
                            "equipment precisa ser um de " + EQUIPAMENTOS + " (" + linha + ")");
                }
            }

            if (exercicio.barWeightKg() != null) {
                boolean pesoInvalido = exercicio.barWeightKg().signum() < 0
                        || exercicio.barWeightKg().compareTo(PESO_MAXIMO_DA_BARRA_KG) > 0;
                if (pesoInvalido) {
                    throw new IllegalArgumentException(
                            "bar_weight_kg precisa estar entre 0 e " + PESO_MAXIMO_DA_BARRA_KG
                                    + " (" + linha + ")");
                }
            }
        }

        for (RoutineDto rotina : ouVazia(pedido.routines())) {
            String linha = "rotina " + rotina.id();
            exigir(rotina.id(), "id", linha);
            exigir(rotina.name(), "name", linha);
            exigir(rotina.updatedAt(), "updated_at", linha);

            if (rotina.position() < 1) {
                throw new IllegalArgumentException("position precisa ser maior que zero (" + linha + ")");
            }
        }

        for (RoutineExerciseDto rotinaExercicio : ouVazia(pedido.routineExercises())) {
            String linha = "exercício da rotina " + rotinaExercicio.id();
            exigir(rotinaExercicio.id(), "id", linha);
            exigir(rotinaExercicio.routineId(), "routine_id", linha);
            exigir(rotinaExercicio.exerciseId(), "exercise_id", linha);
            exigir(rotinaExercicio.updatedAt(), "updated_at", linha);
        }

        for (SessionDto sessao : ouVazia(pedido.sessions())) {
            String linha = "sessão " + sessao.id();
            exigir(sessao.id(), "id", linha);
            exigir(sessao.startedAt(), "started_at", linha);
            exigir(sessao.updatedAt(), "updated_at", linha);
        }

        for (SetLogDto serie : ouVazia(pedido.setLogs())) {
            String linha = "série " + serie.id();
            exigir(serie.id(), "id", linha);
            exigir(serie.sessionId(), "session_id", linha);
            exigir(serie.exerciseId(), "exercise_id", linha);
            exigir(serie.doneAt(), "done_at", linha);
            exigir(serie.updatedAt(), "updated_at", linha);

            if (serie.weightKg() != null) {
                boolean pesoInvalido = serie.weightKg().signum() < 0
                        || serie.weightKg().compareTo(PESO_MAXIMO_KG) > 0;
                if (pesoInvalido) {
                    throw new IllegalArgumentException(
                            "weight_kg precisa estar entre 0 e " + PESO_MAXIMO_KG
                                    + " (serie " + serie.id() + ")");
                }
            }

            if (serie.reps() != null) {
                boolean repsInvalido = serie.reps() < 0 || serie.reps() > REPS_MAXIMO;
                if (repsInvalido) {
                    throw new IllegalArgumentException(
                            "reps precisa estar entre 0 e " + REPS_MAXIMO
                                    + " (serie " + serie.id() + ")");
                }
            }

            if (serie.durationSeconds() != null) {
                boolean duracaoInvalida = serie.durationSeconds() < 0
                        || serie.durationSeconds() > DURACAO_MAXIMA_SEGUNDOS;
                if (duracaoInvalida) {
                    throw new IllegalArgumentException(
                            "duration_seconds precisa estar entre 0 e " + DURACAO_MAXIMA_SEGUNDOS
                                    + " (serie " + serie.id() + ")");
                }
            }

            if (serie.setNumber() < 1) {
                throw new IllegalArgumentException(
                        "set_number precisa ser maior que zero (serie " + serie.id() + ")");
            }
        }
    }

    private void recusarLinhaNula(List<?> lista, String nomeDaLista) {
        for (Object linha : ouVazia(lista)) {
            if (linha == null) {
                throw new IllegalArgumentException(nomeDaLista + " tem uma linha nula");
            }
        }
    }

    private void exigir(Object valor, String campo, String linha) {
        if (valor == null) {
            throw new IllegalArgumentException(campo + " é obrigatório (" + linha + ")");
        }
    }

    /**
     * Ordem de aplicacao fixa: pai antes de filho. Sem isso, um lote que traz a
     * serie junto com a sessao e o exercicio dela estoura a chave estrangeira e
     * derruba o lote inteiro — e o celular, que acabou de criar os tres, nao tem
     * como mandar em outra ordem.
     */
    @Transactional
    public SyncResponse aplicar(SyncRequest pedido) {
        validar(pedido);

        String usuario = propriedades.userId();
        // Antes de qualquer upsert: é no insert que a linha pega o número da sequência.
        repositorio.travarEscrita(usuario);
        long maiorSequencia = 0L;

        for (ExerciseDto exercicio : ouVazia(pedido.exercises())) {
            long sequencia = repositorio.upsertExercise(exercicio, usuario);
            if (sequencia > maiorSequencia) {
                maiorSequencia = sequencia;
            }
        }

        for (RoutineDto rotina : ouVazia(pedido.routines())) {
            long sequencia = repositorio.upsertRoutine(rotina, usuario);
            if (sequencia > maiorSequencia) {
                maiorSequencia = sequencia;
            }
        }

        for (RoutineExerciseDto rotinaExercicio : ouVazia(pedido.routineExercises())) {
            long sequencia = repositorio.upsertRoutineExercise(rotinaExercicio, usuario);
            if (sequencia > maiorSequencia) {
                maiorSequencia = sequencia;
            }
        }

        for (SessionDto sessao : ouVazia(pedido.sessions())) {
            long sequencia = repositorio.upsertSession(sessao, usuario);
            if (sequencia > maiorSequencia) {
                maiorSequencia = sequencia;
            }
        }

        for (SetLogDto serie : ouVazia(pedido.setLogs())) {
            long sequencia = repositorio.upsertSetLog(serie, usuario);
            if (sequencia > maiorSequencia) {
                maiorSequencia = sequencia;
            }
        }

        return new SyncResponse(OffsetDateTime.now(), maiorSequencia, repositorio.serverId());
    }

    /**
     * Tudo que mudou depois do cursor do aparelho, inclusive o que foi excluído.
     *
     * REPEATABLE READ faz as consultas enxergarem o mesmo instante. No nível padrão
     * cada uma enxerga o seu, e um lote que commitasse no meio traria a série sem o
     * exercício dela, com um cursor que já passou do exercício.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ChangesResponse mudancasDepoisDe(long since) {
        if (since < 0) {
            throw new IllegalArgumentException("since precisa ser um número inteiro maior ou igual a zero");
        }

        String usuario = propriedades.userId();
        List<ExerciseDto> exercicios = repositorio.mudancasDeExercise(usuario, since);
        List<RoutineDto> rotinas = repositorio.mudancasDeRoutine(usuario, since);
        List<RoutineExerciseDto> rotinaExercicios = repositorio.mudancasDeRoutineExercise(usuario, since);
        List<SessionDto> sessoes = repositorio.mudancasDeSession(usuario, since);
        List<SetLogDto> series = repositorio.mudancasDeSetLog(usuario, since);
        long cursor = repositorio.cursorDepoisDe(usuario, since);
        UUID serverId = repositorio.serverId();

        return new ChangesResponse(exercicios, rotinas, rotinaExercicios, sessoes, series,
                cursor, OffsetDateTime.now(), serverId);
    }

    /** Lista ausente no corpo e tratada como lista vazia, nao como erro. */
    private <T> List<T> ouVazia(List<T> lista) {
        if (lista == null) {
            return new ArrayList<>();
        }

        return lista;
    }
}
