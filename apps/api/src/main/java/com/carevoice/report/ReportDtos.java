package com.carevoice.report;

import com.carevoice.doctor.DoctorDto;
import com.carevoice.template.TemplateField;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class ReportDtos {

    private ReportDtos() {}

    public record CreateReportRequest(@NotNull Long templateId) {}

    public record EditFieldRequest(@NotNull @Size(max = 20000) String text) {}

    public record ReportSummary(long id, long encounterId, long patientId, String patientName, String templateName,
            ReportStatus status, Instant generatedAt, Instant signedAt) {}

    public record ReportResponse(long id, long encounterId, long patientId, String patientName, String templateName,
            List<TemplateField> fields, Map<String, FieldValue> values, ReportStatus status, Instant generatedAt,
            Instant signedAt, DoctorDto signedBy, boolean hasNewerRecordings) {}
}
