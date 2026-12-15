package com.carevoice.export;

import static com.carevoice.export.ExportDocument.clean;

import com.carevoice.audit.AuditAction;
import com.carevoice.audit.AuditService;
import com.carevoice.doctor.DoctorRepository;
import com.carevoice.encounter.Encounter;
import com.carevoice.encounter.EncounterService;
import com.carevoice.patient.Patient;
import com.carevoice.patient.PatientService;
import com.carevoice.report.Report;
import com.carevoice.report.ReportService;
import com.carevoice.template.TemplateField;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ExportService {

    public record ExportedFile(String filename, String contentType, byte[] bytes) {}

    private final ReportService reports;
    private final PatientService patients;
    private final EncounterService encounters;
    private final DoctorRepository doctors;
    private final AuditService audit;
    private final Map<ExportFormat, ReportExporter> exporters = new EnumMap<>(ExportFormat.class);

    ExportService(ReportService reports, PatientService patients, EncounterService encounters,
            DoctorRepository doctors, AuditService audit, List<ReportExporter> exporters) {
        this.reports = reports;
        this.patients = patients;
        this.encounters = encounters;
        this.doctors = doctors;
        this.audit = audit;
        exporters.forEach(e -> this.exporters.put(e.format(), e));
    }

    @Transactional
    public ExportedFile export(long reportId, ExportFormat format) {
        Report report = reports.requireOwned(reportId);
        Patient patient = patients.requireOwned(report.getPatientId());
        Encounter encounter = encounters.requireOwned(report.getEncounterId());
        String signedBy = report.getSignedBy() == null ? null
                : doctors.findById(report.getSignedBy()).map(d -> d.getName()).orElse("Unknown");
        ExportDocument document = new ExportDocument(clean(patient.getName()), patient.getDateOfBirth(),
                clean(patient.getHealthNumber()), encounter.getStartedAt(), clean(encounter.getReason()),
                clean(report.getTemplateName()), sections(report), report.isSigned(), clean(signedBy),
                report.getSignedAt());
        byte[] bytes = exporters.get(format).render(document);
        audit.record(report, AuditAction.EXPORTED, null, format.extension());
        return new ExportedFile(
                Filenames.of(patient.getName(), report.getTemplateName(), report.getGeneratedAt(), format),
                format.contentType(), bytes);
    }

    private static List<ExportDocument.Section> sections(Report report) {
        return report.getFields().stream().map(field -> section(report, field)).toList();
    }

    private static ExportDocument.Section section(Report report, TemplateField field) {
        var value = report.getValues().get(field.key());
        return value == null
                ? new ExportDocument.Section(clean(field.label()), field.kind(), "", true)
                : new ExportDocument.Section(clean(field.label()), field.kind(), clean(value.text()),
                        value.notMentioned());
    }
}
