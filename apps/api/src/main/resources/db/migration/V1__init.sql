CREATE TABLE doctor (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(120) NOT NULL,
    email         VARCHAR(190) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    specialty     VARCHAR(120) NOT NULL,
    created_at    DATETIME(6)  NOT NULL,
    CONSTRAINT uq_doctor_email UNIQUE (email)
);

CREATE TABLE patient (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    doctor_id     BIGINT       NOT NULL,
    name          VARCHAR(160) NOT NULL,
    date_of_birth DATE         NOT NULL,
    sex           VARCHAR(10)  NOT NULL,
    health_number VARCHAR(40)  NOT NULL,
    allergies     TEXT         NOT NULL,
    notes         TEXT         NOT NULL,
    created_at    DATETIME(6)  NOT NULL,
    CONSTRAINT fk_patient_doctor FOREIGN KEY (doctor_id) REFERENCES doctor (id),
    CONSTRAINT uq_patient_doctor_health UNIQUE (doctor_id, health_number)
);

CREATE TABLE encounter (
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    doctor_id  BIGINT       NOT NULL,
    patient_id BIGINT       NOT NULL,
    reason     VARCHAR(300) NOT NULL,
    started_at DATETIME(6)  NOT NULL,
    created_at DATETIME(6)  NOT NULL,
    CONSTRAINT fk_encounter_doctor FOREIGN KEY (doctor_id) REFERENCES doctor (id),
    CONSTRAINT fk_encounter_patient FOREIGN KEY (patient_id) REFERENCES patient (id)
);

CREATE INDEX idx_encounter_patient ON encounter (patient_id, started_at);
CREATE INDEX idx_encounter_doctor ON encounter (doctor_id, started_at);
