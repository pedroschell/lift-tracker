package dev.schell.lifttracker;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.core.Ordered;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;

import java.util.List;

@SpringBootApplication
@EnableConfigurationProperties({SyncProperties.class, CorsProperties.class})
public class LiftTrackerApplication {

    public static void main(String[] args) {
        SpringApplication.run(LiftTrackerApplication.class, args);
    }

    /**
     * O filtro vale para /api/*, nao para /actuator/health. O health precisa
     * responder sem token para servir de checagem de disponibilidade.
     */
    @Bean
    public FilterRegistrationBean<TokenFilter> registroDoTokenFilter(SyncProperties propriedades) {
        FilterRegistrationBean<TokenFilter> registro = new FilterRegistrationBean<>();
        registro.setFilter(new TokenFilter(propriedades.token()));
        registro.addUrlPatterns("/api/*");
        return registro;
    }

    /**
     * Roda antes do TokenFilter, por dois motivos. O navegador manda o preflight
     * (OPTIONS) sem o token, e o TokenFilter responderia 401. E um 401 sem os
     * cabeçalhos de CORS chega ao JavaScript como falha de rede: o app mostraria
     * "sem rede" quando o problema é o token.
     */
    @Bean
    public FilterRegistrationBean<CorsFilter> registroDoCorsFilter(CorsProperties propriedades) {
        CorsConfiguration permissao = new CorsConfiguration();
        permissao.setAllowedOrigins(propriedades.allowedOrigins());
        permissao.setAllowedMethods(List.of("GET", "POST"));
        permissao.setAllowedHeaders(List.of("Content-Type", "X-Sync-Token"));

        UrlBasedCorsConfigurationSource fonte = new UrlBasedCorsConfigurationSource();
        fonte.registerCorsConfiguration("/api/**", permissao);

        FilterRegistrationBean<CorsFilter> registro = new FilterRegistrationBean<>(new CorsFilter(fonte));
        registro.addUrlPatterns("/api/*");
        registro.setOrder(Ordered.HIGHEST_PRECEDENCE);
        registro.setEnabled(!propriedades.allowedOrigins().isEmpty());
        return registro;
    }
}
