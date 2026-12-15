package com.carevoice.template;

import java.text.Normalizer;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/** Turns free-text labels into the snake_case keys templates require. */
public final class FieldKeys {

    private static final Pattern DIACRITICS = Pattern.compile("\\p{M}+");
    private static final Pattern SEPARATORS = Pattern.compile("[^a-z0-9]+");
    // Leaves room for a "_NN" suffix inside the 60-character key limit.
    private static final int MAX_BASE = 52;

    private final Set<String> used = new HashSet<>();

    public String keyFor(String label) {
        String base = slug(label);
        String key = base;
        for (int n = 2; !used.add(key); n++) {
            key = base + "_" + n;
        }
        return key;
    }

    static String slug(String label) {
        String folded = DIACRITICS.matcher(Normalizer.normalize(label, Normalizer.Form.NFD)).replaceAll("");
        String slug = SEPARATORS.matcher(folded.toLowerCase(Locale.ROOT)).replaceAll("_").replaceAll("^_+|_+$", "");
        if (slug.isEmpty() || !Character.isLetter(slug.charAt(0))) {
            slug = "field_" + slug;
        }
        slug = slug.length() > MAX_BASE ? slug.substring(0, MAX_BASE) : slug;
        return slug.replaceAll("_+$", "");
    }
}
