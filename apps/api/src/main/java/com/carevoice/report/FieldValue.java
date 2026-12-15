package com.carevoice.report;

import java.util.List;

public record FieldValue(String text, List<EvidenceRef> evidence, boolean notMentioned, boolean edited) {

    public static FieldValue missing() {
        return new FieldValue("", List.of(), true, false);
    }

    public static FieldValue of(String text, List<EvidenceRef> evidence) {
        return new FieldValue(text, evidence, false, false);
    }
}
