package com.carevoice.ai;

import com.carevoice.report.FieldValue;
import com.carevoice.template.TemplateField;
import java.util.List;
import java.util.Map;

public interface ReportFiller {

    /**
     * Returns a value for every field, keyed by field key, in field order. {@code builtInTemplate} says the
     * fields come from one of the app's built-in templates, whose keys are stable; uploaded templates derive
     * their keys from labels, so a key alone says nothing about what a field means.
     */
    Map<String, FieldValue> fill(List<TemplateField> fields, List<TranscriptInput> transcripts,
            boolean builtInTemplate);
}
