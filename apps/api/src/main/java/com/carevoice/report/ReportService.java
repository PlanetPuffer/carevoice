package com.carevoice.report;

import com.carevoice.ai.ReportFiller;
import com.carevoice.ai.TranscriptInput;
import com.carevoice.audit.AuditAction;
import com.carevoice.audit.AuditService;
import com.carevoice.auth.CurrentDoctor;
import com.carevoice.common.ConflictException;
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
import com.carevoice.template.TemplateField;
import com.carevoice.template.TemplateService;
import com.carevoice.transcript.Transcript;
import com.carevoice.transcript.TranscriptRepository;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class ReportService {

    private final ReportRepository reports;
    private final EncounterService encounters;
    private final TemplateService templates;
    private final TranscriptRepository transcripts;
    private final PatientService patients;
    private final DoctorRepository doctors;
    private final ReportFiller filler;
    private final AuditService audit;
    private final TransactionTemplate tx;
    private final CurrentDoctor current;

    ReportService(ReportRepository reports, EncounterService encounters, TemplateService templates,
            TranscriptRepository transcripts, PatientService patients, DoctorRepository doctors,
            ReportFiller filler, AuditService audit, TransactionTemplate tx, CurrentDoctor current) {
        this.reports = reports;
        this.encounters = encounters;
        this.templates = templates;
        this.transcripts = transcripts;
        this.patients = patients;
        this.doctors = doctors;
        this.filler = filler;
        this.audit = audit;
        this.tx = tx;
        this.current = current;
    }

    /** Missing and other doctors' reports are indistinguishable on purpose. */
    @Transactional(readOnly = true)
    public Report requireOwned(long reportId) {
        return reports.findByIdAndDoctorId(reportId, current.id())
                .orElseThrow(() -> new NotFoundException("Report not found"));
    }

    // The provider calls below can take a while, so they run outside any transaction.
    public Report generate(long encounterId, long templateId) {
        Encounter encounter = encounters.requireOwned(encounterId);
        Template template = templates.requireVisible(templateId);
        Map<String, FieldValue> values = filler.fill(template.getFields(), readyTranscripts(encounter.getId()),
                template.isBuiltIn());
        return tx.execute(status -> {
            Report saved = reports.save(new Report(encounter.getDoctorId(), encounter.getPatientId(),
                    encounter.getId(), template.getId(), template.getName(), List.copyOf(template.getFields()), values,
                    Instant.now()));
            audit.record(saved, AuditAction.CREATED, null, null);
            return saved;
        });
    }

    @Transactional
    public ReportResponse editField(long reportId, String key, String text) {
        Report report = lockDraft(reportId);
        FieldValue current = requireValue(report, key);
        String edited = text.strip();
        // Clearing a field makes it "not mentioned" again; otherwise the original citations stay.
        FieldValue value = edited.isEmpty()
                ? new FieldValue("", List.of(), true, true)
                : new FieldValue(edited, current.evidence(), false, true);
        report.replaceValues(with(report.getValues(), key, value));
        audit.record(report, AuditAction.FIELD_EDITED, key, null);
        return toResponse(report);
    }

    public ReportResponse regenerateField(long reportId, String key) {
        Report report = requireOwned(reportId);
        requireDraft(report);
        TemplateField field = requireField(report, key);
        FieldValue fresh = filler.fill(List.of(field), readyTranscripts(report.getEncounterId()), templates.isBuiltIn(report.getTemplateId()))
                .getOrDefault(key, FieldValue.missing());
        return tx.execute(status -> {
            Report locked = lockDraft(reportId);
            locked.replaceValues(with(locked.getValues(), key, fresh));
            audit.record(locked, AuditAction.FIELD_REGENERATED, key, null);
            return toResponse(locked);
        });
    }

    public ReportResponse regenerateAll(long reportId) {
        Report report = requireOwned(reportId);
        requireDraft(report);
        Map<String, FieldValue> fresh = filler.fill(report.getFields(), readyTranscripts(report.getEncounterId()),
                templates.isBuiltIn(report.getTemplateId()));
        return tx.execute(status -> {
            Report locked = lockDraft(reportId);
            locked.regenerated(fresh, Instant.now());
            audit.record(locked, AuditAction.REGENERATED, null, null);
            return toResponse(locked);
        });
    }

    @Transactional
    public ReportResponse sign(long reportId) {
        Report report = lockDraft(reportId);
        report.sign(current.id(), Instant.now());
        audit.record(report, AuditAction.SIGNED, null, null);
        return toResponse(report);
    }

    private List<TranscriptInput> readyTranscripts(long encounterId) {
        List<Transcript> ready = transcripts.findReadyByEncounter(encounterId);
        if (ready.isEmpty()) {
            throw new UnprocessableException("Record or upload audio first");
        }
        return ready.stream().map(t -> new TranscriptInput(t.getId(), t.getUtterances())).toList();
    }

    /** The one place a signed report is protected: every mutation goes through here first. */
    private static void requireDraft(Report report) {
        if (report.isSigned()) {
            throw new ConflictException("This report is signed and can no longer be changed");
        }
    }

    private Report lockDraft(long reportId) {
        Report report = reports.findForUpdate(reportId, current.id())
                .orElseThrow(() -> new NotFoundException("Report not found"));
        requireDraft(report);
        return report;
    }

    private static TemplateField requireField(Report report, String key) {
        return report.getFields().stream().filter(f -> f.key().equals(key)).findFirst()
                .orElseThrow(() -> new NotFoundException("Field not found"));
    }

    private static FieldValue requireValue(Report report, String key) {
        requireField(report, key);
        FieldValue value = report.getValues().get(key);
        return value == null ? FieldValue.missing() : value;
    }

    private static Map<String, FieldValue> with(Map<String, FieldValue> values, String key, FieldValue value) {
        Map<String, FieldValue> copy = new LinkedHashMap<>(values);
        copy.put(key, value);
        return copy;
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
