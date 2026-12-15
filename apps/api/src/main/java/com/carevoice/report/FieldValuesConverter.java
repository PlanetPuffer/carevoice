package com.carevoice.report;

import com.carevoice.common.JsonConverter;
import com.fasterxml.jackson.core.type.TypeReference;
import java.util.Map;

class FieldValuesConverter extends JsonConverter<Map<String, FieldValue>> {

    FieldValuesConverter() {
        super(new TypeReference<>() {});
    }
}
