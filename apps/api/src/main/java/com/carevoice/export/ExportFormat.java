package com.carevoice.export;

import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public enum ExportFormat {
    PDF("application/pdf"),
    DOCX("application/vnd.openxmlformats-officedocument.wordprocessingml.document");

    private final String contentType;

    ExportFormat(String contentType) {
        this.contentType = contentType;
    }

    public String contentType() {
        return contentType;
    }

    public String extension() {
        return name().toLowerCase(Locale.ROOT);
    }

    public static ExportFormat parse(String value) {
        for (ExportFormat format : values()) {
            if (format.extension().equalsIgnoreCase(value)) {
                return format;
            }
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "format must be pdf or docx");
    }
}
