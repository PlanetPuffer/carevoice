package com.carevoice.transcription;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.carevoice.transcript.Speaker;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class DeepgramTranscriberTest {

    private static final String RESPONSE = """
            {"metadata": {"duration": 12.5},
             "results": {"utterances": [
               {"start": 0.1, "end": 2.0, "transcript": "What brings you in today?", "speaker": 0},
               {"start": 2.2, "end": 5.0, "transcript": "A cough for two weeks.", "speaker": 1},
               {"start": 5.1, "end": 5.4, "transcript": "  ", "speaker": 0},
               {"start": 5.5, "end": 8.0, "transcript": "Any fever?", "speaker": 0}]}}
            """;

    @TempDir Path dir;

    private MockWebServer server;
    private DeepgramTranscriber transcriber;
    private Path audio;

    @BeforeEach
    void start() throws IOException {
        server = new MockWebServer();
        server.start();
        transcriber = new DeepgramTranscriber(server.url("/").toString().replaceAll("/$", ""), "dg-key");
        audio = Files.write(dir.resolve("visit.mp3"), new byte[] {9, 8, 7});
    }

    @AfterEach
    void stop() throws IOException {
        server.shutdown();
    }

    @Test
    void deepgram_mapsUtterancesSpeaker0ToDoctor() throws Exception {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(RESPONSE));

        TranscriptionResult result = transcriber.transcribe(audio, "audio/mpeg", "Cough");

        assertThat(result.durationSec()).isEqualTo(12.5);
        assertThat(result.utterances()).hasSize(3);
        assertThat(result.utterances()).extracting(u -> u.speaker())
                .containsExactly(Speaker.DOCTOR, Speaker.PATIENT, Speaker.DOCTOR);
        assertThat(result.utterances()).extracting(u -> u.index()).containsExactly(0, 1, 2);
        assertThat(result.utterances().get(1).text()).isEqualTo("A cough for two weeks.");

        RecordedRequest request = server.takeRequest();
        assertThat(request.getMethod()).isEqualTo("POST");
        assertThat(request.getRequestUrl().queryParameter("diarize")).isEqualTo("true");
        assertThat(request.getRequestUrl().queryParameter("utterances")).isEqualTo("true");
        assertThat(request.getRequestUrl().queryParameter("smart_format")).isEqualTo("true");
        assertThat(request.getRequestUrl().queryParameter("model")).isEqualTo("nova-3");
        assertThat(request.getHeader("Authorization")).isEqualTo("Token dg-key");
        assertThat(request.getHeader("Content-Type")).isEqualTo("audio/mpeg");
        assertThat(request.getBody().readByteArray()).isEqualTo(new byte[] {9, 8, 7});
    }

    @Test
    void http500_throwsTranscriptionException() {
        server.enqueue(new MockResponse().setResponseCode(500).setBody("boom"));

        assertThatThrownBy(() -> transcriber.transcribe(audio, "audio/mpeg", "Cough"))
                .isInstanceOf(TranscriptionException.class)
                .hasMessageContaining("failed");
    }

    @Test
    void noSpeech_throwsTranscriptionException() {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json")
                .setBody("{\"metadata\": {\"duration\": 3}, \"results\": {\"utterances\": []}}"));

        assertThatThrownBy(() -> transcriber.transcribe(audio, "audio/mpeg", "Cough"))
                .isInstanceOf(TranscriptionException.class)
                .hasMessage("No speech was found in the recording");
    }
}
