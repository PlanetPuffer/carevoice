package com.carevoice.template;

import com.carevoice.common.UnprocessableException;
import com.carevoice.template.TemplateDtos.ExtractedTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** Proposes a template from an uploaded document; nothing is saved until the doctor creates it. */
@Service
public class TemplateExtractionService {

    private final DocumentTextReader reader;
    private final TemplateExtractor extractor;

    TemplateExtractionService(DocumentTextReader reader, TemplateExtractor extractor) {
        this.reader = reader;
        this.extractor = extractor;
    }

    public ExtractedTemplate extract(MultipartFile file) {
        String name = file.getOriginalFilename();
        ExtractedTemplate template = extractor.extract(reader.read(file), name == null ? "" : name);
        if (template.fields().isEmpty()) {
            throw new UnprocessableException("No sections were found in the document");
        }
        return template;
    }
}
