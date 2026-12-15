package com.carevoice.demo;

import com.carevoice.doctor.Doctor;
import com.carevoice.doctor.DoctorRepository;
import com.carevoice.encounter.Encounter;
import com.carevoice.encounter.EncounterRepository;
import com.carevoice.patient.Patient;
import com.carevoice.patient.PatientRepository;
import com.carevoice.patient.Sex;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@ConditionalOnProperty(name = "carevoice.seed-demo", havingValue = "true")
public class DemoSeeder implements ApplicationRunner {

    static final String DEMO_PASSWORD = "carevoice-demo";

    private static final Logger log = LoggerFactory.getLogger(DemoSeeder.class);

    private record SeedEncounter(String reason, int daysAgo) {}

    private record SeedPatient(String name, String dateOfBirth, Sex sex, String healthNumber, String allergies,
            String notes, List<SeedEncounter> encounters) {}

    private record SeedDoctor(String name, String email, String specialty, List<SeedPatient> patients) {}

    private static final List<SeedDoctor> DOCTORS = List.of(
            new SeedDoctor("Dr. Avery Chen", "dr.a@carevoice.dev", "Family Medicine", List.of(
                    new SeedPatient("Maria Santos", "1984-06-02", Sex.FEMALE, "FM-482913", "Penicillin",
                            "Prefers morning appointments",
                            List.of(new SeedEncounter("Annual check-up and fatigue", 21),
                                    new SeedEncounter("Cough and wheezing for two weeks", 2))),
                    new SeedPatient("Tom Okafor", "1971-11-19", Sex.MALE, "FM-300155", "None known",
                            "Former smoker, quit 2019",
                            List.of(new SeedEncounter("Blood pressure follow-up", 9))),
                    new SeedPatient("Lena Fischer", "1996-02-27", Sex.FEMALE, "FM-771204", "Latex",
                            "",
                            List.of(new SeedEncounter("Persistent lower back pain", 5),
                                    new SeedEncounter("Physiotherapy review", 1))),
                    new SeedPatient("Jonas Ruiz", "1959-08-08", Sex.MALE, "FM-120987", "Sulfa drugs",
                            "Type 2 diabetes, metformin",
                            List.of(new SeedEncounter("Diabetes review", 14))))),
            new SeedDoctor("Dr. Bilal Rahman", "dr.b@carevoice.dev", "Internal Medicine", List.of(
                    new SeedPatient("Harriet Lowe", "1948-03-30", Sex.FEMALE, "IM-558201", "Iodine contrast",
                            "Lives alone, daughter is next of kin",
                            List.of(new SeedEncounter("Admission head-to-toe assessment", 3),
                                    new SeedEncounter("Medication review", 12))),
                    new SeedPatient("Daniel Park", "1990-12-05", Sex.MALE, "IM-664310", "None known",
                            "",
                            List.of(new SeedEncounter("Shortness of breath on exertion", 4))),
                    new SeedPatient("Priya Nair", "1977-07-14", Sex.FEMALE, "IM-209846", "Codeine",
                            "Hypothyroidism",
                            List.of(new SeedEncounter("Thyroid panel results", 8),
                                    new SeedEncounter("Joint pain and stiffness", 1),
                                    new SeedEncounter("Annual physical", 40))))),
            new SeedDoctor("Dr. Camila Ortiz", "dr.c@carevoice.dev", "Emergency Medicine", List.of(
                    new SeedPatient("Robert Hale", "1962-01-23", Sex.MALE, "EM-901377", "None known",
                            "Statin for high cholesterol",
                            List.of(new SeedEncounter("Chest pain radiating to left arm", 0))),
                    new SeedPatient("Sofia Marin", "2001-09-09", Sex.FEMALE, "EM-415520", "Peanuts",
                            "Carries an epinephrine auto-injector",
                            List.of(new SeedEncounter("Allergic reaction after dinner", 6),
                                    new SeedEncounter("Ankle sprain", 30))),
                    new SeedPatient("Grant Whitaker", "1955-05-17", Sex.MALE, "EM-338092", "Aspirin",
                            "",
                            List.of(new SeedEncounter("Palpitations and dizziness", 2))))));

    private final DoctorRepository doctors;
    private final PatientRepository patients;
    private final EncounterRepository encounters;
    private final PasswordEncoder encoder;

    DemoSeeder(DoctorRepository doctors, PatientRepository patients, EncounterRepository encounters,
            PasswordEncoder encoder) {
        this.doctors = doctors;
        this.patients = patients;
        this.encounters = encounters;
        this.encoder = encoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (doctors.count() > 0) {
            return;
        }
        String hash = encoder.encode(DEMO_PASSWORD);
        Instant now = Instant.now();
        for (SeedDoctor sd : DOCTORS) {
            Doctor doctor = doctors.save(new Doctor(sd.name(), sd.email(), hash, sd.specialty()));
            for (SeedPatient sp : sd.patients()) {
                Patient patient = patients.save(new Patient(doctor.getId(), sp.name(),
                        LocalDate.parse(sp.dateOfBirth()), sp.sex(), sp.healthNumber(), sp.allergies(), sp.notes()));
                for (SeedEncounter se : sp.encounters()) {
                    Instant startedAt = now.minus(se.daysAgo(), ChronoUnit.DAYS).minus(3, ChronoUnit.HOURS);
                    encounters.save(new Encounter(doctor.getId(), patient.getId(), se.reason(), startedAt));
                }
            }
        }
        log.info("Seeded {} demo doctors (password: {})", DOCTORS.size(), DEMO_PASSWORD);
    }
}
