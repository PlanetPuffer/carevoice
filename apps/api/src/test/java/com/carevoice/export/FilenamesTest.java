package com.carevoice.export;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.Test;

class FilenamesTest {

    @Test
    void slug_isAsciiLowercaseAndHyphenated() {
        assertThat(Filenames.slug("  José Muñoz / Jr.  ", "x")).isEqualTo("jose-munoz-jr");
        assertThat(Filenames.slug("a\r\nb\"c;d", "x")).isEqualTo("a-b-c-d");
        assertThat(Filenames.slug("Bjørn", "x")).isEqualTo("bjrn");
    }

    @Test
    void slug_fallsBackWhenNothingSurvives() {
        assertThat(Filenames.slug("李雷", "patient")).isEqualTo("patient");
        assertThat(Filenames.slug("...", "report")).isEqualTo("report");
    }

    @Test
    void slug_isCapped() {
        assertThat(Filenames.slug("a".repeat(200), "x")).hasSize(40);
    }

    @Test
    void of_joinsPatientTemplateAndDate() {
        assertThat(Filenames.of("Maria Santos", "SOAP", Instant.parse("2026-03-02T23:30:00Z"), ExportFormat.DOCX))
                .isEqualTo("carevoice-maria-santos-soap-2026-03-02.docx");
    }
}
