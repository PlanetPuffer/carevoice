package com.carevoice.demo;

import com.carevoice.ai.DemoReportFiller;
import com.carevoice.ai.TranscriptInput;
import com.carevoice.audit.AuditAction;
import com.carevoice.audit.AuditEvent;
import com.carevoice.audit.AuditRepository;
import com.carevoice.doctor.Doctor;
import com.carevoice.doctor.DoctorRepository;
import com.carevoice.encounter.Encounter;
import com.carevoice.encounter.EncounterRepository;
import com.carevoice.patient.Patient;
import com.carevoice.patient.PatientRepository;
import com.carevoice.patient.Sex;
import com.carevoice.recording.AudioStorage;
import com.carevoice.recording.Recording;
import com.carevoice.recording.RecordingRepository;
import com.carevoice.report.Report;
import com.carevoice.report.ReportRepository;
import com.carevoice.template.Template;
import com.carevoice.template.TemplateRepository;
import com.carevoice.transcript.Transcript;
import com.carevoice.transcript.TranscriptRepository;
import com.carevoice.transcript.Utterance;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@ConditionalOnProperty(name = "carevoice.seed-demo", havingValue = "true")
public class DemoSeeder implements ApplicationRunner {

    static final String DEMO_PASSWORD = "carevoice-demo";

    private static final Logger log = LoggerFactory.getLogger(DemoSeeder.class);

    private record SeedReport(String template, String scenario, boolean signed) {}

    private record SeedEncounter(String reason, int daysAgo, SeedReport report) {

        SeedEncounter(String reason, int daysAgo) {
            this(reason, daysAgo, null);
        }
    }

    private static SeedReport draft(String template, String scenario) {
        return new SeedReport(template, scenario, false);
    }

    private static SeedReport signed(String template, String scenario) {
        return new SeedReport(template, scenario, true);
    }

    private record SeedPatient(String name, String dateOfBirth, Sex sex, String healthNumber, String allergies,
            String notes, List<SeedEncounter> encounters) {}

    private record SeedDoctor(String name, String email, String specialty, List<SeedPatient> patients) {}

    private static final List<SeedDoctor> DOCTORS = List.of(
            new SeedDoctor("Dr. Avery Chen", "dr.a@carevoice.dev", "Family Medicine", List.of(
                    new SeedPatient("Maria Santos", "1984-06-02", Sex.FEMALE, "FM-482913", "Penicillin",
                            "Prefers morning appointments",
                            List.of(new SeedEncounter("Annual check-up and fatigue", 21),
                                    new SeedEncounter("Cough and wheezing for two weeks", 2, draft("SOAP", "respiratory")))),
                    new SeedPatient("Tom Okafor", "1971-11-19", Sex.MALE, "FM-300155", "None known",
                            "Former smoker, quit 2019",
                            List.of(new SeedEncounter("Blood pressure follow-up", 9))),
                    new SeedPatient("Lena Fischer", "1996-02-27", Sex.FEMALE, "FM-771204", "Latex",
                            "",
                            List.of(new SeedEncounter("Tiredness and poor sleep", 5, draft("General note", "general-visit")),
                                    new SeedEncounter("Tiredness, sleep and blood pressure", 1, signed("General note", "general-visit")))),
                    new SeedPatient("Jonas Ruiz", "1959-08-08", Sex.MALE, "FM-120987", "Sulfa drugs",
                            "Type 2 diabetes, metformin",
                            List.of(new SeedEncounter("Diabetes review", 14))))),
            new SeedDoctor("Dr. Bilal Rahman", "dr.b@carevoice.dev", "Internal Medicine", List.of(
                    new SeedPatient("Harriet Lowe", "1948-03-30", Sex.FEMALE, "IM-558201", "Iodine contrast",
                            "Lives alone, daughter is next of kin",
                            List.of(new SeedEncounter("General check-up, feeling run down", 3, draft("General note", "general-visit")),
                                    new SeedEncounter("Medication review", 12))),
                    new SeedPatient("Daniel Park", "1990-12-05", Sex.MALE, "IM-664310", "None known",
                            "",
                            List.of(new SeedEncounter("Cough and breathlessness on stairs", 4, signed("SOAP", "respiratory")))),
                    new SeedPatient("Priya Nair", "1977-07-14", Sex.FEMALE, "IM-209846", "Codeine",
                            "Hypothyroidism",
                            List.of(new SeedEncounter("Thyroid panel results", 8),
                                    new SeedEncounter("Tiredness and poor sleep", 1, draft("Patient after-visit summary", "general-visit")),
                                    new SeedEncounter("Annual physical", 40))))),
            new SeedDoctor("Dr. Camila Ortiz", "dr.c@carevoice.dev", "Emergency Medicine", List.of(
                    new SeedPatient("Robert Hale", "1962-01-23", Sex.MALE, "EM-901377", "None known",
                            "Statin for high cholesterol",
                            List.of(new SeedEncounter("Chest pain radiating to left arm", 0, draft("SOAP", "chest-pain")),
                                    new SeedEncounter("Admission head-to-toe assessment", 1, draft("Head-to-Toe assessment", "head-to-toe-assessment")))),
                    new SeedPatient("Sofia Marin", "2001-09-09", Sex.FEMALE, "EM-415520", "Peanuts",
                            "Carries an epinephrine auto-injector",
                            List.of(new SeedEncounter("Cough and wheezing after a cold", 6, signed("Patient after-visit summary", "respiratory")),
                                    new SeedEncounter("Ankle sprain", 30))),
                    new SeedPatient("Grant Whitaker", "1955-05-17", Sex.MALE, "EM-338092", "Aspirin",
                            "",
                            List.of(new SeedEncounter("Palpitations and dizziness", 2))))));

    private final DoctorRepository doctors;
    private final PatientRepository patients;
    private final EncounterRepository encounters;
    private final TemplateRepository templates;
    private final RecordingRepository recordings;
    private final TranscriptRepository transcripts;
    private final AudioStorage storage;
    private final ReportRepository reports;
    private final AuditRepository audit;
    private final DemoScenarios scenarios;
    private final PasswordEncoder encoder;
    private final DemoReportFiller filler;

    DemoSeeder(DoctorRepository doctors, PatientRepository patients, EncounterRepository encounters,
            TemplateRepository templates, RecordingRepository recordings, TranscriptRepository transcripts,
            ReportRepository reports, AuditRepository audit, AudioStorage storage, DemoScenarios scenarios, PasswordEncoder encoder) {
        this.doctors = doctors;
        this.patients = patients;
        this.encounters = encounters;
        this.templates = templates;
        this.recordings = recordings;
        this.transcripts = transcripts;
        this.storage = storage;
        this.reports = reports;
        this.audit = audit;
        this.scenarios = scenarios;
        this.filler = new DemoReportFiller(scenarios);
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
                    Encounter encounter = encounters.save(
                            new Encounter(doctor.getId(), patient.getId(), se.reason(), startedAt));
                    if (se.report() != null) {
                        seedReport(doctor, encounter, se.report());
                    }
                }
            }
        }
        log.info("Seeded {} demo doctors", DOCTORS.size());
    }

    // Each seeded recording plays demo/audio/<scenario>.mp3, the speech its transcript was timed from.
    private void seedReport(Doctor doctor, Encounter encounter, SeedReport spec) {
        Instant recordedAt = encounter.getStartedAt().plus(30, ChronoUnit.MINUTES);
        String scenarioId = spec.scenario();
        List<Utterance> utterances = scenarios.byId(scenarioId).utterances();
        Recording recording = recordings.save(new Recording(doctor.getId(), encounter.getId(), "audio/mpeg",
                scenarioId + ".mp3", storeDemoAudio(doctor.getId(), scenarioId), utterances.get(utterances.size() - 1).end(),
                recordedAt));
        Transcript transcript = transcripts.save(
                new Transcript(recording.getId(), encounter.getId(), utterances, recordedAt));
        Template template = templates.findByBuiltInTrueAndName(spec.template()).orElseThrow();
        Instant generatedAt = recordedAt.plus(1, ChronoUnit.MINUTES);
        Report report = new Report(doctor.getId(), encounter.getPatientId(), encounter.getId(), template.getId(),
                template.getName(), List.copyOf(template.getFields()),
                filler.fill(template.getFields(), List.of(new TranscriptInput(transcript.getId(),
                        transcript.getUtterances())), true),
                generatedAt);
        if (spec.signed()) {
            report.sign(doctor.getId(), generatedAt.plus(45, ChronoUnit.MINUTES));
        }
        Report saved = reports.save(report);
        audit.save(new AuditEvent(saved.getId(), doctor.getId(), AuditAction.CREATED, null, null, generatedAt));
        if (spec.signed()) {
            audit.save(new AuditEvent(saved.getId(), doctor.getId(), AuditAction.SIGNED, null, null,
                    saved.getSignedAt()));
        }
    }

    private String storeDemoAudio(long doctorId, String scenarioId) {
        try (InputStream in = new ClassPathResource("demo/audio/" + scenarioId + ".mp3").getInputStream()) {
            return storage.store(doctorId, "mp3", in);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read the demo audio for " + scenarioId, e);
        }
    }
}
