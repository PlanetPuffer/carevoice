package com.carevoice.demo;

import com.carevoice.transcript.Utterance;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

@Component
public class DemoScenarios {

    private static final String FALLBACK = "general-visit";
    // Keyword scenarios are tried in this order, so the first match wins.
    private static final List<String> IDS = List.of("head-to-toe-assessment", "chest-pain", "respiratory", FALLBACK);

    /** A curated clinical note for one template field; evidence cites utterance indices of the scenario. */
    public record Note(String text, List<Integer> evidence, boolean notMentioned) {
        public Note {
            evidence = evidence == null ? List.of() : List.copyOf(evidence);
        }
    }

    public record Scenario(String id, List<String> keywords, List<Utterance> utterances, Map<String, Note> notes) {
        public Scenario {
            notes = notes == null ? Map.of() : Map.copyOf(notes);
        }
    }

    private final Map<String, Scenario> scenarios = new LinkedHashMap<>();

    public DemoScenarios(ObjectMapper mapper) {
        for (String id : IDS) {
            try (InputStream in = new ClassPathResource("demo/scenarios/" + id + ".json").getInputStream()) {
                scenarios.put(id, mapper.readValue(in, Scenario.class));
            } catch (IOException e) {
                throw new UncheckedIOException("Cannot load demo scenario " + id, e);
            }
        }
    }

    public Scenario pick(String encounterReason) {
        String reason = encounterReason == null ? "" : encounterReason.toLowerCase(Locale.ROOT);
        return scenarios.values().stream()
                .filter(s -> s.keywords().stream().anyMatch(reason::contains))
                .findFirst()
                .orElse(scenarios.get(FALLBACK));
    }

    /**
     * The scenario a transcript was copied from, if any. Compares line text only, so re-timed audio or
     * swapped speaker labels still match.
     */
    public Optional<Scenario> match(List<Utterance> utterances) {
        return scenarios.values().stream().filter(s -> sameLines(s.utterances(), utterances)).findFirst();
    }

    private static boolean sameLines(List<Utterance> a, List<Utterance> b) {
        if (a.size() != b.size()) {
            return false;
        }
        for (int i = 0; i < a.size(); i++) {
            if (!a.get(i).text().equals(b.get(i).text())) {
                return false;
            }
        }
        return true;
    }

    public Scenario byId(String id) {
        Scenario scenario = scenarios.get(id);
        if (scenario == null) {
            throw new IllegalArgumentException("Unknown demo scenario: " + id);
        }
        return scenario;
    }
}
