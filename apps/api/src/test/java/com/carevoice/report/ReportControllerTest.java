package com.carevoice.report;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

class ReportControllerTest extends IntegrationTest {

    @Autowired ReportRepository reports;

    private long encounterWithTranscript(TestDoctor doctor, String healthNumber) throws Exception {
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", healthNumber),
                "Persistent cough");
        addTranscript(encounter, "respiratory");
        return encounter;
    }

    @Test
    void generate_snapshotsTemplateAndFillsEveryField() throws Exception {
        TestDoctor a = registerDoctor();
        long encounter = encounterWithTranscript(a, "HN-1");
        long template = createTemplate(a, "Cough clinic", "chief_complaint", "plan", "zebra_quantum");

        MvcResult res = generateReport(a, encounter, template);

        assertThat(res.getResponse().getStatus()).isEqualTo(201);
        JsonNode report = read(res);
        assertThat(report.get("status").asText()).isEqualTo("DRAFT");
        assertThat(report.get("patientName").asText()).isEqualTo("Maria Santos");
        assertThat(report.get("templateName").asText()).isEqualTo("Cough clinic");
        assertThat(report.get("signedAt").isNull()).isTrue();
        assertThat(report.get("signedBy").isNull()).isTrue();
        assertThat(report.get("hasNewerRecordings").asBoolean()).isFalse();
        assertThat(report.get("fields").findValuesAsText("key")).containsExactly("chief_complaint", "plan", "zebra_quantum");
        JsonNode values = report.get("values");
        assertThat(values.fieldNames()).toIterable().containsExactlyInAnyOrder("chief_complaint", "plan", "zebra_quantum");
        assertThat(values.get("chief_complaint").get("text").asText()).isNotBlank();
        assertThat(values.get("chief_complaint").get("evidence")).isNotEmpty();
        assertThat(values.get("chief_complaint").get("edited").asBoolean()).isFalse();
        assertThat(values.get("zebra_quantum").get("notMentioned").asBoolean()).isTrue();
        assertThat(values.get("zebra_quantum").get("evidence")).isEmpty();
    }

    @Test
    void generate_noTranscripts_422() throws Exception {
        TestDoctor a = registerDoctor();
        long encounter = createEncounter(a, createPatient(a, "Maria Santos", "HN-2"), "Check-up");

        mvc.perform(as(a, post("/api/encounters/" + encounter + "/reports").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("templateId", builtInTemplateId(a, "SOAP"))))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value("Record or upload audio first"));
    }

    @Test
    void generate_unknownTemplateOrBadBody() throws Exception {
        TestDoctor a = registerDoctor();
        TestDoctor b = registerDoctor();
        long encounter = encounterWithTranscript(a, "HN-3");
        long foreignTemplate = createTemplate(b, "Not yours", "notes");

        assertThat(generateReport(a, encounter, foreignTemplate).getResponse().getStatus()).isEqualTo(404);
        assertThat(generateReport(a, encounter, 999_999).getResponse().getStatus()).isEqualTo(404);
        mvc.perform(as(a, post("/api/encounters/" + encounter + "/reports").contentType(MediaType.APPLICATION_JSON)
                        .content("{}")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void getReport_returnsTheStoredReport() throws Exception {
        TestDoctor a = registerDoctor();
        long encounter = encounterWithTranscript(a, "HN-4");
        long id = read(generateReport(a, encounter, builtInTemplateId(a, "SOAP"))).get("id").asLong();

        mvc.perform(as(a, get("/api/reports/" + id)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.encounterId").value(encounter))
                .andExpect(jsonPath("$.templateName").value("SOAP"))
                .andExpect(jsonPath("$.fields", hasSize(4)));
    }

    @Test
    void getReport_flagsRecordingsAddedAfterGeneration() throws Exception {
        TestDoctor a = registerDoctor();
        long encounter = encounterWithTranscript(a, "HN-5");
        long id = read(generateReport(a, encounter, builtInTemplateId(a, "SOAP"))).get("id").asLong();

        addTranscript(encounter, "general-visit");

        mvc.perform(as(a, get("/api/reports/" + id)))
                .andExpect(jsonPath("$.hasNewerRecordings").value(true));
    }

    @Test
    void listReports_filterByStatus() throws Exception {
        TestDoctor a = registerDoctor();
        TestDoctor b = registerDoctor();
        long encounter = encounterWithTranscript(a, "HN-6");
        long soap = builtInTemplateId(a, "SOAP");
        long signedId = read(generateReport(a, encounter, soap)).get("id").asLong();
        long draftId = read(generateReport(a, encounter, soap)).get("id").asLong();
        Report signed = reports.findById(signedId).orElseThrow();
        signed.sign(a.id(), Instant.now());
        reports.save(signed);
        long otherEncounter = encounterWithTranscript(b, "HN-7");
        generateReport(b, otherEncounter, builtInTemplateId(b, "SOAP"));

        mvc.perform(as(a, get("/api/reports")))
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].id").value(draftId));
        mvc.perform(as(a, get("/api/reports?status=SIGNED")))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(signedId))
                .andExpect(jsonPath("$[0].status").value("SIGNED"))
                .andExpect(jsonPath("$[0].patientName").value("Maria Santos"))
                .andExpect(jsonPath("$[0].signedAt").isNotEmpty());
        mvc.perform(as(a, get("/api/reports?status=DRAFT")))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(draftId));
        mvc.perform(as(a, get("/api/reports?status=BOGUS"))).andExpect(status().isBadRequest());
    }
}
