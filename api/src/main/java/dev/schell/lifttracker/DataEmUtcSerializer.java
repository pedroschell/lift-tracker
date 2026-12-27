package dev.schell.lifttracker;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import org.springframework.boot.jackson.JsonComponent;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;

/**
 * Toda data sai em UTC e com três casas de segundo: 2026-01-01T00:00:00.000Z, igual
 * ao toISOString() do celular.
 *
 * O padrão do Jackson omite a fração quando ela é zero. O instante seria o mesmo, mas
 * no SQLite do celular data é texto e "última vez" ordena por esse texto: misturando
 * os dois formatos, "00:00:00Z" ficaria depois de "00:00:00.500Z".
 */
@JsonComponent
public class DataEmUtcSerializer extends JsonSerializer<OffsetDateTime> {

    private static final DateTimeFormatter FORMATO =
            new DateTimeFormatterBuilder().appendInstant(3).toFormatter();

    @Override
    public void serialize(OffsetDateTime data, JsonGenerator gerador, SerializerProvider provedor)
            throws IOException {
        gerador.writeString(FORMATO.format(data));
    }
}
