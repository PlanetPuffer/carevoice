package com.carevoice.audit;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "audit_event")
public class AuditEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "report_id")
    private long reportId;

    @Column(name = "doctor_id")
    private long doctorId;

    @Enumerated(EnumType.STRING)
    private AuditAction action;

    @Column(name = "field_key")
    private String fieldKey;

    private String detail;

    @Column(name = "created_at")
    private Instant createdAt;

    protected AuditEvent() {}

    public AuditEvent(long reportId, long doctorId, AuditAction action, String fieldKey, String detail,
            Instant createdAt) {
        this.reportId = reportId;
        this.doctorId = doctorId;
        this.action = action;
        this.fieldKey = fieldKey;
        this.detail = detail;
        this.createdAt = createdAt;
    }
}
