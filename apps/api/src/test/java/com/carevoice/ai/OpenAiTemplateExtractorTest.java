package com.carevoice.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.carevoice.common.UpstreamException;
import com.carevoice.template.TemplateDtos.ExtractedTemplate;
import com.carevoice.template.TemplateField;
import com.carevoice.template.TemplateField.Kind;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OpenAiTemplateExtractorTest {

    private final ObjectMapper mapper = new ObjectMapper();
    private MockWebServer server;
    private OpenAiTemplateExtractor extractor;

    @BeforeEach
    void start() throws IOException {
        server = new MockWebServer();
        server.start();
        String baseUrl = server.url("/").toString().replaceAll("/$", "");
        extractor = new OpenAiTemplateExtractor(new OpenAiClient(baseUrl, "test-key", "gpt-test"), mapper);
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
    void openai_extract_slugifiesUniqueKeys() throws Exception {
        respondWithContent("""
                {"name": "Intake", "description": "New patient intake", "fields": [
                  {"label": "History of Present Illness", "instructions": "Onset and course.", "kind": "TEXT"},
                  {"label": "Plan", "instructions": "What was agreed.", "kind": "LIST"},
                  {"label": "plan", "instructions": "Again.", "kind": "TEXT"},
                  {"label": "3. Allergies & Reactions", "instructions": "", "kind": "LIST"},
                  {"label": "   ", "instructions": "blank label is dropped", "kind": "TEXT"}]}""");

        ExtractedTemplate template = extractor.extract("History of Present Illness: ...", "intake.pdf");

        assertThat(template.name()).isEqualTo("Intake");
        assertThat(template.fields()).extracting(TemplateField::key)
                .containsExactly("history_of_present_illness", "plan", "plan_2", "field_3_allergies_reactions");
        assertThat(template.fields()).extracting(TemplateField::kind)
                .containsExactly(Kind.TEXT, Kind.LIST, Kind.TEXT, Kind.LIST);
        assertThat(template.fields().get(1).label()).isEqualTo("Plan");
    }

    @Test
    void openai_extract_sendsDocumentAndStrictSchema() throws Exception {
        respondWithContent("{\"name\": \"\", \"description\": \"\", \"fields\": []}");

        ExtractedTemplate template = extractor.extract("Plan:", "plan.txt");

        JsonNode request = mapper.readTree(server.takeRequest().getBody().readUtf8());
        assertThat(request.at("/messages/1/content").asText()).contains("plan.txt", "Plan:");
        assertThat(request.at("/response_format/json_schema/strict").asBoolean()).isTrue();
        assertThat(template.name()).isEqualTo("Imported template");
        assertThat(template.fields()).isEmpty();
    }

    @Test
    void openai_extract_malformedAnswerIs502() throws Exception {
        respondWithContent("sorry, I cannot do that");

        assertThatThrownBy(() -> extractor.extract("Plan:", "plan.txt")).isInstanceOf(UpstreamException.class);
    }
}
