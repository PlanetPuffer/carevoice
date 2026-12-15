package com.carevoice.export;

import com.carevoice.template.TemplateField.Kind;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/** Everything an exporter prints, already resolved so exporters never touch the database. */
public record ExportDocument(String patientName, LocalDate dateOfBirth, String healthNumber, Instant encounterAt,
        String reason, String templateName, List<Section> sections, boolean signed, String signedByName,
        Instant signedAt) {

    public static final String NOT_MENTIONED = "Not mentioned";
    public static final String FOOTER = "Generated with CareVoice — demo software, not for clinical use";

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);
    private static final DateTimeFormatter DATE_TIME = DateTimeFormatter.ofPattern("d MMM yyyy HH:mm 'UTC'",
            Locale.ENGLISH);

    public record Section(String label, Kind kind, String text, boolean notMentioned) {

        /** The non-empty lines of the value; list items lose their leading dash. */
        public List<String> lines() {
            return text.lines().map(String::strip).filter(l -> !l.isEmpty())
                    .map(l -> kind == Kind.LIST && l.startsWith("- ") ? l.substring(2).strip() : l).toList();
        }

        public boolean empty() {
            return notMentioned || text.isBlank();
        }
    }

    private static final Pattern XML_ILLEGAL = Pattern.compile("[^\\t\\n\\r\\u0020-\\uD7FF\\uE000-\\uFFFD\\x{10000}-\\x{10FFFF}]");

    /** Drops characters XML cannot carry (pasted Word text brings vertical tabs and the like). */
    public static String clean(String value) {
        return value == null ? null : XML_ILLEGAL.matcher(value).replaceAll("");
    }

    public String dateOfBirthText() {
        return DATE.format(dateOfBirth);
    }

    public String encounterText() {
        return DATE.format(encounterAt.atOffset(ZoneOffset.UTC));
    }

    public String signedAtText() {
        return DATE_TIME.format(signedAt.atOffset(ZoneOffset.UTC));
    }
}
