package com.carevoice.template;

public record TemplateField(String key, String label, String instructions, Kind kind) {

    public enum Kind {
        TEXT, LIST
    }
}
