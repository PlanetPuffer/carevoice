package com.carevoice.template;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class TemplateControllerTest extends IntegrationTest {

    @Test
    void listTemplates_includesFiveBuiltInsAndOwn() throws Exception {
        TestDoctor a = registerDoctor();
        TestDoctor b = registerDoctor();
        createTemplate(a, "Cardiology intake", "history", "medications");

        mvc.perform(as(a, get("/api/templates")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(6)))
                .andExpect(jsonPath("$[0].name").value("General note"))
                .andExpect(jsonPath("$[0].builtIn").value(true))
                .andExpect(jsonPath("$[0].fields[0].key").value("chief_complaint"))
                .andExpect(jsonPath("$[0].fields[4].kind").value("LIST"))
                .andExpect(jsonPath("$[5].name").value("Cardiology intake"))
                .andExpect(jsonPath("$[5].builtIn").value(false));

        mvc.perform(as(b, get("/api/templates")))
                .andExpect(jsonPath("$", hasSize(5)));
    }

    @Test
    void builtIns_haveTheDocumentedFields() throws Exception {
        TestDoctor a = registerDoctor();

        Map<String, List<String>> keysByName = new LinkedHashMap<>();
        JsonNode summary = null;
        for (JsonNode t : read(mvc.perform(as(a, get("/api/templates"))).andReturn())) {
            keysByName.put(t.get("name").asText(), t.get("fields").findValuesAsText("key"));
            if (t.get("name").asText().equals("Patient after-visit summary")) {
                summary = t;
            }
        }

        assertThat(keysByName).containsOnlyKeys("General note", "SOAP", "DARP", "Head-to-Toe assessment",
                "Patient after-visit summary");
        assertThat(keysByName.get("General note")).containsExactly("chief_complaint", "history", "findings",
                "assessment", "plan", "follow_up");
        assertThat(keysByName.get("SOAP")).containsExactly("subjective", "objective", "assessment", "plan");
        assertThat(keysByName.get("DARP")).containsExactly("data", "action", "response", "plan");
        assertThat(keysByName.get("Head-to-Toe assessment")).hasSize(11).contains("neurological", "psychosocial");
        assertThat(keysByName.get("Patient after-visit summary")).containsExactly("what_we_discussed",
                "your_diagnosis", "your_medications", "what_to_do_next", "when_to_get_help");
        assertThat(summary.at("/fields/0/instructions").asText()).contains("grade 6");
    }

    @Test
    void createTemplate_duplicateFieldKeys_422() throws Exception {
        TestDoctor a = registerDoctor();

        mvc.perform(as(a, post("/api/templates").contentType(MediaType.APPLICATION_JSON)
                        .content(body(templateBody("Dupes", "plan", "plan")))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value("Duplicate field key: plan"));
    }

    @Test
    void createTemplate_invalidInput_400() throws Exception {
        TestDoctor a = registerDoctor();

        mvc.perform(as(a, post("/api/templates").contentType(MediaType.APPLICATION_JSON)
                        .content(body(templateBody("Bad key", "Not A Key")))))
                .andExpect(status().isBadRequest());
        mvc.perform(as(a, post("/api/templates").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "No fields", "fields", List.of())))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updateAndDeleteOwnTemplate() throws Exception {
        TestDoctor a = registerDoctor();
        long id = createTemplate(a, "Draft", "notes");

        mvc.perform(as(a, put("/api/templates/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(body(templateBody("Renamed", "notes", "extra")))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Renamed"))
                .andExpect(jsonPath("$.fields", hasSize(2)));

        mvc.perform(as(a, delete("/api/templates/" + id))).andExpect(status().isNoContent());
        mvc.perform(as(a, get("/api/templates"))).andExpect(jsonPath("$", hasSize(5)));
    }

    @Test
    void updateBuiltIn_409() throws Exception {
        TestDoctor a = registerDoctor();
        long soap = builtInTemplateId(a, "SOAP");

        mvc.perform(as(a, put("/api/templates/" + soap).contentType(MediaType.APPLICATION_JSON)
                        .content(body(templateBody("Hacked", "plan")))))
                .andExpect(status().isConflict());
        mvc.perform(as(a, delete("/api/templates/" + soap))).andExpect(status().isConflict());
    }

    @Test
    void otherDoctorsTemplate_404() throws Exception {
        TestDoctor a = registerDoctor();
        TestDoctor b = registerDoctor();
        long id = createTemplate(a, "Private", "notes");

        mvc.perform(as(b, put("/api/templates/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(body(templateBody("Stolen", "notes")))))
                .andExpect(status().isNotFound());
        mvc.perform(as(b, delete("/api/templates/" + id))).andExpect(status().isNotFound());
        mvc.perform(as(a, get("/api/templates"))).andExpect(jsonPath("$[5].name").value("Private"));
    }

    @Test
    void deleteTemplateUsedByReport_keepsReportIntact() throws Exception {
        TestDoctor a = registerDoctor();
        long encounter = createEncounter(a, createPatient(a, "Maria Santos", "HN-9"), "Persistent cough");
        addTranscript(encounter, "respiratory");
        long template = createTemplate(a, "Mine", "chief_complaint", "plan");
        long reportId = read(generateReport(a, encounter, template)).get("id").asLong();

        mvc.perform(as(a, delete("/api/templates/" + template))).andExpect(status().isNoContent());

        mvc.perform(as(a, get("/api/reports/" + reportId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.templateName").value("Mine"))
                .andExpect(jsonPath("$.fields", hasSize(2)))
                .andExpect(jsonPath("$.values.chief_complaint.text").isNotEmpty());
    }
}
