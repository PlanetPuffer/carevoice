package com.carevoice.patient;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.Fixtures;
import com.carevoice.support.IntegrationTest;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class PatientControllerTest extends IntegrationTest {

    @Test
    void createPatient_thenListIncludesIt() throws Exception {
        TestDoctor doctor = registerDoctor();

        mvc.perform(as(doctor, post("/api/patients").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Fixtures.patient("Maria Santos", "HN-1001")))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.name").value("Maria Santos"))
                .andExpect(jsonPath("$.dateOfBirth").value("1980-04-12"))
                .andExpect(jsonPath("$.sex").value("FEMALE"))
                .andExpect(jsonPath("$.healthNumber").value("HN-1001"))
                .andExpect(jsonPath("$.allergies").value("Penicillin"));

        mvc.perform(as(doctor, get("/api/patients")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].name").value("Maria Santos"))
                .andExpect(jsonPath("$[0].encounterCount").value(0))
                .andExpect(jsonPath("$[0].lastEncounterAt").doesNotExist())
                .andExpect(jsonPath("$[0].draftReportCount").value(0));
    }

    @Test
    void listPatients_queryFiltersByNameOrHealthNumber() throws Exception {
        TestDoctor doctor = registerDoctor();
        createPatient(doctor, "Maria Santos", "HN-1001");
        createPatient(doctor, "Tom Okafor", "AB-7788");
        createPatient(doctor, "Marianne Cole", "ZZ-0002");

        mvc.perform(as(doctor, get("/api/patients").param("query", "maria")))
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].name").value("Maria Santos"))
                .andExpect(jsonPath("$[1].name").value("Marianne Cole"));

        mvc.perform(as(doctor, get("/api/patients").param("query", "ab-77")))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].name").value("Tom Okafor"));

        mvc.perform(as(doctor, get("/api/patients").param("query", "100%")))
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void createPatient_duplicateHealthNumberSameDoctor_409() throws Exception {
        TestDoctor doctor = registerDoctor();
        createPatient(doctor, "Maria Santos", "HN-1001");

        mvc.perform(as(doctor, post("/api/patients").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Fixtures.patient("Someone Else", "HN-1001")))))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void samehealthNumberDifferentDoctors_allowed() throws Exception {
        TestDoctor a = registerDoctor();
        TestDoctor b = registerDoctor();
        createPatient(a, "Maria Santos", "HN-1001");

        createPatient(b, "Maria Santos", "HN-1001");
    }

    @Test
    void createPatient_missingName_400ProblemDetail() throws Exception {
        TestDoctor doctor = registerDoctor();
        Map<String, Object> noName = Fixtures.patient("", "HN-1001");

        mvc.perform(as(doctor, post("/api/patients").contentType(MediaType.APPLICATION_JSON)
                        .content(body(noName))))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.errors.name").exists());
    }

    @Test
    void createPatient_futureBirthDate_400() throws Exception {
        TestDoctor doctor = registerDoctor();
        Map<String, Object> p = Fixtures.patient("Maria Santos", "HN-1001");
        p.put("dateOfBirth", "2999-01-01");

        mvc.perform(as(doctor, post("/api/patients").contentType(MediaType.APPLICATION_JSON).content(body(p))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.dateOfBirth").exists());
    }

    @Test
    void patchPatient_changesOnlyTheGivenFields() throws Exception {
        TestDoctor doctor = registerDoctor();
        long id = createPatient(doctor, "Maria Santos", "HN-1001");

        mvc.perform(as(doctor, patch("/api/patients/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("allergies", "None known")))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.allergies").value("None known"))
                .andExpect(jsonPath("$.name").value("Maria Santos"))
                .andExpect(jsonPath("$.notes").value("Prefers morning appointments"));
    }

    @Test
    void patchPatient_healthNumberOfAnotherPatient_409() throws Exception {
        TestDoctor doctor = registerDoctor();
        createPatient(doctor, "Maria Santos", "HN-1001");
        long other = createPatient(doctor, "Tom Okafor", "AB-7788");

        mvc.perform(as(doctor, patch("/api/patients/" + other).contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("healthNumber", "HN-1001")))))
                .andExpect(status().isConflict());
    }

    @Test
    void patchPatient_blankName_400() throws Exception {
        TestDoctor doctor = registerDoctor();
        long id = createPatient(doctor, "Maria Santos", "HN-1001");

        mvc.perform(as(doctor, patch("/api/patients/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "  ")))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createEncounter_appearsInPatientDetail() throws Exception {
        TestDoctor doctor = registerDoctor();
        long patientId = createPatient(doctor, "Maria Santos", "HN-1001");

        mvc.perform(as(doctor, post("/api/patients/" + patientId + "/encounters")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("reason", "Persistent cough", "startedAt", "2026-03-02T15:30:00Z")))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.reason").value("Persistent cough"))
                .andExpect(jsonPath("$.startedAt").value("2026-03-02T15:30:00Z"))
                .andExpect(jsonPath("$.recordingCount").value(0))
                .andExpect(jsonPath("$.reportCount").value(0))
                .andExpect(jsonPath("$.signedReportCount").value(0));

        mvc.perform(as(doctor, get("/api/patients/" + patientId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Maria Santos"))
                .andExpect(jsonPath("$.encounters", hasSize(1)))
                .andExpect(jsonPath("$.encounters[0].reason").value("Persistent cough"));

        mvc.perform(as(doctor, get("/api/patients")))
                .andExpect(jsonPath("$[0].encounterCount").value(1))
                .andExpect(jsonPath("$[0].lastEncounterAt").value("2026-03-02T15:30:00Z"));
    }

    @Test
    void createEncounter_blankReason_400() throws Exception {
        TestDoctor doctor = registerDoctor();
        long patientId = createPatient(doctor, "Maria Santos", "HN-1001");

        mvc.perform(as(doctor, post("/api/patients/" + patientId + "/encounters")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("reason", "")))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void getEncounter_returnsDetailWithPatientName() throws Exception {
        TestDoctor doctor = registerDoctor();
        long patientId = createPatient(doctor, "Maria Santos", "HN-1001");
        long encounterId = createEncounter(doctor, patientId, "Annual physical");

        mvc.perform(as(doctor, get("/api/encounters/" + encounterId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(encounterId))
                .andExpect(jsonPath("$.patientId").value(patientId))
                .andExpect(jsonPath("$.patientName").value("Maria Santos"))
                .andExpect(jsonPath("$.reason").value("Annual physical"))
                .andExpect(jsonPath("$.recordings", hasSize(0)))
                .andExpect(jsonPath("$.transcripts", hasSize(0)))
                .andExpect(jsonPath("$.reports", hasSize(0)));
    }
}
