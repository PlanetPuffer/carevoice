package com.carevoice.template;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.List;

@Entity
@Table(name = "template")
public class Template {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Null for the built-in templates every doctor can use. */
    @Column(name = "doctor_id")
    private Long doctorId;

    private String name;

    private String description;

    @Column(name = "built_in")
    private boolean builtIn;

    @Convert(converter = TemplateFieldsConverter.class)
    private List<TemplateField> fields;

    @Column(name = "source_filename")
    private String sourceFilename;

    @Column(name = "created_at")
    private Instant createdAt = Instant.now();

    protected Template() {}

    public Template(long doctorId, String name, String description, List<TemplateField> fields,
            String sourceFilename) {
        this.doctorId = doctorId;
        this.name = name;
        this.description = description;
        this.fields = fields;
        this.sourceFilename = sourceFilename;
    }

    public Long getId() {
        return id;
    }

    public Long getDoctorId() {
        return doctorId;
    }

    public String getName() {
        return name;
    }

    public String getDescription() {
        return description;
    }

    public boolean isBuiltIn() {
        return builtIn;
    }

    public List<TemplateField> getFields() {
        return fields;
    }

    public String getSourceFilename() {
        return sourceFilename;
    }

    public void update(String name, String description, List<TemplateField> fields, String sourceFilename) {
        this.name = name;
        this.description = description;
        this.fields = fields;
        this.sourceFilename = sourceFilename;
    }
}
