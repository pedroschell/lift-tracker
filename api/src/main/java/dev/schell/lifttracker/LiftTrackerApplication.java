package dev.schell.lifttracker;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
@EnableConfigurationProperties(SyncProperties.class)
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
}
