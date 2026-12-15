package com.carevoice.transcription;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.encounter.EncounterRepository;
import com.carevoice.recording.Recording;
import com.carevoice.recording.RecordingStatus;
import com.carevoice.support.IntegrationTest;
import com.carevoice.transcript.Speaker;
import com.fasterxml.jackson.databind.JsonNode;
import java.io.ByteArrayInputStream;
import java.nio.file.Path;
import java.util.concurrent.RejectedExecutionException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;

class TranscriptionJobTest extends IntegrationTest {

    @Autowired TranscriptionJob job;
    @Autowired Transcriber transcriber;
    @Autowired InterruptedRecordings interrupted;
    @Autowired EncounterRepository encounterRepository;
    @Autowired PlatformTransactionManager txManager;

    @Test
    void job_success_setsReadyAndTranscriptId() throws Exception {
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-1"), "Persistent cough");

        long id = read(uploadRecording(doctor, encounter, "visit.mp3", "audio/mpeg", new byte[2048]))
                .get("id").asLong();

        JsonNode ready = awaitRecording(doctor, id, "READY");
        long transcriptId = ready.get("transcriptId").asLong();
        assertThat(ready.get("durationSec").asDouble()).isPositive();
        mvc.perform(as(doctor, get("/api/transcripts/" + transcriptId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recordingId").value(id))
                .andExpect(jsonPath("$.encounterId").value(encounter))
                .andExpect(jsonPath("$.utterances[0].speaker").value("DOCTOR"));
        mvc.perform(as(doctor, get("/api/encounters/" + encounter)))
                .andExpect(jsonPath("$.recordings[0].transcriptId").value(transcriptId))
                .andExpect(jsonPath("$.transcripts[0].id").value(transcriptId));
    }

    @Test
    void job_skipsRecordingsThatAreNotProcessing() throws Exception {
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-2"), "Persistent cough");
        long recording = addRecording(doctor, encounter, "respiratory").recordingId();
        long before = transcriptRepository.count();

        job.process(recording);

        assertThat(transcriptRepository.count()).isEqualTo(before);
    }

    @Test
    void demo_returnsScenarioMatchingReason() {
        var cough = transcriber.transcribe(Path.of("unused"), "audio/mpeg", "Cough and wheezing for two weeks");
        var chest = transcriber.transcribe(Path.of("unused"), "audio/mpeg", "Chest pain radiating to left arm");

        assertThat(transcriber).isInstanceOf(DemoTranscriber.class);
        assertThat(cough.utterances()).isEqualTo(scenarios.byId("respiratory").utterances());
        assertThat(chest.utterances()).isEqualTo(scenarios.byId("chest-pain").utterances());
        assertThat(cough.durationSec()).isEqualTo(cough.utterances().get(cough.utterances().size() - 1).end());
        assertThat(cough.utterances()).extracting(u -> u.speaker()).contains(Speaker.DOCTOR, Speaker.PATIENT);
    }

    @Test
    void start_whenTheQueueIsFull_marksTheRecordingFailed() throws Exception {
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-4"), "Persistent cough");
        String stored = audioStorage.store(doctor.id(), "mp3", new ByteArrayInputStream(new byte[] {1}));
        Recording waiting = recordingRepository.save(new Recording(doctor.id(), encounter, "audio/mpeg", "a.mp3", stored));
        TranscriptionJob full = new TranscriptionJob(recordingRepository, transcriptRepository, encounterRepository,
                audioStorage, transcriber, txManager, task -> {
                    throw new RejectedExecutionException("full");
                });

        full.start(waiting.getId());

        Recording after = recordingRepository.findById(waiting.getId()).orElseThrow();
        assertThat(after.getStatus()).isEqualTo(RecordingStatus.FAILED);
        assertThat(after.getError()).contains("Too many recordings");
    }

    @Test
    void startup_marksRecordingsLeftProcessingAsFailed() throws Exception {
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-3"), "Persistent cough");
        String stored = audioStorage.store(doctor.id(), "mp3", new ByteArrayInputStream(new byte[] {1}));
        Recording stuck = recordingRepository.save(new Recording(doctor.id(), encounter, "audio/mpeg", "a.mp3", stored));

        interrupted.run(null);

        Recording after = recordingRepository.findById(stuck.getId()).orElseThrow();
        assertThat(after.getStatus()).isEqualTo(RecordingStatus.FAILED);
        assertThat(after.getError()).isEqualTo("Interrupted; retry");
    }
}
