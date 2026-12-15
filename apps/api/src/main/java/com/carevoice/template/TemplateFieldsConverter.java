package com.carevoice.template;

import com.carevoice.common.JsonConverter;
import com.fasterxml.jackson.core.type.TypeReference;
import java.util.List;

public class TemplateFieldsConverter extends JsonConverter<List<TemplateField>> {

    public TemplateFieldsConverter() {
        super(new TypeReference<>() {});
    }
}
