package com.carevoice.encounter;

import com.carevoice.auth.CurrentDoctor;
import com.carevoice.common.NotFoundException;
import com.carevoice.encounter.EncounterDtos.CreateEncounterRequest;
import com.carevoice.encounter.EncounterDtos.EncounterDetail;
import com.carevoice.encounter.EncounterDtos.EncounterSummary;
import com.carevoice.patient.Patient;
import com.carevoice.patient.PatientService;
import com.carevoice.report.ReportRepository;
import com.carevoice.transcript.TranscriptDto;
import com.carevoice.transcript.TranscriptRepository;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EncounterService {

    private final EncounterRepository encounters;
    private final PatientService patients;
    private final ReportRepository reports;
    private final TranscriptRepository transcripts;
    private final CurrentDoctor current;

    EncounterService(EncounterRepository encounters, PatientService patients, ReportRepository reports,
            TranscriptRepository transcripts, CurrentDoctor current) {
        this.encounters = encounters;
        this.patients = patients;
        this.reports = reports;
        this.transcripts = transcripts;
        this.current = current;
    }

    /** Missing and other doctors' encounters are indistinguishable on purpose. */
    @Transactional(readOnly = true)
    public Encounter requireOwned(long encounterId) {
        return encounters.findByIdAndDoctorId(encounterId, current.id())
                .orElseThrow(() -> new NotFoundException("Encounter not found"));
    }

    @Transactional
    public EncounterSummary create(long patientId, CreateEncounterRequest req) {
        Patient patient = patients.requireOwned(patientId);
        Instant startedAt = req.startedAt() != null ? req.startedAt() : Instant.now();
        Encounter saved = encounters.save(
                new Encounter(patient.getDoctorId(), patient.getId(), req.reason().trim(), startedAt));
        return EncounterSummary.ofNew(saved);
    }

    @Transactional(readOnly = true)
    public EncounterDetail detail(long encounterId) {
        Encounter encounter = requireOwned(encounterId);
        Patient patient = patients.requireOwned(encounter.getPatientId());
        return new EncounterDetail(encounter.getId(), patient.getId(), patient.getName(), encounter.getReason(),
                encounter.getStartedAt(), List.of(),
                transcripts.findReadyByEncounter(encounter.getId()).stream().map(TranscriptDto::of).toList(),
                reports.summariesByEncounter(encounter.getDoctorId(), encounter.getId()));
    }
}
