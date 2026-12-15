package com.carevoice.ai;

import com.carevoice.demo.DemoScenarios;
import com.carevoice.demo.DemoScenarios.Note;
import com.carevoice.demo.DemoScenarios.Scenario;
import com.carevoice.report.EvidenceRef;
import com.carevoice.report.FieldValue;
import com.carevoice.template.TemplateField;
import com.carevoice.template.TemplateField.Kind;
import com.carevoice.transcript.Utterance;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Offline stand-in for the AI filler. Transcripts copied from a demo scenario get that scenario's curated notes;
 * anything else falls back to the lines that best match each field's keywords.
 */
public class DemoReportFiller implements ReportFiller {

    private static final int MAX_LINES = 3;
    private static final Pattern NON_LETTERS = Pattern.compile("[^a-z]+");
    private static final Set<String> STOP_WORDS = Set.of("the", "and", "for", "with", "from", "that", "this", "your",
            "our", "any", "are", "was", "all");

    private static final List<String> ASSESSMENT = List.of("likely", "looks like", "sounds like", "diagnos",
            "suspect", "consistent with", "infection", "impression");
    private static final List<String> PLAN = List.of("prescribe", "recommend", "i'll order", "refer", "schedule",
            "x-ray", "blood test", "antibiotic", "let's", "start you", "plan");
    private static final List<String> FINDINGS = List.of("examin", "listen", "sounds", "blood pressure", "temperature",
            "heart rate", "saturation", "tender", "clear", "swelling", "pupils", "rhythm", "reading");

    private static final Map<String, List<String>> KEYWORDS = Map.ofEntries(
            Map.entry("chief_complaint", List.of("cough", "pain", "coming in", "come in", "brings you", "symptom",
                    "concern", "problem", "complain")),
            Map.entry("history", List.of("started", "weeks", "days", "ago", "history", "diagnosed", "allerg", "smok",
                    "medication", "before")),
            Map.entry("findings", FINDINGS),
            Map.entry("assessment", ASSESSMENT),
            Map.entry("plan", PLAN),
            Map.entry("follow_up", List.of("follow", "come back", "return", "next week", "appointment", "see you",
                    "check in", "if it gets worse", "weeks")),
            Map.entry("subjective", List.of("cough", "pain", "feel", "symptom", "worse", "night", "tired", "i've",
                    "i have", "since")),
            Map.entry("objective", FINDINGS),
            Map.entry("data", List.of("temperature", "heart rate", "blood pressure", "saturation", "reading", "result",
                    "weight", "oxygen")),
            Map.entry("action", List.of("prescribe", "i'll order", "refer", "start you", "give you", "listen",
                    "examin", "check")),
            Map.entry("response", List.of("better", "improv", "tolerat", "worse", "reaction", "helped", "side effect")),
            Map.entry("neurological", List.of("alert", "oriented", "orientation", "pupil", "strength", "dizz", "numb",
                    "headache", "confus")),
            Map.entry("heent", List.of("head", "neck", "throat", "mouth", "eyes", "ears", "nose", "mucous", "scalp",
                    "vision", "hearing")),
            Map.entry("respiratory", List.of("lung", "breath", "wheez", "cough", "oxygen", "respiratory")),
            Map.entry("cardiac", List.of("heart", "rhythm", "murmur", "pulse", "chest", "palpitation", "flutter")),
            Map.entry("peripheral_vascular", List.of("swelling", "pedal", "pulses", "edema", "circulation", "pitting",
                    "ankle", "legs")),
            Map.entry("integumentary", List.of("skin", "rash", "redness", "wound", "bruis", "open areas")),
            Map.entry("musculoskeletal", List.of("muscle", "joint", "strength", "back", "stiff", "range of motion",
                    "arms and legs")),
            Map.entry("gastrointestinal", List.of("abdomen", "bowel", "nausea", "vomit", "appetite", "stomach",
                    "constipat", "diarrhea")),
            Map.entry("genitourinary", List.of("urin", "bladder", "kidney", "bathroom")),
            Map.entry("sleep_rest", List.of("sleep", "tired", "fatigue", "insomnia", "nap")),
            Map.entry("psychosocial", List.of("mood", "anxi", "stress", "depress", "family", "lives", "support",
                    "worried", "alcohol", "coping")),
            Map.entry("what_we_discussed", List.of("today", "talk", "discuss", "visit", "go over")),
            Map.entry("your_diagnosis", ASSESSMENT),
            Map.entry("your_medications", List.of("medication", "prescribe", "pill", "dose", "tablet", "inhaler",
                    "antibiotic", " mg", "allerg")),
            Map.entry("what_to_do_next", List.of("follow", "rest", "fluids", "come back", "schedule", "test", "avoid",
                    "drink", "appointment")),
            Map.entry("when_to_get_help", List.of("emergency", "worse", "call", "urgent", "if you", "fever",
                    "can't breathe", "chest pain")));

    private final DemoScenarios scenarios;

    public DemoReportFiller(DemoScenarios scenarios) {
        this.scenarios = scenarios;
    }

    private record Candidate(long transcriptId, Utterance utterance, int order, int score) {}

    /** Built-in fields use a curated list; uploaded fields fall back to words from their label. */
    public static List<String> keywordsFor(TemplateField field) {
        List<String> curated = KEYWORDS.get(field.key());
        if (curated != null) {
            return curated;
        }
        return Stream.of(NON_LETTERS.split(field.label().toLowerCase(Locale.ROOT)))
                .filter(word -> word.length() >= 3 && !STOP_WORDS.contains(word))
                .distinct()
                .toList();
    }

    /** For a built-in template the first transcript that matches a scenario supplies the curated notes. */
    @Override
    public Map<String, FieldValue> fill(List<TemplateField> fields, List<TranscriptInput> transcripts,
            boolean builtInTemplate) {
        Optional<Curated> curated = builtInTemplate ? curatedSource(transcripts) : Optional.empty();
        Map<String, FieldValue> values = new LinkedHashMap<>();
        for (TemplateField field : fields) {
            values.put(field.key(), curated.flatMap(c -> c.valueFor(field.key()))
                    .orElseGet(() -> valueFor(field, transcripts)));
        }
        return values;
    }

    private record Curated(long transcriptId, Scenario scenario) {

        Optional<FieldValue> valueFor(String fieldKey) {
            Note note = scenario.notes().get(fieldKey);
            if (note == null) {
                return Optional.empty();
            }
            if (note.notMentioned()) {
                return Optional.of(FieldValue.missing());
            }
            List<EvidenceRef> evidence = note.evidence().stream()
                    .map(index -> new EvidenceRef(transcriptId, index)).toList();
            return Optional.of(FieldValue.of(note.text(), evidence));
        }
    }

    private Optional<Curated> curatedSource(List<TranscriptInput> transcripts) {
        for (TranscriptInput transcript : transcripts) {
            Optional<Scenario> scenario = scenarios.match(transcript.utterances());
            if (scenario.isPresent()) {
                return Optional.of(new Curated(transcript.transcriptId(), scenario.get()));
            }
        }
        return Optional.empty();
    }

    private static FieldValue valueFor(TemplateField field, List<TranscriptInput> transcripts) {
        List<String> keywords = keywordsFor(field);
        List<Candidate> candidates = new ArrayList<>();
        int order = 0;
        for (TranscriptInput transcript : transcripts) {
            for (Utterance u : transcript.utterances()) {
                String text = u.text().toLowerCase(Locale.ROOT);
                int score = (int) keywords.stream().filter(text::contains).count();
                if (score > 0) {
                    candidates.add(new Candidate(transcript.transcriptId(), u, order, score));
                }
                order++;
            }
        }
        List<Candidate> best = candidates.stream()
                .sorted(Comparator.comparingInt(Candidate::score).reversed().thenComparingInt(Candidate::order))
                .limit(MAX_LINES)
                .sorted(Comparator.comparingInt(Candidate::order))
                .toList();
        if (best.isEmpty()) {
            return FieldValue.missing();
        }
        Stream<String> lines = best.stream().map(c -> c.utterance().text().trim());
        String text = field.kind() == Kind.LIST
                ? String.join("\n", lines.map(line -> "- " + line).toList())
                : String.join(" ", lines.toList());
        List<EvidenceRef> evidence = best.stream()
                .map(c -> new EvidenceRef(c.transcriptId(), c.utterance().index())).toList();
        return FieldValue.of(text, evidence);
    }
}
