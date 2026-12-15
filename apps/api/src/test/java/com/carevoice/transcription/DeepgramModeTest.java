package com.carevoice.transcription;

import static org.assertj.core.api.Assertions.assertThat;

import com.carevoice.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** With a key set, uploads go to the configured Deepgram endpoint. */
class DeepgramModeTest extends IntegrationTest {

    private static final MockWebServer SERVER = new MockWebServer();

    @Autowired Transcriber transcriber;

    @BeforeAll
    static void start() throws IOException {
        SERVER.start();
    }

    @AfterAll
    static void stop() throws IOException {
        SERVER.shutdown();
    }

    @DynamicPropertySource
    static void deepgram(DynamicPropertyRegistry registry) {
        registry.add("carevoice.deepgram.api-key", () -> "dg-test");
        registry.add("carevoice.deepgram.base-url", () -> SERVER.url("/").toString().replaceAll("/$", ""));
    }

    @Test
    void deepgram_http500_recordingFailedWithMessage_thenRetrySucceeds() throws Exception {
        assertThat(transcriber).isInstanceOf(DeepgramTranscriber.class);
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-1"), "Persistent cough");
        SERVER.enqueue(new MockResponse().setResponseCode(500).setBody("boom"));

        long recording = read(uploadRecording(doctor, encounter, "visit.mp3", "audio/mpeg", new byte[2048]))
                .get("id").asLong();

        JsonNode failed = awaitRecording(doctor, recording, "FAILED");
        assertThat(failed.get("error").asText()).isEqualTo("The transcription service failed; try again");
        assertThat(failed.get("transcriptId").isNull()).isTrue();

        SERVER.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(
                "{\"metadata\": {\"duration\": 4.0}, \"results\": {\"utterances\": ["
                        + "{\"start\": 0, \"end\": 2, \"transcript\": \"Hello\", \"speaker\": 0}]}}"));
        mvc.perform(as(doctor, post("/api/recordings/" + recording + "/retry")))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isAccepted());

        JsonNode ready = awaitRecording(doctor, recording, "READY");
        assertThat(ready.get("durationSec").asDouble()).isEqualTo(4.0);
        assertThat(ready.get("error").isNull()).isTrue();
        assertThat(ready.get("transcriptId").isNumber()).isTrue();
    }
}
