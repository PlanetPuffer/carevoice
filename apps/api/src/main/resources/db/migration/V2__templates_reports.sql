-- Structured columns hold JSON text (LONGTEXT) so H2 in tests and MySQL read the same bytes.
CREATE TABLE template (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    doctor_id       BIGINT       NULL,
    name            VARCHAR(160) NOT NULL,
    description     VARCHAR(500) NOT NULL,
    built_in        BOOLEAN      NOT NULL,
    fields          LONGTEXT     NOT NULL,
    source_filename VARCHAR(255) NULL,
    created_at      DATETIME(6)  NOT NULL,
    CONSTRAINT fk_template_doctor FOREIGN KEY (doctor_id) REFERENCES doctor (id)
);

CREATE INDEX idx_template_doctor ON template (doctor_id);

CREATE TABLE transcript (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    recording_id BIGINT      NULL,
    encounter_id BIGINT      NOT NULL,
    utterances   LONGTEXT    NOT NULL,
    created_at   DATETIME(6) NOT NULL,
    CONSTRAINT fk_transcript_encounter FOREIGN KEY (encounter_id) REFERENCES encounter (id)
);

CREATE INDEX idx_transcript_encounter ON transcript (encounter_id, created_at);

-- A report keeps its own copy of the template fields, so deleting the template never changes it.
CREATE TABLE report (
    id               BIGINT AUTO_INCREMENT PRIMARY KEY,
    doctor_id        BIGINT       NOT NULL,
    patient_id       BIGINT       NOT NULL,
    encounter_id     BIGINT       NOT NULL,
    template_id      BIGINT       NULL,
    template_name    VARCHAR(160) NOT NULL,
    template_fields  LONGTEXT     NOT NULL,
    field_values     LONGTEXT     NOT NULL,
    status           VARCHAR(10)  NOT NULL,
    generated_at     DATETIME(6)  NOT NULL,
    signed_at        DATETIME(6)  NULL,
    signed_by        BIGINT       NULL,
    created_at       DATETIME(6)  NOT NULL,
    CONSTRAINT fk_report_doctor FOREIGN KEY (doctor_id) REFERENCES doctor (id),
    CONSTRAINT fk_report_patient FOREIGN KEY (patient_id) REFERENCES patient (id),
    CONSTRAINT fk_report_encounter FOREIGN KEY (encounter_id) REFERENCES encounter (id),
    CONSTRAINT fk_report_template FOREIGN KEY (template_id) REFERENCES template (id) ON DELETE SET NULL,
    CONSTRAINT fk_report_signed_by FOREIGN KEY (signed_by) REFERENCES doctor (id)
);

CREATE INDEX idx_report_doctor_status ON report (doctor_id, status, generated_at);
CREATE INDEX idx_report_encounter ON report (encounter_id);
CREATE INDEX idx_report_patient ON report (patient_id);

INSERT INTO template (name, description, built_in, fields, created_at) VALUES
    ('General note', 'A general clinical note for most visits.', TRUE, '[{"key":"chief_complaint","label":"Chief complaint","instructions":"The main reason the patient came in, in the patient''s own words where possible.","kind":"TEXT"},{"key":"history","label":"History","instructions":"Relevant history of the present problem, past history, medications and allergies that were discussed.","kind":"TEXT"},{"key":"findings","label":"Findings","instructions":"Examination findings and measurements that were stated during the visit.","kind":"TEXT"},{"key":"assessment","label":"Assessment","instructions":"The clinician''s impression or diagnosis.","kind":"TEXT"},{"key":"plan","label":"Plan","instructions":"Treatments, prescriptions, tests and referrals agreed during the visit.","kind":"LIST"},{"key":"follow_up","label":"Follow-up","instructions":"When and how the patient should be seen again, and any warning signs discussed.","kind":"TEXT"}]', CURRENT_TIMESTAMP(6)),
    ('SOAP', 'Subjective, Objective, Assessment, Plan.', TRUE, '[{"key":"subjective","label":"Subjective","instructions":"What the patient reported: symptoms, history and concerns.","kind":"TEXT"},{"key":"objective","label":"Objective","instructions":"Measurements, examination findings and test results stated during the visit.","kind":"TEXT"},{"key":"assessment","label":"Assessment","instructions":"The clinician''s impression or diagnosis.","kind":"TEXT"},{"key":"plan","label":"Plan","instructions":"Treatments, prescriptions, tests and referrals agreed during the visit.","kind":"LIST"}]', CURRENT_TIMESTAMP(6)),
    ('DARP', 'Data, Action, Response, Plan.', TRUE, '[{"key":"data","label":"Data","instructions":"Observations, measurements and what the patient reported.","kind":"TEXT"},{"key":"action","label":"Action","instructions":"What the clinician did or ordered in response to the data.","kind":"LIST"},{"key":"response","label":"Response","instructions":"How the patient responded to the actions or treatment.","kind":"TEXT"},{"key":"plan","label":"Plan","instructions":"What will happen next.","kind":"LIST"}]', CURRENT_TIMESTAMP(6)),
    ('Head-to-Toe assessment', 'A system-by-system nursing assessment.', TRUE, '[{"key":"neurological","label":"Neurological","instructions":"Orientation, level of alertness, pupils, strength and sensation.","kind":"TEXT"},{"key":"heent","label":"Head, eyes, ears, nose and throat","instructions":"Findings for the head, eyes, ears, nose, mouth and throat.","kind":"TEXT"},{"key":"respiratory","label":"Respiratory","instructions":"Breath sounds, respiratory rate, oxygen saturation and cough.","kind":"TEXT"},{"key":"cardiac","label":"Cardiac","instructions":"Heart rate, rhythm, heart sounds and any chest symptoms.","kind":"TEXT"},{"key":"peripheral_vascular","label":"Peripheral vascular","instructions":"Pulses, swelling, circulation and skin temperature of the limbs.","kind":"TEXT"},{"key":"integumentary","label":"Integumentary","instructions":"Skin condition, colour, wounds, rashes and pressure areas.","kind":"TEXT"},{"key":"musculoskeletal","label":"Musculoskeletal","instructions":"Strength, range of motion, joint or back problems and mobility.","kind":"TEXT"},{"key":"gastrointestinal","label":"Gastrointestinal","instructions":"Abdomen findings, appetite, nausea and bowel function.","kind":"TEXT"},{"key":"genitourinary","label":"Genitourinary","instructions":"Urinary function, continence and related complaints.","kind":"TEXT"},{"key":"sleep_rest","label":"Sleep and rest","instructions":"Sleep pattern, fatigue and rest.","kind":"TEXT"},{"key":"psychosocial","label":"Psychosocial","instructions":"Mood, coping, stress, family and social support.","kind":"TEXT"}]', CURRENT_TIMESTAMP(6)),
    ('Patient after-visit summary', 'A plain-language summary written for the patient.', TRUE, '[{"key":"what_we_discussed","label":"What we discussed","instructions":"Write in plain language at about a grade 6 reading level. Use short sentences and avoid medical jargon. Summarise what was talked about in the visit.","kind":"TEXT"},{"key":"your_diagnosis","label":"Your diagnosis","instructions":"Write in plain language at about a grade 6 reading level. Use short sentences and avoid medical jargon. Explain what the clinician thinks is going on.","kind":"TEXT"},{"key":"your_medications","label":"Your medications","instructions":"Write in plain language at about a grade 6 reading level. Use short sentences and avoid medical jargon. List each medicine mentioned, what it is for and how to take it.","kind":"LIST"},{"key":"what_to_do_next","label":"What to do next","instructions":"Write in plain language at about a grade 6 reading level. Use short sentences and avoid medical jargon. List the steps the patient should take at home and any tests or visits.","kind":"LIST"},{"key":"when_to_get_help","label":"When to get help","instructions":"Write in plain language at about a grade 6 reading level. Use short sentences and avoid medical jargon. Say which warning signs mean the patient should call or seek urgent care.","kind":"TEXT"}]', CURRENT_TIMESTAMP(6));
