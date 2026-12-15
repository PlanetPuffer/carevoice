package com.carevoice.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.carevoice.common.UpstreamException;
import com.carevoice.report.EvidenceRef;
import com.carevoice.report.FieldValue;
import com.carevoice.template.TemplateField;
import com.carevoice.template.TemplateField.Kind;
import com.carevoice.transcript.Speaker;
import com.carevoice.transcript.Utterance;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OpenAiReportFillerTest {

    private static final long TRANSCRIPT = 7;

    private final ObjectMapper mapper = new ObjectMapper();
    private MockWebServer server;
    private OpenAiReportFiller filler;

    private final List<TemplateField> fields = List.of(
            new TemplateField("chief_complaint", "Chief complaint", "Why the patient came in.", Kind.TEXT),
            new TemplateField("plan", "Plan", "What was agreed.", Kind.LIST));

    private final List<TranscriptInput> transcripts = List.of(new TranscriptInput(TRANSCRIPT, List.of(
            new Utterance(0, Speaker.DOCTOR, 0, 2, "What brings you in?"),
            new Utterance(1, Speaker.PATIENT, 2, 5, "A cough for two weeks."),
            new Utterance(2, Speaker.DOCTOR, 5, 9, "Rest, fluids and an inhaler."))));

    @BeforeEach
    void start() throws IOException {
        server = new MockWebServer();
        server.start();
        String baseUrl = server.url("/").toString().replaceAll("/$", "");
        filler = new OpenAiReportFiller(new OpenAiClient(baseUrl, "test-key", "gpt-test"), mapper);
    }

    @AfterEach
    void stop() throws IOException {
        server.shutdown();
    }

    private void respondWithContent(String content) throws Exception {
        String envelope = mapper.writeValueAsString(Map.of("choices",
                List.of(Map.of("message", Map.of("role", "assistant", "content", content)))));
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(envelope));
    }

    @Test
    void fill_parsesValuesAndEvidence() throws Exception {
        respondWithContent("""
                {"chief_complaint": {"text": "Cough for two weeks.", "evidence": [{"t": 7, "u": 1}], "not_mentioned": false},
                 "plan": {"text": "- Rest", "evidence": [{"t": 7, "u": 2}], "not_mentioned": false}}""");

        Map<String, FieldValue> values = filler.fill(fields, transcripts, true);

        assertThat(values.get("chief_complaint")).isEqualTo(
                new FieldValue("Cough for two weeks.", List.of(new EvidenceRef(TRANSCRIPT, 1)), false, false));
        assertThat(values.keySet()).containsExactly("chief_complaint", "plan");

        RecordedRequest request = server.takeRequest();
        assertThat(request.getPath()).isEqualTo("/v1/chat/completions");
        assertThat(request.getHeader("Authorization")).isEqualTo("Bearer test-key");
        JsonNode body = mapper.readTree(request.getBody().readUtf8());
        assertThat(body.get("model").asText()).isEqualTo("gpt-test");
        assertThat(body.get("temperature").asDouble()).isEqualTo(0.2);
        assertThat(body.at("/response_format/type").asText()).isEqualTo("json_schema");
        assertThat(body.at("/response_format/json_schema/strict").asBoolean()).isTrue();
        JsonNode schema = body.at("/response_format/json_schema/schema");
        assertThat(schema.at("/required")).extracting(JsonNode::asText).containsExactly("chief_complaint", "plan");
        assertThat(schema.at("/properties/plan/required")).extracting(JsonNode::asText)
                .containsExactly("text", "evidence", "not_mentioned");
        String user = body.at("/messages/1/content").asText();
        assertThat(user).contains("[t7:u0] DOCTOR: What brings you in?")
                .contains("[t7:u1] PATIENT: A cough for two weeks.")
                .contains("chief_complaint");
        assertThat(body.at("/messages/0/content").asText()).contains("not_mentioned");
    }

    @Test
    void fill_missingFieldInResponse_markedNotMentioned() throws Exception {
        respondWithContent("""
                {"chief_complaint": {"text": "Cough.", "evidence": [{"t": 7, "u": 1}], "not_mentioned": false}}""");

        Map<String, FieldValue> values = filler.fill(fields, transcripts, true);

        assertThat(values.get("plan")).isEqualTo(FieldValue.missing());
        assertThat(values.get("chief_complaint").notMentioned()).isFalse();
    }

    @Test
    void fill_malformedJson_allFieldsNotMentionedAndLogged() throws Exception {
        respondWithContent("this is { not json");

        Map<String, FieldValue> values = filler.fill(fields, transcripts, true);

        assertThat(values).containsOnlyKeys("chief_complaint", "plan");
        assertThat(values.values()).allMatch(v -> v.notMentioned() && v.text().isEmpty() && v.evidence().isEmpty());
    }

    @Test
    void fill_wrongShapeOfEnvelope_allFieldsNotMentioned() {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody("{\"choices\": []}"));

        assertThat(filler.fill(fields, transcripts, true).values()).allMatch(FieldValue::notMentioned);
    }

    @Test
    void fill_evidenceOutOfRange_dropped() throws Exception {
        respondWithContent("""
                {"chief_complaint": {"text": "Cough.", "evidence": [
                    {"t": 7, "u": 1}, {"t": 7, "u": 99}, {"t": 8, "u": 0}, {"t": 7, "u": -1}], "not_mentioned": false},
                 "plan": {"text": "", "evidence": [{"t": 7, "u": 2}], "not_mentioned": true}}""");

        Map<String, FieldValue> values = filler.fill(fields, transcripts, true);

        assertThat(values.get("chief_complaint").evidence()).containsExactly(new EvidenceRef(TRANSCRIPT, 1));
        assertThat(values.get("plan")).isEqualTo(FieldValue.missing());
    }

    @Test
    void fill_listKind_returnsNewlineJoinedBullets() throws Exception {
        respondWithContent("""
                {"chief_complaint": {"text": "Cough.", "evidence": [], "not_mentioned": false},
                 "plan": {"text": "* Rest\\n\\n- fluids\\n\\u2022 Inhaler", "evidence": [{"t": 7, "u": 2}], "not_mentioned": false}}""");

        Map<String, FieldValue> values = filler.fill(fields, transcripts, true);

        assertThat(values.get("plan").text()).isEqualTo("- Rest\n- fluids\n- Inhaler");
        assertThat(values.get("chief_complaint").text()).isEqualTo("Cough.");
    }

    @Test
    void fill_providerError_isReportedNotHiddenAsNotMentioned() {
        server.enqueue(new MockResponse().setResponseCode(500).setBody("boom"));

        assertThatThrownBy(() -> filler.fill(fields, transcripts, true)).isInstanceOf(UpstreamException.class);
    }
}
