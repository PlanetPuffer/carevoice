package com.carevoice.template;

import com.carevoice.template.TemplateDtos.ExtractedTemplate;
import com.carevoice.template.TemplateDtos.TemplateRequest;
import com.carevoice.template.TemplateDtos.TemplateResponse;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/templates")
class TemplateController {

    private final TemplateService templates;
    private final TemplateExtractionService extraction;

    TemplateController(TemplateService templates, TemplateExtractionService extraction) {
        this.templates = templates;
        this.extraction = extraction;
    }

    @GetMapping
    List<TemplateResponse> list() {
        return templates.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    TemplateResponse create(@Valid @RequestBody TemplateRequest req) {
        return templates.create(req);
    }

    @PostMapping("/extract")
    ExtractedTemplate extract(@RequestPart("file") MultipartFile file) {
        return extraction.extract(file);
    }

    @PutMapping("/{id}")
    TemplateResponse update(@PathVariable long id, @Valid @RequestBody TemplateRequest req) {
        return templates.update(id, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id) {
        templates.delete(id);
    }
}
