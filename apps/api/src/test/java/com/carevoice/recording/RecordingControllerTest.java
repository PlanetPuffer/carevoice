package com.carevoice.recording;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import java.nio.file.Files;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

class RecordingControllerTest extends IntegrationTest {

    private static final byte[] AUDIO = new byte[2048];

    private TestDoctor doctor;
    private long encounter;

    @BeforeEach
    void setUp() throws Exception {
        doctor = registerDoctor();
        encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-1"), "Persistent cough");
    }

    @Test
    void upload_returns202Processing() throws Exception {
        MvcResult res = uploadRecording(doctor, encounter, "visit.webm", "audio/webm;codecs=opus", AUDIO);

        assertThat(res.getResponse().getStatus()).isEqualTo(202);
        JsonNode body = read(res);
        assertThat(body.get("status").asText()).isEqualTo("PROCESSING");
        assertThat(body.get("encounterId").asLong()).isEqualTo(encounter);
        assertThat(body.get("mimeType").asText()).isEqualTo("audio/webm");
        Recording stored = recordingRepository.findById(body.get("id").asLong()).orElseThrow();
        assertThat(stored.getStoragePath()).startsWith(doctor.id() + "/").endsWith(".webm");
        assertThat(Files.readAllBytes(audioStorage.resolve(stored.getStoragePath()))).isEqualTo(AUDIO);
    }

    @Test
    void upload_withoutFilenameExtension_usesTheTypesExtension() throws Exception {
        MvcResult res = uploadRecording(doctor, encounter, "blob", "audio/mpeg", AUDIO);

        assertThat(res.getResponse().getStatus()).isEqualTo(202);
        Recording stored = recordingRepository.findById(read(res).get("id").asLong()).orElseThrow();
        assertThat(stored.getStoragePath()).endsWith(".mp3");
    }

    @Test
    void upload_veryLongFilename_isShortenedKeepingTheExtension() throws Exception {
        MvcResult res = uploadRecording(doctor, encounter, "v".repeat(400) + ".webm", "audio/webm", AUDIO);

        assertThat(res.getResponse().getStatus()).isEqualTo(202);
        Recording stored = recordingRepository.findById(read(res).get("id").asLong()).orElseThrow();
        assertThat(stored.getOriginalFilename()).hasSize(255).endsWith(".webm");
    }

    @Test
    void upload_unsupportedType_415() throws Exception {
        MvcResult byType = uploadRecording(doctor, encounter, "visit.mp3", "application/pdf", AUDIO);
        MvcResult byExtension = uploadRecording(doctor, encounter, "visit.exe", "audio/mpeg", AUDIO);

        assertThat(byType.getResponse().getStatus()).isEqualTo(415);
        assertThat(byExtension.getResponse().getStatus()).isEqualTo(415);
        assertThat(byType.getResponse().getContentType()).contains("problem+json");
    }

    @Test
    void upload_empty_422() throws Exception {
        MvcResult res = uploadRecording(doctor, encounter, "visit.wav", "audio/wav", new byte[0]);

        assertThat(res.getResponse().getStatus()).isEqualTo(422);
        assertThat(read(res).get("detail").asText()).isEqualTo("The audio file is empty");
    }

    @Test
    void upload_over100MB_413() throws Exception {
        // The test profile lowers the limit to 1 MB.
        MvcResult res = uploadRecording(doctor, encounter, "visit.wav", "audio/wav", new byte[1024 * 1024 + 1]);

        assertThat(res.getResponse().getStatus()).isEqualTo(413);
        assertThat(res.getResponse().getContentType()).contains("problem+json");
    }

    @Test
    void upload_toAnotherDoctorsEncounter_404() throws Exception {
        MvcResult res = uploadRecording(registerDoctor(), encounter, "visit.wav", "audio/wav", AUDIO);

        assertThat(res.getResponse().getStatus()).isEqualTo(404);
    }

    @Test
    void audio_otherDoctor_404() throws Exception {
        long recording = addRecording(doctor, encounter, "respiratory").recordingId();

        mvc.perform(as(registerDoctor(), get("/api/recordings/" + recording + "/audio")))
                .andExpect(status().isNotFound());
    }

    @Test
    void audio_streamsWithContentType() throws Exception {
        long recording = addRecording(doctor, encounter, "respiratory").recordingId();

        mvc.perform(as(doctor, get("/api/recordings/" + recording + "/audio")))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "audio/mpeg"))
                .andExpect(content().bytes(new byte[] {1, 2, 3, 4}));
    }

    @Test
    void audio_supportsRangeRequests() throws Exception {
        long recording = addRecording(doctor, encounter, "respiratory").recordingId();

        mvc.perform(as(doctor, get("/api/recordings/" + recording + "/audio").header("Range", "bytes=1-2")))
                .andExpect(status().isPartialContent())
                .andExpect(content().bytes(new byte[] {2, 3}));
    }

    @Test
    void get_returnsTheRecordingWithItsTranscriptId() throws Exception {
        SeededRecording seeded = addRecording(doctor, encounter, "respiratory");

        mvc.perform(as(doctor, get("/api/recordings/" + seeded.recordingId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("READY"))
                .andExpect(jsonPath("$.transcriptId").value(seeded.transcriptId()))
                .andExpect(jsonPath("$.durationSec").isNumber());
    }

    @Test
    void retry_onlyFailedRecordings() throws Exception {
        long ready = addRecording(doctor, encounter, "respiratory").recordingId();

        mvc.perform(as(doctor, post("/api/recordings/" + ready + "/retry")))
                .andExpect(status().isConflict())
                .andExpect(content().string(containsString("failed")));
    }
}
