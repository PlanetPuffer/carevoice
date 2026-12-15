package com.carevoice.ai;

import com.carevoice.report.FieldValue;
import com.carevoice.template.TemplateField;
import java.util.List;
import java.util.Map;

public interface ReportFiller {

    /** Returns a value for every field, keyed by field key, in field order. */
    Map<String, FieldValue> fill(List<TemplateField> fields, List<TranscriptInput> transcripts);
}
