package com.carevoice.template;

import com.carevoice.template.TemplateDtos.ExtractedTemplate;
import com.carevoice.template.TemplateField.Kind;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Offline extraction: treats lines like "History:" or "PLAN" as the labels of fields to fill. */
public class HeuristicTemplateExtractor implements TemplateExtractor {

    // A colon-terminated label, optionally followed by blanks to fill in.
    private static final Pattern COLON_LABEL = Pattern.compile("^(?<label>[^:]{2,80}):[\\s_.\\-]*$");
    private static final Pattern ALL_CAPS = Pattern.compile("^[\\p{Lu}][\\p{Lu}0-9 &/,'()\\-]{2,79}$");
    private static final Pattern LIST_LABEL = Pattern.compile(
            "(?i)\\b(medications?|allerg\\w*|problems?|list|orders?|diagnoses)\\b");
    private static final Pattern FILE_EXTENSION = Pattern.compile("\\.[A-Za-z0-9]{1,5}$");

    @Override
    public ExtractedTemplate extract(String text, String filename) {
        List<String> labels = labels(text);
        FieldKeys keys = new FieldKeys();
        List<TemplateField> fields = new ArrayList<>();
        for (String label : labels) {
            fields.add(new TemplateField(keys.keyFor(label), label,
                    "What was said about " + label.toLowerCase(Locale.ROOT) + ".",
                    LIST_LABEL.matcher(label).find() ? Kind.LIST : Kind.TEXT));
        }
        return new ExtractedTemplate(nameFrom(filename), clip("Imported from " + filename, 500), fields);
    }

    private static List<String> labels(String text) {
        List<String> labels = new ArrayList<>();
        boolean first = true;
        boolean firstWasCapsTitle = false;
        for (String raw : text.split("\\R")) {
            String line = raw.strip();
            if (line.isEmpty()) {
                continue;
            }
            Matcher colon = COLON_LABEL.matcher(line);
            if (colon.matches()) {
                labels.add(clean(colon.group("label")));
            } else if (ALL_CAPS.matcher(line).matches()) {
                labels.add(clean(titleCase(line)));
                firstWasCapsTitle |= first;
            }
            first = false;
        }
        // A capitalised first line is normally the document title, not a section.
        if (firstWasCapsTitle && labels.size() > 1) {
            labels.remove(0);
        }
        return labels.stream().filter(l -> !l.isEmpty()).distinct().limit(TemplateDtos.MAX_FIELDS).toList();
    }

    private static String clean(String label) {
        return label.strip().replaceAll("\\s+", " ");
    }

    private static String titleCase(String caps) {
        StringBuilder out = new StringBuilder();
        for (String word : caps.toLowerCase(Locale.ROOT).split(" ")) {
            if (!word.isEmpty()) {
                out.append(Character.toUpperCase(word.charAt(0))).append(word.substring(1));
            }
            out.append(' ');
        }
        return out.toString().strip();
    }

    private static String clip(String value, int max) {
        return value.length() > max ? value.substring(0, max) : value;
    }

    private static String nameFrom(String filename) {
        String base = FILE_EXTENSION.matcher(filename == null ? "" : filename).replaceFirst("")
                .replaceAll("[-_]+", " ").strip();
        return base.isEmpty() ? "Imported template" : base.substring(0, Math.min(base.length(), 160));
    }
}
