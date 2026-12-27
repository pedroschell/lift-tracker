package dev.schell.lifttracker;

import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Autenticacao da v1: token fixo, um usuario so.
 *
 * Isso NAO e autenticacao de verdade, e esta documentado no README como
 * limitacao conhecida e intencional.
 *
 * A v2 troca este filtro por resource server validando o JWT do Supabase Auth.
 */
public class TokenFilter implements Filter {

    private final String tokenEsperado;

    public TokenFilter(String tokenEsperado) {
        this.tokenEsperado = tokenEsperado;
    }

    @Override
    public void doFilter(ServletRequest pedido, ServletResponse resposta, FilterChain cadeia)
            throws IOException, ServletException {

        HttpServletRequest pedidoHttp = (HttpServletRequest) pedido;
        HttpServletResponse respostaHttp = (HttpServletResponse) resposta;

        String tokenRecebido = pedidoHttp.getHeader("X-Sync-Token");
        if (tokenRecebido == null) {
            respostaHttp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            return;
        }

        // Comparacao de tempo constante. String.equals sai no primeiro byte
        // diferente, e quem mede o tempo da resposta descobre o prefixo correto
        // do token byte por byte.
        byte[] bytesRecebidos = tokenRecebido.getBytes(StandardCharsets.UTF_8);
        byte[] bytesEsperados = tokenEsperado.getBytes(StandardCharsets.UTF_8);
        boolean tokenConfere = MessageDigest.isEqual(bytesRecebidos, bytesEsperados);

        if (!tokenConfere) {
            respostaHttp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            return;
        }

        cadeia.doFilter(pedido, resposta);
    }
}
