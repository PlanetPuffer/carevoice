package com.carevoice.template;

import com.carevoice.template.TemplateDtos.ExtractedTemplate;

public interface TemplateExtractor {

    /** Proposes a template from the text of an uploaded document. */
    ExtractedTemplate extract(String text, String filename);
}
