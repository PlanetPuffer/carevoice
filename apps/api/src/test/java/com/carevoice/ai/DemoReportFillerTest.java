package com.carevoice.ai;

import static org.assertj.core.api.Assertions.assertThat;

import com.carevoice.demo.DemoScenarios;
import com.carevoice.report.EvidenceRef;
import com.carevoice.report.FieldValue;
import com.carevoice.template.TemplateField;
import com.carevoice.template.TemplateField.Kind;
import com.carevoice.transcript.Speaker;
import com.carevoice.transcript.Utterance;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class DemoReportFillerTest {

    private final DemoScenarios scenarios = new DemoScenarios(new ObjectMapper());
    private final DemoReportFiller filler = new DemoReportFiller(scenarios);

    private static TemplateField field(String key, Kind kind) {
        return new TemplateField(key, key, "", kind);
    }

    /** A scenario's lines plus one more, so it no longer matches any scenario and gets the keyword fill. */
    private List<Utterance> nonScenario(String id) {
        List<Utterance> lines = new ArrayList<>(scenarios.byId(id).utterances());
        lines.add(new Utterance(lines.size(), Speaker.DOCTOR, 500, 501, "This sentinel line is in no scenario."));
        return lines;
    }

    @Test
    void respiratoryChiefComplaint_citesAnUtteranceMentioningTheComplaint() {
        List<Utterance> utterances = nonScenario("respiratory");

        TemplateField field = field("chief_complaint", Kind.TEXT);
        Map<String, FieldValue> values = filler.fill(List.of(field), List.of(new TranscriptInput(11, utterances)), true);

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
                List.of(new TranscriptInput(1, scenarios.byId("respiratory").utterances())), true);

        assertThat(values.get("zebra_quantum")).isEqualTo(FieldValue.missing());
    }

    @Test
    void uploadedFieldsMatchOnTheirLabel() {
        TemplateField uploaded = new TemplateField("smoking_status", "Smoking status", "", Kind.TEXT);
        List<Utterance> utterances = scenarios.byId("chest-pain").utterances();

        FieldValue value = filler.fill(List.of(uploaded), List.of(new TranscriptInput(1, utterances)), true)
                .get("smoking_status");

        assertThat(value.notMentioned()).isEqualTo(utterances.stream()
                .noneMatch(u -> u.text().toLowerCase().contains("smoking") || u.text().toLowerCase().contains("status")));
    }

    @Test
    void listFieldsBecomeBullets() {
        FieldValue plan = filler.fill(List.of(field("plan", Kind.LIST)),
                List.of(new TranscriptInput(1, scenarios.byId("respiratory").utterances())), true).get("plan");

        assertThat(plan.notMentioned()).isFalse();
        assertThat(plan.text().lines()).allMatch(line -> line.startsWith("- "));
    }

    @Test
    void output_isDeterministicAndCoversEveryField() {
        List<TemplateField> fields = List.of(field("chief_complaint", Kind.TEXT), field("assessment", Kind.TEXT),
                field("follow_up", Kind.TEXT), field("psychosocial", Kind.TEXT));
        List<TranscriptInput> input = List.of(new TranscriptInput(1, scenarios.byId("general-visit").utterances()));

        Map<String, FieldValue> first = filler.fill(fields, input, true);

        assertThat(first).containsOnlyKeys("chief_complaint", "assessment", "follow_up", "psychosocial");
        assertThat(filler.fill(fields, input, true)).isEqualTo(first);
    }

    @Test
    void evidenceSpansTranscripts() {
        List<Utterance> utterances = scenarios.byId("respiratory").utterances();

        FieldValue value = filler.fill(List.of(field("chief_complaint", Kind.TEXT)),
                List.of(new TranscriptInput(1, List.of()), new TranscriptInput(2, utterances)), true)
                .get("chief_complaint");

        assertThat(value.evidence()).extracting(EvidenceRef::transcriptId).containsOnly(2L);
    }

    @Test
    void scenarioTranscript_getsTheCuratedNote() {
        DemoScenarios.Scenario scenario = scenarios.byId("respiratory");

        FieldValue value = filler.fill(List.of(field("assessment", Kind.TEXT)),
                List.of(new TranscriptInput(7, scenario.utterances())), true).get("assessment");

        DemoScenarios.Note note = scenario.notes().get("assessment");
        assertThat(value.text()).isEqualTo(note.text());
        assertThat(value.evidence()).containsExactlyElementsOf(
                note.evidence().stream().map(i -> new EvidenceRef(7, i)).toList());
    }

    @Test
    void scenarioNotMentioned_isMissing() {
        FieldValue value = filler.fill(List.of(field("neurological", Kind.TEXT)),
                List.of(new TranscriptInput(7, scenarios.byId("respiratory").utterances())), true).get("neurological");

        assertThat(value).isEqualTo(FieldValue.missing());
    }

    @Test
    void retimedTranscript_stillMatches() {
        List<Utterance> retimed = scenarios.byId("respiratory").utterances().stream()
                .map(u -> new Utterance(u.index(), u.speaker(), u.start() + 1, u.end() + 2, u.text())).toList();

        FieldValue value = filler.fill(List.of(field("follow_up", Kind.TEXT)), List.of(new TranscriptInput(7, retimed)), true)
                .get("follow_up");

        assertThat(value.text()).isEqualTo(scenarios.byId("respiratory").notes().get("follow_up").text());
    }

    @Test
    void otherTranscript_keepsTheKeywordFill() {
        List<Utterance> custom = List.of(new Utterance(0, Speaker.DOCTOR, 0, 2, "Tell me about the cough."),
                new Utterance(1, Speaker.PATIENT, 2, 4, "It started last week."));

        FieldValue value = filler.fill(List.of(field("chief_complaint", Kind.TEXT)),
                List.of(new TranscriptInput(3, custom)), true).get("chief_complaint");

        assertThat(value.text()).isEqualTo("Tell me about the cough.");
        assertThat(value.evidence()).containsExactly(new EvidenceRef(3, 0));
    }

    @Test
    void uploadedFieldOnScenarioTranscript_keepsTheKeywordFill() {
        TemplateField uploaded = new TemplateField("household", "Brother", "", Kind.TEXT);
        List<Utterance> utterances = scenarios.byId("respiratory").utterances();

        FieldValue value = filler.fill(List.of(uploaded), List.of(new TranscriptInput(7, utterances)), true)
                .get("household");

        assertThat(value.text()).isEqualTo(utterances.get(11).text().trim());
        assertThat(value.evidence()).containsExactly(new EvidenceRef(7, 11));
    }

    @Test
    void uploadedFieldWithABuiltInKey_getsTheKeywordFillNotTheCuratedNote() {
        TemplateField uploaded = new TemplateField("plan", "Plan", "", Kind.TEXT);
        List<Utterance> utterances = scenarios.byId("respiratory").utterances();

        FieldValue value = filler.fill(List.of(uploaded), List.of(new TranscriptInput(7, utterances)), false)
                .get("plan");

        assertThat(value.text()).isNotEqualTo(scenarios.byId("respiratory").notes().get("plan").text());
        assertThat(value.evidence()).allSatisfy(ref -> assertThat(utterances.get(ref.utteranceIndex()).text()
                .toLowerCase()).containsAnyOf(DemoReportFiller.keywordsFor(uploaded).toArray(String[]::new)));
    }

    @Test
    void twoTranscripts_citeTheMatchingOne() {
        List<Utterance> other = List.of(new Utterance(0, Speaker.DOCTOR, 0, 2, "Nothing relevant here."));

        FieldValue value = filler.fill(List.of(field("plan", Kind.LIST)), List.of(
                new TranscriptInput(1, other), new TranscriptInput(2, scenarios.byId("chest-pain").utterances())), true)
                .get("plan");

        assertThat(value.evidence()).isNotEmpty().extracting(EvidenceRef::transcriptId).containsOnly(2L);
    }
}
