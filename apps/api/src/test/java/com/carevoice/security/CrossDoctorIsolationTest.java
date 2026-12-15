package com.carevoice.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

/**
 * Doctor B must get a 404, never a 403, for anything that belongs to doctor A.
 * Later features add their endpoints as rows in {@link #endpoints()}.
 */
class CrossDoctorIsolationTest extends IntegrationTest {

    private long patientId;
    private long encounterId;
    private long templateId;
    private long builtInTemplateId;
    private long reportId;
    private long recordingId;
    private long transcriptId;
    private TestDoctor doctorA;
    private TestDoctor doctorB;

    @BeforeEach
    void setUp() throws Exception {
        doctorA = registerDoctor();
        doctorB = registerDoctor();
        patientId = createPatient(doctorA, "Maria Santos", "HN-1001");
        encounterId = createEncounter(doctorA, patientId, "Persistent cough");
        SeededRecording recording = addRecording(doctorA, encounterId, "respiratory");
        recordingId = recording.recordingId();
        transcriptId = recording.transcriptId();
        templateId = createTemplate(doctorA, "Private template", "notes");
        builtInTemplateId = builtInTemplateId(doctorB, "SOAP");
        reportId = read(generateReport(doctorA, encounterId, builtInTemplateId)).get("id").asLong();
    }

    static Stream<Arguments> endpoints() {
        return Stream.of(
                Arguments.of(HttpMethod.GET, "/api/patients/{patientId}", null),
                Arguments.of(HttpMethod.PATCH, "/api/patients/{patientId}", Map.of("notes", "overwritten")),
                Arguments.of(HttpMethod.POST, "/api/patients/{patientId}/encounters", Map.of("reason", "Sneaky visit")),
                Arguments.of(HttpMethod.GET, "/api/encounters/{encounterId}", null),
                Arguments.of(HttpMethod.GET, "/api/recordings/{recordingId}", null),
                Arguments.of(HttpMethod.GET, "/api/recordings/{recordingId}/audio", null),
                Arguments.of(HttpMethod.POST, "/api/recordings/{recordingId}/retry", null),
                Arguments.of(HttpMethod.GET, "/api/transcripts/{transcriptId}", null),
                Arguments.of(HttpMethod.POST, "/api/transcripts/{transcriptId}/swap-speakers", null),
                Arguments.of(HttpMethod.GET, "/api/patients/{patientId}/transcripts/search?q=cough", null),
                Arguments.of(HttpMethod.POST, "/api/encounters/{encounterId}/reports",
                        "{\"templateId\": {builtInTemplateId}}"),
                Arguments.of(HttpMethod.GET, "/api/reports/{reportId}", null),
                Arguments.of(HttpMethod.PATCH, "/api/reports/{reportId}/fields/subjective", Map.of("text", "overwritten")),
                Arguments.of(HttpMethod.POST, "/api/reports/{reportId}/fields/subjective/regenerate", null),
                Arguments.of(HttpMethod.POST, "/api/reports/{reportId}/regenerate", null),
                Arguments.of(HttpMethod.POST, "/api/reports/{reportId}/sign", null),
                Arguments.of(HttpMethod.GET, "/api/reports/{reportId}/audit", null),
                Arguments.of(HttpMethod.GET, "/api/reports/{reportId}/export?format=pdf", null),
                Arguments.of(HttpMethod.GET, "/api/reports/{reportId}/export?format=docx", null),
                Arguments.of(HttpMethod.PUT, "/api/templates/{templateId}",
                        Map.of("name", "Stolen", "fields",
                                List.of(Map.of("key", "notes", "label", "Notes", "kind", "TEXT")))),
                Arguments.of(HttpMethod.DELETE, "/api/templates/{templateId}", null));
    }

    @ParameterizedTest(name = "{0} {1}")
    @MethodSource("endpoints")
    void otherDoctorGets404(HttpMethod method, String template, Object requestBody) throws Exception {
        String path = fill(template, patientId, encounterId, templateId, reportId, recordingId, transcriptId);
        var req = request(method, path);
        if (requestBody != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(payload(requestBody));
        }

        mvc.perform(as(doctorB, req))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    /** A 409 here would tell a stranger the transcript exists and its visit is signed. */
    @Test
    void swapSpeakersOnASignedVisit_isStill404ForAnotherDoctor() throws Exception {
        mvc.perform(as(doctorA, post("/api/reports/" + reportId + "/sign"))).andExpect(status().isOk());

        mvc.perform(as(doctorB, post("/api/transcripts/" + transcriptId + "/swap-speakers")))
                .andExpect(status().isNotFound());
    }

    @ParameterizedTest(name = "{0} {1} (missing id)")
    @MethodSource("endpoints")
    void missingIdLooksIdenticalToAnotherDoctorsId(HttpMethod method, String template, Object requestBody)
            throws Exception {
        String path = fill(template, 999_999, 999_999, 999_999, 999_999, 999_999, 999_999);
        var req = request(method, path);
        if (requestBody != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(payload(requestBody));
        }

        mvc.perform(as(doctorB, req)).andExpect(status().isNotFound());
    }

    private String fill(String template, long patient, long encounter, long templateId, long report,
            long recording, long transcript) {
        return template
                .replace("{patientId}", String.valueOf(patient))
                .replace("{encounterId}", String.valueOf(encounter))
                .replace("{templateId}", String.valueOf(templateId))
                .replace("{reportId}", String.valueOf(report))
                .replace("{recordingId}", String.valueOf(recording))
                .replace("{transcriptId}", String.valueOf(transcript));
    }

    // Row bodies may be a map or a JSON string that refers to ids created in setUp.
    private String payload(Object requestBody) throws Exception {
        String text = requestBody instanceof String s ? s : body(requestBody);
        return text.replace("{builtInTemplateId}", String.valueOf(builtInTemplateId));
    }
}
