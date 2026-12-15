CREATE TABLE recording (
    id                BIGINT AUTO_INCREMENT PRIMARY KEY,
    doctor_id         BIGINT       NOT NULL,
    encounter_id      BIGINT       NOT NULL,
    status            VARCHAR(12)  NOT NULL,
    error             VARCHAR(500) NULL,
    duration_sec      DOUBLE       NULL,
    mime_type         VARCHAR(100) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    storage_path      VARCHAR(255) NOT NULL,
    created_at        DATETIME(6)  NOT NULL,
    CONSTRAINT fk_recording_doctor FOREIGN KEY (doctor_id) REFERENCES doctor (id),
    CONSTRAINT fk_recording_encounter FOREIGN KEY (encounter_id) REFERENCES encounter (id)
);

CREATE INDEX idx_recording_encounter ON recording (encounter_id, created_at);
CREATE INDEX idx_recording_status ON recording (status);

-- Stays nullable: transcripts written before recordings existed have no audio to point at.
ALTER TABLE transcript
    ADD CONSTRAINT fk_transcript_recording FOREIGN KEY (recording_id) REFERENCES recording (id);
CREATE UNIQUE INDEX uq_transcript_recording ON transcript (recording_id);
