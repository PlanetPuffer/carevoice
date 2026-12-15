package com.carevoice.recording;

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
@Table(name = "recording")
public class Recording {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "doctor_id")
    private long doctorId;

    @Column(name = "encounter_id")
    private long encounterId;

    @Enumerated(EnumType.STRING)
    private RecordingStatus status;

    private String error;

    @Column(name = "duration_sec")
    private Double durationSec;

    @Column(name = "mime_type")
    private String mimeType;

    @Column(name = "original_filename")
    private String originalFilename;

    @Column(name = "storage_path")
    private String storagePath;

    @Column(name = "created_at")
    private Instant createdAt = Instant.now();

    protected Recording() {}

    public Recording(long doctorId, long encounterId, String mimeType, String originalFilename,
            String storagePath) {
        this.doctorId = doctorId;
        this.encounterId = encounterId;
        this.mimeType = mimeType;
        this.originalFilename = originalFilename;
        this.storagePath = storagePath;
        this.status = RecordingStatus.PROCESSING;
    }

    public Recording(long doctorId, long encounterId, String mimeType, String originalFilename,
            String storagePath, double durationSec, Instant createdAt) {
        this(doctorId, encounterId, mimeType, originalFilename, storagePath);
        this.status = RecordingStatus.READY;
        this.durationSec = durationSec;
        this.createdAt = createdAt;
    }

    public void markReady(Double durationSec) {
        this.status = RecordingStatus.READY;
        this.error = null;
        this.durationSec = durationSec;
    }

    public void markFailed(String message) {
        this.status = RecordingStatus.FAILED;
        this.error = message.length() > 500 ? message.substring(0, 500) : message;
    }

    public void restart() {
        this.status = RecordingStatus.PROCESSING;
        this.error = null;
    }

    public Long getId() {
        return id;
    }

    public long getDoctorId() {
        return doctorId;
    }

    public long getEncounterId() {
        return encounterId;
    }

    public RecordingStatus getStatus() {
        return status;
    }

    public String getError() {
        return error;
    }

    public Double getDurationSec() {
        return durationSec;
    }

    public String getMimeType() {
        return mimeType;
    }

    public String getOriginalFilename() {
        return originalFilename;
    }

    public String getStoragePath() {
        return storagePath;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
