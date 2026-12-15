package com.carevoice.encounter;

import com.carevoice.auth.CurrentDoctor;
import com.carevoice.common.NotFoundException;
import com.carevoice.encounter.EncounterDtos.CreateEncounterRequest;
import com.carevoice.encounter.EncounterDtos.EncounterDetail;
import com.carevoice.encounter.EncounterDtos.EncounterSummary;
import com.carevoice.patient.Patient;
import com.carevoice.patient.PatientService;
import com.carevoice.recording.RecordingDto;
import com.carevoice.recording.RecordingRepository;
import com.carevoice.report.ReportRepository;
import com.carevoice.transcript.Transcript;
import com.carevoice.transcript.TranscriptDto;
import com.carevoice.transcript.TranscriptRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EncounterService {

    private final EncounterRepository encounters;
    private final PatientService patients;
    private final ReportRepository reports;
    private final TranscriptRepository transcripts;
    private final RecordingRepository recordings;
    private final CurrentDoctor current;

    EncounterService(EncounterRepository encounters, PatientService patients, ReportRepository reports,
            TranscriptRepository transcripts, RecordingRepository recordings, CurrentDoctor current) {
        this.encounters = encounters;
        this.patients = patients;
        this.reports = reports;
        this.transcripts = transcripts;
        this.recordings = recordings;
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
        List<Transcript> ready = transcripts.findReadyByEncounter(encounter.getId());
        Map<Long, Long> transcriptByRecording = ready.stream().filter(t -> t.getRecordingId() != null)
                .collect(Collectors.toMap(Transcript::getRecordingId, Transcript::getId));
        List<RecordingDto> recordingDtos = recordings.findByEncounterIdOrderByCreatedAtAscIdAsc(encounter.getId())
                .stream().map(r -> RecordingDto.of(r, transcriptByRecording.get(r.getId()))).toList();
        return new EncounterDetail(encounter.getId(), patient.getId(), patient.getName(), encounter.getReason(),
                encounter.getStartedAt(), recordingDtos,
                ready.stream().map(TranscriptDto::of).toList(),
                reports.summariesByEncounter(encounter.getDoctorId(), encounter.getId()));
    }
}
