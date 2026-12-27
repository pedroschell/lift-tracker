package dev.schell.lifttracker;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.util.List;

/**
 * Origens que podem chamar a API de dentro de um navegador. Vazia por padrão, e
 * vazia quer dizer CORS desligado: o aplicativo no celular não é navegador e não
 * precisa disto, só a versão web de desenvolvimento.
 */
@ConfigurationProperties("lifttracker.cors")
public record CorsProperties(@DefaultValue List<String> allowedOrigins) {
}
