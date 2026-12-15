package com.carevoice.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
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
    private TestDoctor doctorB;

    @BeforeEach
    void setUp() throws Exception {
        TestDoctor doctorA = registerDoctor();
        doctorB = registerDoctor();
        patientId = createPatient(doctorA, "Maria Santos", "HN-1001");
        encounterId = createEncounter(doctorA, patientId, "Persistent cough");
        addTranscript(encounterId, "respiratory");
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
                Arguments.of(HttpMethod.POST, "/api/encounters/{encounterId}/reports",
                        "{\"templateId\": {builtInTemplateId}}"),
                Arguments.of(HttpMethod.GET, "/api/reports/{reportId}", null),
                Arguments.of(HttpMethod.PUT, "/api/templates/{templateId}",
                        Map.of("name", "Stolen", "fields",
                                List.of(Map.of("key", "notes", "label", "Notes", "kind", "TEXT")))),
                Arguments.of(HttpMethod.DELETE, "/api/templates/{templateId}", null));
    }

    @ParameterizedTest(name = "{0} {1}")
    @MethodSource("endpoints")
    void otherDoctorGets404(HttpMethod method, String template, Object requestBody) throws Exception {
        String path = fill(template, String.valueOf(patientId), String.valueOf(encounterId),
                String.valueOf(templateId), String.valueOf(reportId));
        var req = request(method, path);
        if (requestBody != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(payload(requestBody));
        }

        mvc.perform(as(doctorB, req))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @ParameterizedTest(name = "{0} {1} (missing id)")
    @MethodSource("endpoints")
    void missingIdLooksIdenticalToAnotherDoctorsId(HttpMethod method, String template, Object requestBody)
            throws Exception {
        String path = fill(template, "999999", "999999", "999999", "999999");
        var req = request(method, path);
        if (requestBody != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(payload(requestBody));
        }

        mvc.perform(as(doctorB, req)).andExpect(status().isNotFound());
    }

    private String fill(String template, String patient, String encounter, String templateId, String report) {
        return template
                .replace("{patientId}", patient)
                .replace("{encounterId}", encounter)
                .replace("{templateId}", templateId)
                .replace("{reportId}", report);
    }

    // Row bodies may be a map or a JSON string that refers to ids created in setUp.
    private String payload(Object requestBody) throws Exception {
        String text = requestBody instanceof String s ? s : body(requestBody);
        return text.replace("{builtInTemplateId}", String.valueOf(builtInTemplateId));
    }
}
