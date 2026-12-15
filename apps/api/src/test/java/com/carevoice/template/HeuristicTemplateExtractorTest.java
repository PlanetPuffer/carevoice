package com.carevoice.template;

import static org.assertj.core.api.Assertions.assertThat;

import com.carevoice.support.TemplateFixtures;
import com.carevoice.template.TemplateDtos.ExtractedTemplate;
import com.carevoice.template.TemplateField.Kind;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;

class HeuristicTemplateExtractorTest {

    private final HeuristicTemplateExtractor extractor = new HeuristicTemplateExtractor();

    @Test
    void heuristic_detectsHeadingsEndingWithColonOrAllCaps() {
        String text = new String(TemplateFixtures.progressNoteTxt(), StandardCharsets.UTF_8);

        ExtractedTemplate template = extractor.extract(text, "progress-note.txt");

        assertThat(template.fields()).extracting(TemplateField::label)
                .containsExactly("Reason for Visit", "History", "Examination", "Impression", "Plan");
        assertThat(template.fields()).extracting(TemplateField::key)
                .containsExactly("reason_for_visit", "history", "examination", "impression", "plan");
        assertThat(template.name()).isEqualTo("progress note");
    }

    @Test
    void heuristic_ignoresProseAfterAColonAndDropsAnAllCapsTitle() {
        ExtractedTemplate template = extractor.extract("""
                CLINIC VISIT
                Allergies:
                Note: see attached
                PLAN
                """, "visit.docx");

        assertThat(template.fields()).extracting(TemplateField::label).containsExactly("Allergies", "Plan");
        assertThat(template.fields().get(0).kind()).isEqualTo(Kind.LIST);
    }

    @Test
    void heuristic_repeatedLabelsAreKeptOnce() {
        ExtractedTemplate template = extractor.extract("Plan:\nPLAN\nHistory:\n", "x.txt");

        assertThat(template.fields()).extracting(TemplateField::label).isEqualTo(List.of("Plan", "History"));
    }

    @Test
    void heuristic_noLabelsGivesNoFields() {
        assertThat(extractor.extract("Just a paragraph of prose.", "x.txt").fields()).isEmpty();
    }
}
