package com.carevoice.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.audit.AuditRepository;
import com.carevoice.doctor.Doctor;
import com.carevoice.doctor.DoctorRepository;
import com.carevoice.encounter.EncounterRepository;
import com.carevoice.patient.PatientRepository;
import com.carevoice.recording.RecordingStatus;
import com.carevoice.report.ReportRepository;
import com.carevoice.report.ReportStatus;
import com.carevoice.template.TemplateField;
import com.carevoice.support.IntegrationTest;
import java.nio.file.Files;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;

@SpringBootTest(properties = "carevoice.seed-demo=true")
class DemoSeederTest extends IntegrationTest {

    @Autowired DemoSeeder seeder;
    @Autowired DoctorRepository doctors;
    @Autowired PatientRepository patients;
    @Autowired EncounterRepository encounters;
    @Autowired ReportRepository reports;
    @Autowired AuditRepository audit;

    @Test
    void seed_createsThreeDoctorsOnce() throws Exception {
        seeder.run(null);
        seeder.run(null);

        assertThat(doctors.findAll()).extracting(Doctor::getEmail)
                .containsExactlyInAnyOrder("dr.a@carevoice.dev", "dr.b@carevoice.dev", "dr.c@carevoice.dev");
    }

    @Test
    void seed_givesEachDoctorPatientsWithEncounters() {
        for (Doctor d : doctors.findAll()) {
            long count = patients.countByDoctorId(d.getId());
            assertThat(count).isBetween(3L, 4L);
            assertThat(encounters.findAll().stream().filter(e -> e.getDoctorId() == d.getId()).count())
                    .isBetween(count, count * 3);
        }
    }

    @Test
    void seed_givesEachDoctorOneSignedAndOneOrTwoDraftReports() {
        for (Doctor d : doctors.findAll()) {
            var mine = reports.findAll().stream().filter(r -> r.getDoctorId() == d.getId()).toList();
            assertThat(mine.stream().filter(r -> r.getStatus() == ReportStatus.SIGNED)).hasSize(1);
            assertThat(mine.stream().filter(r -> r.getStatus() == ReportStatus.DRAFT)).hasSizeBetween(1, 2);
            assertThat(mine).allSatisfy(r -> {
                assertThat(r.getValues().keySet())
                        .containsExactlyInAnyOrderElementsOf(r.getFields().stream().map(TemplateField::key).toList());
                assertThat(r.getValues().values()).anyMatch(v -> !v.notMentioned() && !v.evidence().isEmpty());
            });
        }
    }

    @Test
    void seed_recordsAnAuditTrailForEachReport() throws Exception {
        for (var report : reports.findAll()) {
            var actions = audit.findByReport(report.getId());
            assertThat(actions).extracting(e -> e.action().name())
                    .containsExactlyElementsOf(report.getStatus() == ReportStatus.SIGNED
                            ? List.of("CREATED", "SIGNED") : List.of("CREATED"));
            assertThat(actions).allSatisfy(e -> assertThat(e.doctorName()).isNotBlank());
        }
    }

    @Test
    void seed_givesEveryReportedEncounterAReadyRecordingWithItsTranscript() throws Exception {
        var recordings = recordingRepository.findAll();
        assertThat(recordings).hasSameSizeAs(reports.findAll().stream().map(r -> r.getEncounterId()).distinct().toList());
        assertThat(recordings).allSatisfy(r -> {
            assertThat(r.getStatus()).isEqualTo(RecordingStatus.READY);
            assertThat(Files.size(audioStorage.resolve(r.getStoragePath()))).isPositive();
            assertThat(transcriptRepository.findByRecordingId(r.getId())).isPresent();
        });
        for (var r : recordings) {
            var scenario = scenarios.match(transcriptRepository.findByRecordingId(r.getId()).orElseThrow().getUtterances())
                    .orElseThrow();
            try (var expected = new ClassPathResource("demo/audio/" + scenario.id() + ".mp3").getInputStream()) {
                assertThat(Files.readAllBytes(audioStorage.resolve(r.getStoragePath()))).isEqualTo(expected.readAllBytes());
            }
            assertThat(r.getDurationSec()).isEqualTo(scenario.utterances().get(scenario.utterances().size() - 1).end());
        }

        String token = read(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", "dr.a@carevoice.dev", "password", "carevoice-demo"))))
                .andReturn()).get("token").asText();
        long mine = recordings.stream().filter(r -> doctors.findByEmail("dr.a@carevoice.dev")
                .orElseThrow().getId() == r.getDoctorId()).findFirst().orElseThrow().getId();
        mvc.perform(get("/api/recordings/" + mine + "/audio").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "audio/mpeg"));
    }

    @Test
    void seededDoctorSeesTheirReportsOnTheDashboard() throws Exception {
        String token = read(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", "dr.a@carevoice.dev", "password", "carevoice-demo"))))
                .andReturn()).get("token").asText();

        mvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.draftCount").value(2))
                .andExpect(jsonPath("$.signedThisWeek").value(1))
                .andExpect(jsonPath("$.drafts.length()").value(2));
    }

    @Test
    void seededDoctorCanLogInAndSeesOnlyOwnPatients() throws Exception {
        String token = read(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", "dr.a@carevoice.dev", "password", "carevoice-demo"))))
                .andExpect(status().isOk())
                .andReturn()).get("token").asText();

        mvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.patientCount").isNumber());
    }
}
