package com.carevoice.template;

import com.carevoice.auth.CurrentDoctor;
import com.carevoice.common.ConflictException;
import com.carevoice.common.NotFoundException;
import com.carevoice.common.UnprocessableException;
import com.carevoice.template.TemplateDtos.FieldRequest;
import com.carevoice.template.TemplateDtos.TemplateRequest;
import com.carevoice.template.TemplateDtos.TemplateResponse;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TemplateService {

    private final TemplateRepository templates;
    private final CurrentDoctor current;

    TemplateService(TemplateRepository templates, CurrentDoctor current) {
        this.templates = templates;
        this.current = current;
    }

    /** Built-in templates and the doctor's own; anything else looks like it does not exist. */
    /** False for a missing id, which a report keeps after its custom template is deleted. */
    @Transactional(readOnly = true)
    public boolean isBuiltIn(Long templateId) {
        return templateId != null && templates.findById(templateId).map(Template::isBuiltIn).orElse(false);
    }

    @Transactional(readOnly = true)
    public Template requireVisible(long templateId) {
        return templates.findVisibleById(templateId, current.id())
                .orElseThrow(() -> new NotFoundException("Template not found"));
    }

    @Transactional(readOnly = true)
    public List<TemplateResponse> list() {
        return templates.findVisibleTo(current.id()).stream().map(TemplateResponse::of).toList();
    }

    @Transactional
    public TemplateResponse create(TemplateRequest req) {
        List<TemplateField> fields = validFields(req);
        Template saved = templates.save(new Template(current.id(), req.name().trim(), orEmpty(req.description()),
                fields, req.sourceFilename()));
        return TemplateResponse.of(saved);
    }

    @Transactional
    public TemplateResponse update(long templateId, TemplateRequest req) {
        Template template = requireEditable(templateId);
        template.update(req.name().trim(), orEmpty(req.description()), validFields(req), req.sourceFilename());
        return TemplateResponse.of(template);
    }

    @Transactional
    public void delete(long templateId) {
        templates.delete(requireEditable(templateId));
    }

    private Template requireEditable(long templateId) {
        Template template = requireVisible(templateId);
        if (template.isBuiltIn()) {
            throw new ConflictException("Built-in templates cannot be changed");
        }
        return template;
    }

    private static List<TemplateField> validFields(TemplateRequest req) {
        Set<String> seen = new HashSet<>();
        for (FieldRequest field : req.fields()) {
            if (!seen.add(field.key())) {
                throw new UnprocessableException("Duplicate field key: " + field.key());
            }
        }
        return req.fields().stream().map(FieldRequest::toField).toList();
    }

    private static String orEmpty(String value) {
        return value == null ? "" : value.trim();
    }
}
