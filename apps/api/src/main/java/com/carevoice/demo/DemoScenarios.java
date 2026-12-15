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
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

@Component
public class DemoScenarios {

    private static final String FALLBACK = "general-visit";
    // Keyword scenarios are tried in this order, so the first match wins.
    private static final List<String> IDS = List.of("head-to-toe-assessment", "chest-pain", "respiratory", FALLBACK);

    public record Scenario(String id, List<String> keywords, List<Utterance> utterances) {}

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

    public Scenario byId(String id) {
        Scenario scenario = scenarios.get(id);
        if (scenario == null) {
            throw new IllegalArgumentException("Unknown demo scenario: " + id);
        }
        return scenario;
    }
}
