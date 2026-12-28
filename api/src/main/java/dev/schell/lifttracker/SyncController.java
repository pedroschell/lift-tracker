package dev.schell.lifttracker;

import com.fasterxml.jackson.databind.JsonMappingException;
import dev.schell.lifttracker.dto.ChangesResponse;
import dev.schell.lifttracker.dto.SyncRequest;
import dev.schell.lifttracker.dto.SyncResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** So traduz HTTP. Regra de negocio e ordem de aplicacao ficam no SyncService. */
@RestController
public class SyncController {

    private static final Logger LOG = LoggerFactory.getLogger(SyncController.class);

    /**
     * O par "(session_id)=(uuid)" que o Postgres põe no erro de chave estrangeira. Só
     * o par, e não a frase, porque o texto em volta muda com o idioma do banco.
     */
    private static final Pattern CHAVE_INEXISTENTE = Pattern.compile("\\((\\w+_id)\\)=\\(([^)]+)\\)");

    private final SyncService servico;

    public SyncController(SyncService servico) {
        this.servico = servico;
    }

    @PostMapping("/api/sync")
    public SyncResponse sincronizar(@RequestBody SyncRequest pedido) {
        return servico.aplicar(pedido);
    }

    /** Restaurar um celular novo é este mesmo caminho, com since=0. */
    @GetMapping("/api/changes")
    public ChangesResponse mudancas(@RequestParam(defaultValue = "0") long since) {
        return servico.mudancasDepoisDe(since);
    }

    /**
     * Lote fora da faixa do schema volta como 400 com o campo nomeado, nao como
     * 500. A diferenca importa para o cliente: 500 parece falha transitoria e
     * convida a reenviar para sempre; 400 diz que aquele lote nunca vai ser
     * aceito como esta.
     */
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> loteInvalido(IllegalArgumentException falha) {
        return recusar(falha.getMessage());
    }

    /** since=abc. O negativo é número válido, então quem recusa é o serviço. */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Map<String, String>> parametroInvalido(MethodArgumentTypeMismatchException falha) {
        return recusar(falha.getName() + " precisa ser um número inteiro maior ou igual a zero");
    }

    /**
     * JSON quebrado, ou inteiro mas com valor de outro tipo ("reps": "muitas"). No
     * segundo caso o Jackson informa o caminho até o valor, e o nome que interessa é
     * o último: o do campo, e não o da lista em que ele está.
     */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> corpoIlegivel(HttpMessageNotReadableException falha) {
        String campo = null;
        if (falha.getCause() instanceof JsonMappingException falhaDeMapeamento) {
            for (JsonMappingException.Reference passo : falhaDeMapeamento.getPath()) {
                if (passo.getFieldName() != null) {
                    campo = passo.getFieldName();
                }
            }
        }

        if (campo == null) {
            return recusar("o corpo não é um lote em JSON válido");
        }

        return recusar(campo + " tem um valor que não dá para ler");
    }

    /**
     * Quem garante a chave estrangeira é o banco; aqui o erro dele só vira o nome do
     * campo. O texto original traz nome de tabela, então fica no log e não na resposta.
     */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, String>> recusadoPeloBanco(DataIntegrityViolationException falha) {
        String erroDoBanco = falha.getMostSpecificCause().getMessage();
        LOG.warn("Lote recusado pelo banco: {}", erroDoBanco);

        Matcher chave = CHAVE_INEXISTENTE.matcher(erroDoBanco);
        if (chave.find()) {
            return recusar(chave.group(1) + " aponta para uma linha que não existe: " + chave.group(2));
        }

        return recusar("o lote tem um valor que o banco não aceita");
    }

    private ResponseEntity<Map<String, String>> recusar(String motivo) {
        Map<String, String> corpo = new HashMap<>();
        corpo.put("erro", motivo);

        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(corpo);
    }
}
