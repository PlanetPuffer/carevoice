package com.carevoice.transcript;

import com.carevoice.common.JsonConverter;
import com.fasterxml.jackson.core.type.TypeReference;
import java.util.List;

class UtterancesConverter extends JsonConverter<List<Utterance>> {

    UtterancesConverter() {
        super(new TypeReference<>() {});
    }
}
