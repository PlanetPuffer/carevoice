package com.carevoice.transcript;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class TranscriptControllerTest extends IntegrationTest {

    @Test
    void swapSpeakers_flipsAllUtterances() throws Exception {
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-1"), "Persistent cough");
        long transcript = addRecording(doctor, encounter, "respiratory").transcriptId();
        var original = transcriptRepository.findById(transcript).orElseThrow().getUtterances();

        mvc.perform(as(doctor, post("/api/transcripts/" + transcript + "/swap-speakers")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.utterances", hasSize(original.size())));

        var swapped = transcriptRepository.findById(transcript).orElseThrow().getUtterances();
        for (int i = 0; i < original.size(); i++) {
            assertThat(swapped.get(i).speaker()).isNotEqualTo(original.get(i).speaker());
            assertThat(swapped.get(i).text()).isEqualTo(original.get(i).text());
        }

        mvc.perform(as(doctor, post("/api/transcripts/" + transcript + "/swap-speakers")))
                .andExpect(status().isOk());
        assertThat(transcriptRepository.findById(transcript).orElseThrow().getUtterances()).isEqualTo(original);
    }

    @Test
    void swapSpeakers_conflictsOnceAReportOfTheVisitIsSigned() throws Exception {
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-1"), "Persistent cough");
        long transcript = addRecording(doctor, encounter, "respiratory").transcriptId();
        long soap = builtInTemplateId(doctor, "SOAP");
        long signed = read(generateReport(doctor, encounter, soap)).get("id").asLong();
        generateReport(doctor, encounter, builtInTemplateId(doctor, "General note"));
        var original = transcriptRepository.findById(transcript).orElseThrow().getUtterances();

        mvc.perform(as(doctor, post("/api/reports/" + signed + "/sign"))).andExpect(status().isOk());

        mvc.perform(as(doctor, post("/api/transcripts/" + transcript + "/swap-speakers")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail")
                        .value("This visit has a signed report; its transcripts can no longer change."));
        assertThat(transcriptRepository.findById(transcript).orElseThrow().getUtterances()).isEqualTo(original);

        long otherVisit = createEncounter(doctor, createPatient(doctor, "Tom Okafor", "HN-2"), "Headache");
        long otherTranscript = addRecording(doctor, otherVisit, "general-visit").transcriptId();
        generateReport(doctor, otherVisit, soap);
        mvc.perform(as(doctor, post("/api/transcripts/" + otherTranscript + "/swap-speakers")))
                .andExpect(status().isOk());
    }

    @Test
    void search_findsCaseInsensitiveAcrossPatientTranscripts_onlyOwn() throws Exception {
        TestDoctor doctor = registerDoctor();
        TestDoctor other = registerDoctor();
        long patient = createPatient(doctor, "Maria Santos", "HN-1");
        long older = encounterAt(doctor, patient, "Cough", 10);
        long newer = encounterAt(doctor, patient, "Cough again", 1);
        long olderTranscript = addRecording(doctor, older, "respiratory").transcriptId();
        long newerTranscript = addRecording(doctor, newer, "respiratory").transcriptId();
        long otherPatient = createPatient(doctor, "Tom Okafor", "HN-2");
        addRecording(doctor, createEncounter(doctor, otherPatient, "Cough"), "respiratory");
        long strangerPatient = createPatient(other, "Stranger", "HN-3");
        addRecording(other, createEncounter(other, strangerPatient, "Cough"), "respiratory");

        String json = mvc.perform(as(doctor, get("/api/patients/" + patient + "/transcripts/search?q=COUGH")))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode hits = this.json.readTree(json);

        assertThat(hits.size()).isGreaterThanOrEqualTo(2);
        assertThat(hits.get(0).get("transcriptId").asLong()).isEqualTo(newerTranscript);
        assertThat(hits.get(hits.size() - 1).get("transcriptId").asLong()).isEqualTo(olderTranscript);
        for (JsonNode hit : hits) {
            assertThat(hit.get("snippet").asText().toLowerCase()).contains("cough");
            assertThat(hit.get("encounterStartedAt").asText()).isNotBlank();
            assertThat(hit.get("speaker").asText()).isIn("DOCTOR", "PATIENT");
        }
    }

    @Test
    void search_snippetIsLimitedToSixtyCharactersEitherSide() throws Exception {
        TestDoctor doctor = registerDoctor();
        long patient = createPatient(doctor, "Maria Santos", "HN-1");
        long encounter = createEncounter(doctor, patient, "Cough");
        String text = "a".repeat(100) + "NEEDLE" + "b".repeat(100);
        transcriptRepository.save(new Transcript(null, encounter,
                java.util.List.of(new Utterance(0, Speaker.PATIENT, 0, 1, text))));

        mvc.perform(as(doctor, get("/api/patients/" + patient + "/transcripts/search?q=needle")))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].snippet").value("a".repeat(60) + "NEEDLE" + "b".repeat(60)))
                .andExpect(jsonPath("$[0].utteranceIndex").value(0))
                .andExpect(jsonPath("$[0].speaker").value("PATIENT"));
    }

    @Test
    void search_blankQuery_returnsEmpty() throws Exception {
        TestDoctor doctor = registerDoctor();
        long patient = createPatient(doctor, "Maria Santos", "HN-1");
        addRecording(doctor, createEncounter(doctor, patient, "Cough"), "respiratory");

        mvc.perform(as(doctor, get("/api/patients/" + patient + "/transcripts/search?q=%20%20")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(as(doctor, get("/api/patients/" + patient + "/transcripts/search")))
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void encounterDetail_includesRecordingsTranscriptsReports() throws Exception {
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-1"), "Persistent cough");
        SeededRecording seeded = addRecording(doctor, encounter, "respiratory");
        long report = read(generateReport(doctor, encounter, builtInTemplateId(doctor, "SOAP"))).get("id").asLong();

        mvc.perform(as(doctor, get("/api/encounters/" + encounter)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recordings", hasSize(1)))
                .andExpect(jsonPath("$.recordings[0].id").value(seeded.recordingId()))
                .andExpect(jsonPath("$.recordings[0].status").value("READY"))
                .andExpect(jsonPath("$.recordings[0].transcriptId").value(seeded.transcriptId()))
                .andExpect(jsonPath("$.transcripts", hasSize(1)))
                .andExpect(jsonPath("$.transcripts[0].id").value(seeded.transcriptId()))
                .andExpect(jsonPath("$.reports", hasSize(1)))
                .andExpect(jsonPath("$.reports[0].id").value(report));
    }

    @Test
    void encounterSummaries_countRecordings() throws Exception {
        TestDoctor doctor = registerDoctor();
        long patient = createPatient(doctor, "Maria Santos", "HN-1");
        long encounter = createEncounter(doctor, patient, "Persistent cough");
        addRecording(doctor, encounter, "respiratory");
        addRecording(doctor, encounter, "general-visit");

        mvc.perform(as(doctor, get("/api/patients/" + patient)))
                .andExpect(jsonPath("$.encounters[0].recordingCount").value(2));
        mvc.perform(as(doctor, get("/api/dashboard")))
                .andExpect(jsonPath("$.recentEncounters[0].recordingCount").value(2));
    }

    @Test
    void report_hasNewerRecordings_whenATranscriptIsAddedAfterGeneration() throws Exception {
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-1"), "Persistent cough");
        addRecording(doctor, encounter, "respiratory");
        long report = read(generateReport(doctor, encounter, builtInTemplateId(doctor, "SOAP"))).get("id").asLong();
        mvc.perform(as(doctor, get("/api/reports/" + report)))
                .andExpect(jsonPath("$.hasNewerRecordings").value(false));

        addRecording(doctor, encounter, "general-visit");

        mvc.perform(as(doctor, get("/api/reports/" + report)))
                .andExpect(jsonPath("$.hasNewerRecordings").value(true));
    }

    private long encounterAt(TestDoctor doctor, long patient, String reason, int daysAgo) throws Exception {
        Instant startedAt = Instant.now().minus(daysAgo, ChronoUnit.DAYS);
        var res = mvc.perform(as(doctor, post("/api/patients/" + patient + "/encounters")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("reason", reason, "startedAt", startedAt.toString())))))
                .andExpect(status().isCreated()).andReturn();
        return read(res).get("id").asLong();
    }
}
