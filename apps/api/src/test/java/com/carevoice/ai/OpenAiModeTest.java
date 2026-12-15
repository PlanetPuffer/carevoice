package com.carevoice.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import java.io.IOException;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MvcResult;

/** With an API key set, reports come from the configured OpenAI endpoint. */
class OpenAiModeTest extends IntegrationTest {

    private static final MockWebServer SERVER = new MockWebServer();

    @Autowired ReportFiller filler;

    @BeforeAll
    static void start() throws IOException {
        SERVER.start();
    }

    @AfterAll
    static void stop() throws IOException {
        SERVER.shutdown();
    }

    @DynamicPropertySource
    static void openAi(DynamicPropertyRegistry registry) {
        registry.add("carevoice.openai.api-key", () -> "sk-test");
        registry.add("carevoice.openai.model", () -> "gpt-test");
        registry.add("carevoice.openai.base-url", () -> SERVER.url("/").toString().replaceAll("/$", ""));
    }

    @Test
    void reportComesFromTheConfiguredEndpoint() throws Exception {
        assertThat(filler).isInstanceOf(OpenAiReportFiller.class);
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-1"), "Persistent cough");
        long transcript = addTranscript(encounter, "respiratory");
        String content = "{\\\"subjective\\\": {\\\"text\\\": \\\"Two weeks of cough.\\\", \\\"evidence\\\": "
                + "[{\\\"t\\\": " + transcript + ", \\\"u\\\": 1}], \\\"not_mentioned\\\": false}}";
        SERVER.enqueue(new MockResponse().setHeader("Content-Type", "application/json")
                .setBody("{\"choices\": [{\"message\": {\"content\": \"" + content + "\"}}]}"));
        long template = createTemplate(doctor, "One field", "subjective");

        MvcResult res = generateReport(doctor, encounter, template);

        assertThat(res.getResponse().getStatus()).isEqualTo(201);
        assertThat(read(res).at("/values/subjective/text").asText()).isEqualTo("Two weeks of cough.");
        assertThat(read(res).at("/values/subjective/evidence/0/utteranceIndex").asInt()).isEqualTo(1);
    }

    @Test
    void providerFailure_is502AndNoReportIsStored() throws Exception {
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Tom Okafor", "HN-2"), "Persistent cough");
        addTranscript(encounter, "respiratory");
        SERVER.enqueue(new MockResponse().setResponseCode(503));

        MvcResult res = generateReport(doctor, encounter, builtInTemplateId(doctor, "SOAP"));

        assertThat(res.getResponse().getStatus()).isEqualTo(502);
        mvc.perform(as(doctor, get("/api/reports"))).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
    }
}
