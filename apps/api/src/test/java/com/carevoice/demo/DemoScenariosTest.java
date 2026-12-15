package com.carevoice.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class DemoScenariosTest {

    private final DemoScenarios scenarios = new DemoScenarios(new ObjectMapper());

    @ParameterizedTest
    @ValueSource(strings = {"general-visit", "respiratory", "head-to-toe-assessment", "chest-pain"})
    void everyScenarioIsWellFormed(String id) {
        DemoScenarios.Scenario s = scenarios.byId(id);

        assertThat(s.id()).isEqualTo(id);
        assertThat(s.utterances()).hasSizeBetween(20, 40);
        for (int i = 0; i < s.utterances().size(); i++) {
            var u = s.utterances().get(i);
            assertThat(u.index()).isEqualTo(i);
            assertThat(u.text()).isNotBlank();
            assertThat(u.end()).isGreaterThan(u.start());
            if (i > 0) {
                assertThat(u.start()).isGreaterThanOrEqualTo(s.utterances().get(i - 1).end());
            }
        }
    }

    @Test
    void pickMatchesKeywordsIgnoringCase() {
        assertThat(scenarios.pick("Chest PAIN on exertion").id()).isEqualTo("chest-pain");
        assertThat(scenarios.pick("Persistent cough and wheezing").id()).isEqualTo("respiratory");
        assertThat(scenarios.pick("Admission head-to-toe assessment").id()).isEqualTo("head-to-toe-assessment");
    }

    @Test
    void pickFallsBackToGeneralVisit() {
        assertThat(scenarios.pick("Annual physical").id()).isEqualTo("general-visit");
        assertThat(scenarios.pick("").id()).isEqualTo("general-visit");
    }

    @Test
    void byIdRejectsUnknownScenario() {
        assertThatThrownBy(() -> scenarios.byId("nope")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void keywordsAreLowercase() {
        for (String id : List.of("respiratory", "chest-pain", "head-to-toe-assessment")) {
            assertThat(scenarios.byId(id).keywords()).isNotEmpty().allMatch(k -> k.equals(k.toLowerCase()));
        }
    }
}
