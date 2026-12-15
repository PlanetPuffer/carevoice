package com.carevoice.encounter;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "encounter")
public class Encounter {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "doctor_id")
    private long doctorId;

    @Column(name = "patient_id")
    private long patientId;

    private String reason;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "created_at")
    private Instant createdAt = Instant.now();

    protected Encounter() {}

    public Encounter(long doctorId, long patientId, String reason, Instant startedAt) {
        this.doctorId = doctorId;
        this.patientId = patientId;
        this.reason = reason;
        this.startedAt = startedAt;
    }

    public Long getId() {
        return id;
    }

    public long getDoctorId() {
        return doctorId;
    }

    public long getPatientId() {
        return patientId;
    }

    public String getReason() {
        return reason;
    }

    public Instant getStartedAt() {
        return startedAt;
    }
}
