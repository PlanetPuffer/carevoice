package com.carevoice.demo;

import static org.assertj.core.api.Assertions.assertThat;

import com.carevoice.support.IntegrationTest;
import com.carevoice.template.Template;
import com.carevoice.template.TemplateField;
import com.carevoice.template.TemplateRepository;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;

class DemoNotesTest extends IntegrationTest {

    @Autowired DemoScenarios scenarios;
    @Autowired TemplateRepository templates;

    private Set<String> builtInFieldKeys() {
        return templates.findAll().stream().filter(Template::isBuiltIn)
                .flatMap(t -> t.getFields().stream()).map(TemplateField::key)
                .collect(Collectors.toCollection(TreeSet::new));
    }

    @Test
    void builtInTemplatesAreLoaded() {
        assertThat(builtInFieldKeys()).hasSizeGreaterThan(20);
    }

    @ParameterizedTest
    @ValueSource(strings = {"general-visit", "respiratory", "head-to-toe-assessment", "chest-pain"})
    void everyBuiltInFieldHasANote(String id) {
        DemoScenarios.Scenario scenario = scenarios.byId(id);

        assertThat(scenario.notes().keySet()).containsAll(builtInFieldKeys());
        scenario.notes().forEach((key, note) -> {
            if (note.notMentioned()) {
                assertThat(note.evidence()).as("%s.%s", id, key).isEmpty();
            } else {
                assertThat(note.text()).as("%s.%s", id, key).isNotBlank();
                assertThat(note.evidence()).as("%s.%s", id, key).isNotEmpty();
            }
        });
    }

    @ParameterizedTest
    @ValueSource(strings = {"general-visit", "respiratory", "head-to-toe-assessment", "chest-pain"})
    void evidenceIndicesExistInTheScenario(String id) {
        DemoScenarios.Scenario scenario = scenarios.byId(id);
        int size = scenario.utterances().size();

        scenario.notes().forEach((key, note) -> assertThat(note.evidence())
                .as("%s.%s", id, key).allMatch(i -> i >= 0 && i < size).doesNotHaveDuplicates());
    }
}
