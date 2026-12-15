package com.carevoice.ai;

import static org.assertj.core.api.Assertions.assertThat;

import com.carevoice.demo.DemoScenarios;
import com.carevoice.report.EvidenceRef;
import com.carevoice.report.FieldValue;
import com.carevoice.template.TemplateField;
import com.carevoice.template.TemplateField.Kind;
import com.carevoice.transcript.Utterance;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class DemoReportFillerTest {

    private final DemoScenarios scenarios = new DemoScenarios(new ObjectMapper());
    private final DemoReportFiller filler = new DemoReportFiller();

    private static TemplateField field(String key, Kind kind) {
        return new TemplateField(key, key, "", kind);
    }

    @Test
    void respiratoryChiefComplaint_citesAnUtteranceMentioningTheComplaint() {
        List<Utterance> utterances = scenarios.byId("respiratory").utterances();

        TemplateField field = field("chief_complaint", Kind.TEXT);
        Map<String, FieldValue> values = filler.fill(List.of(field), List.of(new TranscriptInput(11, utterances)));

        FieldValue value = values.get("chief_complaint");
        assertThat(value.notMentioned()).isFalse();
        assertThat(value.text()).isNotBlank();
        assertThat(value.evidence()).hasSizeBetween(1, 3).allSatisfy(ref -> {
            assertThat(ref.transcriptId()).isEqualTo(11);
            assertThat(utterances.get(ref.utteranceIndex()).text().toLowerCase())
                    .containsAnyOf(DemoReportFiller.keywordsFor(field).toArray(String[]::new));
        });
    }

    @Test
    void fieldWithNoMatchingKeywords_isNotMentioned() {
        TemplateField unknown = new TemplateField("zebra_quantum", "Zebra quantum", "", Kind.TEXT);

        Map<String, FieldValue> values = filler.fill(List.of(unknown),
                List.of(new TranscriptInput(1, scenarios.byId("respiratory").utterances())));

        assertThat(values.get("zebra_quantum")).isEqualTo(FieldValue.missing());
    }

    @Test
    void uploadedFieldsMatchOnTheirLabel() {
        TemplateField uploaded = new TemplateField("smoking_status", "Smoking status", "", Kind.TEXT);
        List<Utterance> utterances = scenarios.byId("chest-pain").utterances();

        FieldValue value = filler.fill(List.of(uploaded), List.of(new TranscriptInput(1, utterances)))
                .get("smoking_status");

        assertThat(value.notMentioned()).isEqualTo(utterances.stream()
                .noneMatch(u -> u.text().toLowerCase().contains("smoking") || u.text().toLowerCase().contains("status")));
    }

    @Test
    void listFieldsBecomeBullets() {
        FieldValue plan = filler.fill(List.of(field("plan", Kind.LIST)),
                List.of(new TranscriptInput(1, scenarios.byId("respiratory").utterances()))).get("plan");

        assertThat(plan.notMentioned()).isFalse();
        assertThat(plan.text().lines()).allMatch(line -> line.startsWith("- "));
    }

    @Test
    void output_isDeterministicAndCoversEveryField() {
        List<TemplateField> fields = List.of(field("chief_complaint", Kind.TEXT), field("assessment", Kind.TEXT),
                field("follow_up", Kind.TEXT), field("psychosocial", Kind.TEXT));
        List<TranscriptInput> input = List.of(new TranscriptInput(1, scenarios.byId("general-visit").utterances()));

        Map<String, FieldValue> first = filler.fill(fields, input);

        assertThat(first).containsOnlyKeys("chief_complaint", "assessment", "follow_up", "psychosocial");
        assertThat(filler.fill(fields, input)).isEqualTo(first);
    }

    @Test
    void evidenceSpansTranscripts() {
        List<Utterance> utterances = scenarios.byId("respiratory").utterances();

        FieldValue value = filler.fill(List.of(field("chief_complaint", Kind.TEXT)),
                List.of(new TranscriptInput(1, List.of()), new TranscriptInput(2, utterances)))
                .get("chief_complaint");

        assertThat(value.evidence()).extracting(EvidenceRef::transcriptId).containsOnly(2L);
    }
}
