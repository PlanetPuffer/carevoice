package com.carevoice.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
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
    private TestDoctor doctorB;

    @BeforeEach
    void setUp() throws Exception {
        TestDoctor doctorA = registerDoctor();
        doctorB = registerDoctor();
        patientId = createPatient(doctorA, "Maria Santos", "HN-1001");
        encounterId = createEncounter(doctorA, patientId, "Persistent cough");
    }

    static Stream<Arguments> endpoints() {
        return Stream.of(
                Arguments.of(HttpMethod.GET, "/api/patients/{patientId}", null),
                Arguments.of(HttpMethod.PATCH, "/api/patients/{patientId}", Map.of("notes", "overwritten")),
                Arguments.of(HttpMethod.POST, "/api/patients/{patientId}/encounters", Map.of("reason", "Sneaky visit")),
                Arguments.of(HttpMethod.GET, "/api/encounters/{encounterId}", null));
    }

    @ParameterizedTest(name = "{0} {1}")
    @MethodSource("endpoints")
    void otherDoctorGets404(HttpMethod method, String template, Object requestBody) throws Exception {
        String path = template
                .replace("{patientId}", String.valueOf(patientId))
                .replace("{encounterId}", String.valueOf(encounterId));
        var req = request(method, path);
        if (requestBody != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(body(requestBody));
        }

        mvc.perform(as(doctorB, req))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @ParameterizedTest(name = "{0} {1} (missing id)")
    @MethodSource("endpoints")
    void missingIdLooksIdenticalToAnotherDoctorsId(HttpMethod method, String template, Object requestBody)
            throws Exception {
        String path = template.replace("{patientId}", "999999").replace("{encounterId}", "999999");
        var req = request(method, path);
        if (requestBody != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(body(requestBody));
        }

        mvc.perform(as(doctorB, req)).andExpect(status().isNotFound());
    }
}
