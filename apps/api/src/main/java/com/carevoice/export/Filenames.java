package com.carevoice.export;

import java.text.Normalizer;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Locale;
import java.util.regex.Pattern;

final class Filenames {

    private static final Pattern DIACRITICS = Pattern.compile("\\p{M}+");
    private static final Pattern NON_ASCII = Pattern.compile("[^\\x00-\\x7F]+");
    private static final Pattern NOT_ALNUM = Pattern.compile("[^a-z0-9]+");
    private static final int MAX_SLUG = 40;

    private Filenames() {}

    /** ASCII-only, lowercase and hyphenated; anything else is dropped. */
    static String slug(String value, String fallback) {
        String folded = DIACRITICS.matcher(Normalizer.normalize(value, Normalizer.Form.NFD)).replaceAll("");
        String ascii = NON_ASCII.matcher(folded).replaceAll("");
        String slug = NOT_ALNUM.matcher(ascii.toLowerCase(Locale.ROOT)).replaceAll("-").replaceAll("^-+|-+$", "");
        if (slug.length() > MAX_SLUG) {
            slug = slug.substring(0, MAX_SLUG).replaceAll("-+$", "");
        }
        return slug.isEmpty() ? fallback : slug;
    }

    static String of(String patientName, String templateName, Instant date, ExportFormat format) {
        return "carevoice-" + slug(patientName, "patient") + "-" + slug(templateName, "report") + "-"
                + date.atOffset(ZoneOffset.UTC).toLocalDate() + "." + format.extension();
    }
}
