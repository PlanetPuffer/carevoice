package com.carevoice.report;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MvcResult;

/** Report figures shown on the dashboard, patient list and encounter views. */
class ReportCountsTest extends IntegrationTest {

    @Autowired ReportRepository reports;

    private TestDoctor doctor;
    private long patient;
    private long busyEncounter;
    private long quietEncounter;
    private long draftId;

    @BeforeEach
    void setUp() throws Exception {
        doctor = registerDoctor();
        patient = createPatient(doctor, "Maria Santos", "HN-1");
        busyEncounter = createEncounter(doctor, patient, "Persistent cough");
        quietEncounter = createEncounter(doctor, patient, "Follow-up call");
        addTranscript(busyEncounter, "respiratory");
        long soap = builtInTemplateId(doctor, "SOAP");

        long recentlySigned = reportId(generateReport(doctor, busyEncounter, soap));
        long signedLongAgo = reportId(generateReport(doctor, busyEncounter, soap));
        draftId = reportId(generateReport(doctor, busyEncounter, soap));
        sign(recentlySigned, Instant.now().minus(Duration.ofDays(2)));
        sign(signedLongAgo, Instant.now().minus(Duration.ofDays(8)));
    }

    private long reportId(MvcResult res) throws Exception {
        return read(res).get("id").asLong();
    }

    private void sign(long reportId, Instant at) {
        Report report = reports.findById(reportId).orElseThrow();
        report.sign(doctor.id(), at);
        reports.save(report);
    }

    @Test
    void dashboard_countsDraftsAndRecentlySigned() throws Exception {
        mvc.perform(as(doctor, get("/api/dashboard")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draftCount").value(1))
                .andExpect(jsonPath("$.signedThisWeek").value(1))
                .andExpect(jsonPath("$.drafts", hasSize(1)))
                .andExpect(jsonPath("$.drafts[0].id").value(draftId))
                .andExpect(jsonPath("$.drafts[0].patientName").value("Maria Santos"))
                .andExpect(jsonPath("$.recentEncounters[?(@.id==" + busyEncounter + ")].reportCount").value(3))
                .andExpect(jsonPath("$.recentEncounters[?(@.id==" + busyEncounter + ")].signedReportCount").value(2));
    }

    @Test
    void dashboard_ignoresOtherDoctorsReports() throws Exception {
        TestDoctor other = registerDoctor();

        mvc.perform(as(other, get("/api/dashboard")))
                .andExpect(jsonPath("$.draftCount").value(0))
                .andExpect(jsonPath("$.signedThisWeek").value(0))
                .andExpect(jsonPath("$.drafts", hasSize(0)));
    }

    @Test
    void patientList_showsDraftReportCount() throws Exception {
        mvc.perform(as(doctor, get("/api/patients")))
                .andExpect(jsonPath("$[0].encounterCount").value(2))
                .andExpect(jsonPath("$[0].draftReportCount").value(1));
    }

    @Test
    void patientDetail_showsPerEncounterReportCounts() throws Exception {
        mvc.perform(as(doctor, get("/api/patients/" + patient)))
                .andExpect(jsonPath("$.encounters[?(@.id==" + busyEncounter + ")].reportCount").value(3))
                .andExpect(jsonPath("$.encounters[?(@.id==" + busyEncounter + ")].signedReportCount").value(2))
                .andExpect(jsonPath("$.encounters[?(@.id==" + quietEncounter + ")].reportCount").value(0))
                .andExpect(jsonPath("$.encounters[?(@.id==" + quietEncounter + ")].signedReportCount").value(0));
    }

    @Test
    void encounterDetail_listsReportsAndTranscripts() throws Exception {
        mvc.perform(as(doctor, get("/api/encounters/" + busyEncounter)))
                .andExpect(jsonPath("$.reports", hasSize(3)))
                .andExpect(jsonPath("$.reports[0].id").value(draftId))
                .andExpect(jsonPath("$.reports[0].templateName").value("SOAP"))
                .andExpect(jsonPath("$.transcripts", hasSize(1)))
                .andExpect(jsonPath("$.transcripts[0].encounterId").value(busyEncounter))
                .andExpect(jsonPath("$.transcripts[0].utterances[0].speaker").value("DOCTOR"))
                .andExpect(jsonPath("$.recordings", hasSize(0)));
        mvc.perform(as(doctor, get("/api/encounters/" + quietEncounter)))
                .andExpect(jsonPath("$.reports", hasSize(0)))
                .andExpect(jsonPath("$.transcripts", hasSize(0)));
    }
}
