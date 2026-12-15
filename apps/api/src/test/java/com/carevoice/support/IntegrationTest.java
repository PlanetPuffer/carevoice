package com.carevoice.support;

import com.carevoice.demo.DemoScenarios;
import com.carevoice.recording.AudioStorage;
import com.carevoice.recording.Recording;
import com.carevoice.recording.RecordingRepository;
import com.carevoice.transcript.Transcript;
import com.carevoice.transcript.TranscriptRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayInputStream;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class IntegrationTest {

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected ObjectMapper json;

    @Autowired
    protected TranscriptRepository transcriptRepository;

    @Autowired
    protected DemoScenarios scenarios;

    @Autowired
    protected RecordingRepository recordingRepository;

    @Autowired
    protected AudioStorage audioStorage;

    protected record TestDoctor(long id, String email, String token) {}

    protected TestDoctor registerDoctor() throws Exception {
        String email = "dr-" + UUID.randomUUID() + "@example.test";
        MvcResult res = mvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "name", "Dr. Test",
                                "email", email,
                                "password", "correct-horse-battery",
                                "specialty", "Family Medicine"))))
                .andReturn();
        JsonNode body = json.readTree(res.getResponse().getContentAsString());
        return new TestDoctor(body.at("/doctor/id").asLong(), email, body.get("token").asText());
    }

    protected MockHttpServletRequestBuilder as(TestDoctor doctor, MockHttpServletRequestBuilder request) {
        return request.header("Authorization", "Bearer " + doctor.token());
    }

    protected String body(Object value) throws Exception {
        return json.writeValueAsString(value);
    }

    protected JsonNode read(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsString());
    }

    protected long createPatient(TestDoctor doctor, String name, String healthNumber) throws Exception {
        MvcResult res = mvc.perform(as(doctor, post("/api/patients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Fixtures.patient(name, healthNumber)))))
                .andExpect(status().isCreated())
                .andReturn();
        return read(res).get("id").asLong();
    }

    protected long createEncounter(TestDoctor doctor, long patientId, String reason) throws Exception {
        MvcResult res = mvc.perform(as(doctor, post("/api/patients/" + patientId + "/encounters")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("reason", reason)))))
                .andExpect(status().isCreated())
                .andReturn();
        return read(res).get("id").asLong();
    }

    protected long addTranscript(long encounterId, String scenarioId) {
        return transcriptRepository
                .save(new Transcript(null, encounterId, scenarios.byId(scenarioId).utterances())).getId();
    }

    protected record SeededRecording(long recordingId, long transcriptId) {}

    protected SeededRecording addRecording(TestDoctor doctor, long encounterId, String scenarioId) {
        String stored = audioStorage.store(doctor.id(), "mp3", new ByteArrayInputStream(new byte[] {1, 2, 3, 4}));
        var utterances = scenarios.byId(scenarioId).utterances();
        Recording recording = recordingRepository.save(new Recording(doctor.id(), encounterId, "audio/mpeg",
                "visit.mp3", stored, utterances.get(utterances.size() - 1).end(), Instant.now()));
        long transcript = transcriptRepository
                .save(new Transcript(recording.getId(), encounterId, utterances)).getId();
        return new SeededRecording(recording.getId(), transcript);
    }

    protected MvcResult uploadRecording(TestDoctor doctor, long encounterId, String filename, String contentType,
            byte[] bytes) throws Exception {
        return mvc.perform(as(doctor, multipart("/api/encounters/" + encounterId + "/recordings")
                        .file(new MockMultipartFile("file", filename, contentType, bytes))))
                .andReturn();
    }

    protected JsonNode awaitRecording(TestDoctor doctor, long recordingId, String status) {
        return await().atMost(Duration.ofSeconds(10)).until(() -> {
            MvcResult res = mvc.perform(as(doctor, get("/api/recordings/" + recordingId))).andReturn();
            return read(res);
        }, r -> status.equals(r.path("status").asText()));
    }

    protected long builtInTemplateId(TestDoctor doctor, String name) throws Exception {
        MvcResult res = mvc.perform(as(doctor, get("/api/templates"))).andExpect(status().isOk()).andReturn();
        for (JsonNode t : read(res)) {
            if (t.get("builtIn").asBoolean() && t.get("name").asText().equals(name)) {
                return t.get("id").asLong();
            }
        }
        throw new AssertionError("No built-in template named " + name);
    }

    protected Map<String, Object> templateBody(String name, String... fieldKeys) {
        List<Map<String, Object>> fields = Arrays.stream(fieldKeys)
                .map(key -> Map.<String, Object>of("key", key, "label", key.replace('_', ' '),
                        "instructions", "Fill in " + key, "kind", "TEXT"))
                .toList();
        return Map.of("name", name, "description", "Test template", "fields", fields);
    }

    protected long createTemplate(TestDoctor doctor, String name, String... fieldKeys) throws Exception {
        MvcResult res = mvc.perform(as(doctor, post("/api/templates")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(templateBody(name, fieldKeys)))))
                .andExpect(status().isCreated())
                .andReturn();
        return read(res).get("id").asLong();
    }

    protected MvcResult generateReport(TestDoctor doctor, long encounterId, long templateId) throws Exception {
        return mvc.perform(as(doctor, post("/api/encounters/" + encounterId + "/reports")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("templateId", templateId)))))
                .andReturn();
    }
}
