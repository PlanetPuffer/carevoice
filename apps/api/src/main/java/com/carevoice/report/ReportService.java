package com.carevoice.report;

import com.carevoice.ai.ReportFiller;
import com.carevoice.ai.TranscriptInput;
import com.carevoice.auth.CurrentDoctor;
import com.carevoice.common.NotFoundException;
import com.carevoice.common.UnprocessableException;
import com.carevoice.doctor.DoctorDto;
import com.carevoice.doctor.DoctorRepository;
import com.carevoice.encounter.Encounter;
import com.carevoice.encounter.EncounterService;
import com.carevoice.patient.Patient;
import com.carevoice.patient.PatientService;
import com.carevoice.report.ReportDtos.ReportResponse;
import com.carevoice.report.ReportDtos.ReportSummary;
import com.carevoice.template.Template;
import com.carevoice.template.TemplateService;
import com.carevoice.transcript.Transcript;
import com.carevoice.transcript.TranscriptRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReportService {

    private final ReportRepository reports;
    private final EncounterService encounters;
    private final TemplateService templates;
    private final TranscriptRepository transcripts;
    private final PatientService patients;
    private final DoctorRepository doctors;
    private final ReportFiller filler;
    private final CurrentDoctor current;

    ReportService(ReportRepository reports, EncounterService encounters, TemplateService templates,
            TranscriptRepository transcripts, PatientService patients, DoctorRepository doctors,
            ReportFiller filler, CurrentDoctor current) {
        this.reports = reports;
        this.encounters = encounters;
        this.templates = templates;
        this.transcripts = transcripts;
        this.patients = patients;
        this.doctors = doctors;
        this.filler = filler;
        this.current = current;
    }

    /** Missing and other doctors' reports are indistinguishable on purpose. */
    @Transactional(readOnly = true)
    public Report requireOwned(long reportId) {
        return reports.findByIdAndDoctorId(reportId, current.id())
                .orElseThrow(() -> new NotFoundException("Report not found"));
    }

    // Deliberately not transactional: the provider call can take a while and must not hold a connection.
    public Report generate(long encounterId, long templateId) {
        Encounter encounter = encounters.requireOwned(encounterId);
        Template template = templates.requireVisible(templateId);
        List<Transcript> ready = transcripts.findReadyByEncounter(encounter.getId());
        if (ready.isEmpty()) {
            throw new UnprocessableException("Record or upload audio first");
        }
        List<TranscriptInput> input = ready.stream()
                .map(t -> new TranscriptInput(t.getId(), t.getUtterances())).toList();
        Map<String, FieldValue> values = filler.fill(template.getFields(), input);
        return reports.save(new Report(encounter.getDoctorId(), encounter.getPatientId(), encounter.getId(),
                template.getId(), template.getName(), List.copyOf(template.getFields()), values, Instant.now()));
    }

    @Transactional(readOnly = true)
    public List<ReportSummary> list(ReportStatus status) {
        long doctorId = current.id();
        return status == null
                ? reports.summaries(doctorId)
                : reports.summariesByStatus(doctorId, status, Pageable.unpaged());
    }

    @Transactional(readOnly = true)
    public ReportResponse detail(long reportId) {
        return toResponse(requireOwned(reportId));
    }

    @Transactional(readOnly = true)
    public ReportResponse toResponse(Report report) {
        Patient patient = patients.requireOwned(report.getPatientId());
        DoctorDto signedBy = report.getSignedBy() == null ? null
                : doctors.findById(report.getSignedBy()).map(DoctorDto::of).orElse(null);
        boolean newerRecordings = transcripts.existsByEncounterIdAndCreatedAtAfter(report.getEncounterId(),
                report.getGeneratedAt());
        return new ReportResponse(report.getId(), report.getEncounterId(), patient.getId(), patient.getName(),
                report.getTemplateName(), report.getFields(), report.getValues(), report.getStatus(),
                report.getGeneratedAt(), report.getSignedAt(), signedBy, newerRecordings);
    }
}
