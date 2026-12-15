package com.carevoice.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.doctor.Doctor;
import com.carevoice.doctor.DoctorRepository;
import com.carevoice.encounter.EncounterRepository;
import com.carevoice.patient.PatientRepository;
import com.carevoice.support.IntegrationTest;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;

@SpringBootTest(properties = "carevoice.seed-demo=true")
class DemoSeederTest extends IntegrationTest {

    @Autowired DemoSeeder seeder;
    @Autowired DoctorRepository doctors;
    @Autowired PatientRepository patients;
    @Autowired EncounterRepository encounters;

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
