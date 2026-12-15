CREATE TABLE audit_event (
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    report_id  BIGINT       NOT NULL,
    doctor_id  BIGINT       NOT NULL,
    action     VARCHAR(20)  NOT NULL,
    field_key  VARCHAR(60)  NULL,
    detail     VARCHAR(500) NULL,
    created_at DATETIME(6)  NOT NULL,
    CONSTRAINT fk_audit_report FOREIGN KEY (report_id) REFERENCES report (id),
    CONSTRAINT fk_audit_doctor FOREIGN KEY (doctor_id) REFERENCES doctor (id)
);

CREATE INDEX idx_audit_report ON audit_event (report_id, id);
