package com.carevoice.report;

import com.carevoice.template.TemplateField;
import com.carevoice.template.TemplateFieldsConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "report")
public class Report {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "doctor_id")
    private long doctorId;

    @Column(name = "patient_id")
    private long patientId;

    @Column(name = "encounter_id")
    private long encounterId;

    /** Cleared by the database when the source template is deleted. */
    @Column(name = "template_id")
    private Long templateId;

    @Column(name = "template_name")
    private String templateName;

    @Convert(converter = TemplateFieldsConverter.class)
    @Column(name = "template_fields")
    private List<TemplateField> fields;

    @Convert(converter = FieldValuesConverter.class)
    @Column(name = "field_values")
    private Map<String, FieldValue> values;

    @Enumerated(EnumType.STRING)
    private ReportStatus status = ReportStatus.DRAFT;

    @Column(name = "generated_at")
    private Instant generatedAt;

    @Column(name = "signed_at")
    private Instant signedAt;

    @Column(name = "signed_by")
    private Long signedBy;

    @Column(name = "created_at")
    private Instant createdAt = Instant.now();

    protected Report() {}

    public Report(long doctorId, long patientId, long encounterId, Long templateId, String templateName,
            List<TemplateField> fields, Map<String, FieldValue> values, Instant generatedAt) {
        this.doctorId = doctorId;
        this.patientId = patientId;
        this.encounterId = encounterId;
        this.templateId = templateId;
        this.templateName = templateName;
        this.fields = fields;
        this.values = values;
        this.generatedAt = generatedAt;
    }

    /** A new map each time: the converter-backed column is only flushed when the instance changes. */
    public void replaceValues(Map<String, FieldValue> values) {
        this.values = values;
    }

    public void regenerated(Map<String, FieldValue> values, Instant at) {
        this.values = values;
        this.generatedAt = at;
    }

    public boolean isSigned() {
        return status == ReportStatus.SIGNED;
    }

    public void sign(long doctorId, Instant at) {
        this.status = ReportStatus.SIGNED;
        this.signedBy = doctorId;
        this.signedAt = at;
    }

    public Long getId() {
        return id;
    }

    public long getDoctorId() {
        return doctorId;
    }

    public Long getTemplateId() {
        return templateId;
    }

    public long getPatientId() {
        return patientId;
    }

    public long getEncounterId() {
        return encounterId;
    }

    public String getTemplateName() {
        return templateName;
    }

    public List<TemplateField> getFields() {
        return fields;
    }

    public Map<String, FieldValue> getValues() {
        return values;
    }

    public ReportStatus getStatus() {
        return status;
    }

    public Instant getGeneratedAt() {
        return generatedAt;
    }

    public Instant getSignedAt() {
        return signedAt;
    }

    public Long getSignedBy() {
        return signedBy;
    }
}
