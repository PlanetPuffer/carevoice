package com.carevoice.template;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

public final class TemplateDtos {

    public static final int MAX_FIELDS = 40;

    private TemplateDtos() {}

    public record FieldRequest(
            @NotBlank @Pattern(regexp = "[a-z][a-z0-9_]{0,59}", message = "must be snake_case, up to 60 characters") String key,
            @NotBlank @Size(max = 120) String label,
            @Size(max = 1000) String instructions,
            @NotNull TemplateField.Kind kind) {

        TemplateField toField() {
            return new TemplateField(key, label.trim(), instructions == null ? "" : instructions.trim(), kind);
        }
    }

    public record TemplateRequest(
            @NotBlank @Size(max = 160) String name,
            @Size(max = 500) String description,
            @NotEmpty @Size(max = MAX_FIELDS) List<@Valid @NotNull FieldRequest> fields,
            @Size(max = 255) String sourceFilename) {}

    public record ExtractedTemplate(String name, String description, List<TemplateField> fields) {}

    public record TemplateResponse(long id, String name, String description, boolean builtIn,
            List<TemplateField> fields, String sourceFilename) {

        static TemplateResponse of(Template t) {
            return new TemplateResponse(t.getId(), t.getName(), t.getDescription(), t.isBuiltIn(), t.getFields(),
                    t.getSourceFilename());
        }
    }
}
