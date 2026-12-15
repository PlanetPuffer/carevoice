package com.carevoice.report;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.ai.ReportFiller;
import com.carevoice.ai.TranscriptInput;
import com.carevoice.common.UpstreamException;
import com.carevoice.support.IntegrationTest;
import com.carevoice.template.TemplateField;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.ResultActions;

class ReportLifecycleTest extends IntegrationTest {

    @MockitoSpyBean ReportFiller filler;

    private record Draft(TestDoctor doctor, long encounter, long id) {}

    private Draft draft() throws Exception {
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, "Maria Santos", "HN-1"), "Persistent cough");
        addTranscript(encounter, "respiratory");
        long template = createTemplate(doctor, "Cough clinic", "chief_complaint", "plan", "zebra_quantum");
        long id = read(generateReport(doctor, encounter, template)).get("id").asLong();
        return new Draft(doctor, encounter, id);
    }

    private ResultActions edit(Draft d, String key, String text) throws Exception {
        return mvc.perform(as(d.doctor(), patch("/api/reports/" + d.id() + "/fields/" + key)
                .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("text", text)))));
    }

    private ResultActions act(Draft d, String path) throws Exception {
        return mvc.perform(as(d.doctor(), post("/api/reports/" + d.id() + path)));
    }

    private JsonNode report(Draft d) throws Exception {
        return read(mvc.perform(as(d.doctor(), get("/api/reports/" + d.id()))).andReturn());
    }

    private JsonNode audit(Draft d) throws Exception {
        return read(mvc.perform(as(d.doctor(), get("/api/reports/" + d.id() + "/audit")))
                .andExpect(status().isOk()).andReturn());
    }

    @Test
    void patchField_setsTextEditedTrueKeepsEvidence() throws Exception {
        Draft d = draft();
        JsonNode before = report(d).at("/values/chief_complaint");

        edit(d, "chief_complaint", "  Cough for two weeks, worse at night.  ").andExpect(status().isOk())
                .andExpect(jsonPath("$.values.chief_complaint.text").value("Cough for two weeks, worse at night."))
                .andExpect(jsonPath("$.values.chief_complaint.edited").value(true))
                .andExpect(jsonPath("$.values.chief_complaint.notMentioned").value(false))
                .andExpect(jsonPath("$.values.plan.edited").value(false));

        JsonNode after = report(d).at("/values/chief_complaint");
        assertThat(after.get("evidence")).isEqualTo(before.get("evidence"));
        assertThat(after.get("evidence")).isNotEmpty();
    }

    @Test
    void patchField_textOnANotMentionedFieldIsUncitedButKept() throws Exception {
        Draft d = draft();

        edit(d, "zebra_quantum", "Added by the doctor").andExpect(status().isOk())
                .andExpect(jsonPath("$.values.zebra_quantum.text").value("Added by the doctor"))
                .andExpect(jsonPath("$.values.zebra_quantum.notMentioned").value(false))
                .andExpect(jsonPath("$.values.zebra_quantum.evidence.length()").value(0));
    }

    @Test
    void patchField_blankText_marksFieldNotMentioned() throws Exception {
        Draft d = draft();

        edit(d, "chief_complaint", "   ").andExpect(status().isOk())
                .andExpect(jsonPath("$.values.chief_complaint.notMentioned").value(true))
                .andExpect(jsonPath("$.values.chief_complaint.edited").value(true))
                .andExpect(jsonPath("$.values.chief_complaint.evidence.length()").value(0));
    }

    @Test
    void patchField_unknownKey_404() throws Exception {
        Draft d = draft();

        edit(d, "nope", "x").andExpect(status().isNotFound());
        mvc.perform(as(d.doctor(), patch("/api/reports/" + d.id() + "/fields/plan")
                        .contentType(MediaType.APPLICATION_JSON).content("{}")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void regenerateField_onlyThatFieldChanges_editedFalse() throws Exception {
        Draft d = draft();
        String original = report(d).at("/values/chief_complaint/text").asText();
        edit(d, "chief_complaint", "Typed over").andExpect(status().isOk());
        edit(d, "plan", "My own plan").andExpect(status().isOk());

        act(d, "/fields/chief_complaint/regenerate").andExpect(status().isOk())
                .andExpect(jsonPath("$.values.chief_complaint.text").value(original))
                .andExpect(jsonPath("$.values.chief_complaint.edited").value(false))
                .andExpect(jsonPath("$.values.plan.text").value("My own plan"))
                .andExpect(jsonPath("$.values.plan.edited").value(true));
        act(d, "/fields/nope/regenerate").andExpect(status().isNotFound());
    }

    @Test
    void regenerateAll_preservesNothingButAudits() throws Exception {
        Draft d = draft();
        JsonNode original = report(d);
        edit(d, "chief_complaint", "Typed over").andExpect(status().isOk());
        edit(d, "plan", "My own plan").andExpect(status().isOk());
        Thread.sleep(20);
        addTranscript(d.encounter(), "chest-pain");
        assertThat(report(d).get("hasNewerRecordings").asBoolean()).isTrue();

        act(d, "/regenerate").andExpect(status().isOk());

        JsonNode after = report(d);
        assertThat(after.get("hasNewerRecordings").asBoolean()).isFalse();
        assertThat(after.at("/values/chief_complaint/edited").asBoolean()).isFalse();
        assertThat(after.at("/values/plan/edited").asBoolean()).isFalse();
        assertThat(after.at("/values/plan/text").asText()).isNotEqualTo("My own plan");
        assertThat(after.get("fields")).isEqualTo(original.get("fields"));
        assertThat(audit(d).findValuesAsText("action")).endsWith("REGENERATED");
    }

    @Test
    @SuppressWarnings("unchecked")
    void regenerate_usesAllReadyTranscriptsOfEncounter() throws Exception {
        Draft d = draft();
        long second = addTranscript(d.encounter(), "chest-pain");
        clearInvocations(filler);

        act(d, "/fields/plan/regenerate").andExpect(status().isOk());
        act(d, "/regenerate").andExpect(status().isOk());

        ArgumentCaptor<List<TemplateField>> fields = ArgumentCaptor.forClass(List.class);
        ArgumentCaptor<List<TranscriptInput>> inputs = ArgumentCaptor.forClass(List.class);
        verify(filler, times(2)).fill(fields.capture(), inputs.capture(), anyBoolean());
        assertThat(fields.getAllValues().get(0)).extracting(TemplateField::key).containsExactly("plan");
        assertThat(fields.getAllValues().get(1)).extracting(TemplateField::key)
                .containsExactly("chief_complaint", "plan", "zebra_quantum");
        for (List<TranscriptInput> input : inputs.getAllValues()) {
            assertThat(input).hasSize(2).extracting(TranscriptInput::transcriptId).contains(second);
        }
    }

    @Test
    void regenerate_providerFailure_502AndNothingChanges() throws Exception {
        Draft d = draft();
        JsonNode before = report(d);
        doThrow(new UpstreamException("The AI service could not complete the request; try again", null))
                .when(filler).fill(any(), any(), anyBoolean());

        act(d, "/fields/plan/regenerate").andExpect(status().isBadGateway());
        act(d, "/regenerate").andExpect(status().isBadGateway());

        assertThat(report(d)).isEqualTo(before);
        assertThat(audit(d).findValuesAsText("action")).containsExactly("CREATED");
    }

    @Test
    void sign_setsSignedAtAndSigner() throws Exception {
        Draft d = draft();

        act(d, "/sign").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SIGNED"))
                .andExpect(jsonPath("$.signedAt").isNotEmpty())
                .andExpect(jsonPath("$.signedBy.id").value(d.doctor().id()))
                .andExpect(jsonPath("$.signedBy.email").value(d.doctor().email()));
        assertThat(report(d).get("status").asText()).isEqualTo("SIGNED");
    }

    @Test
    void signTwice_409() throws Exception {
        Draft d = draft();
        act(d, "/sign").andExpect(status().isOk());
        String signedAt = report(d).get("signedAt").asText();

        act(d, "/sign").andExpect(status().isConflict());

        assertThat(report(d).get("signedAt").asText()).isEqualTo(signedAt);
        assertThat(audit(d).findValuesAsText("action")).containsExactly("CREATED", "SIGNED");
    }

    @Test
    void afterSign_patch_regenerateField_regenerateAll_all409_andValuesUnchanged() throws Exception {
        Draft d = draft();
        edit(d, "plan", "Final plan").andExpect(status().isOk());
        act(d, "/sign").andExpect(status().isOk());
        JsonNode signed = report(d);
        int events = audit(d).size();

        edit(d, "plan", "Sneaky change").andExpect(status().isConflict());
        edit(d, "nope", "x").andExpect(status().isConflict());
        act(d, "/fields/plan/regenerate").andExpect(status().isConflict());
        act(d, "/regenerate").andExpect(status().isConflict());

        assertThat(report(d)).isEqualTo(signed);
        assertThat(audit(d)).hasSize(events);
    }

    @Test
    void audit_recordsEachActionInOrderWithDoctorName() throws Exception {
        Draft d = draft();
        edit(d, "plan", "Edited plan").andExpect(status().isOk());
        act(d, "/fields/plan/regenerate").andExpect(status().isOk());
        act(d, "/regenerate").andExpect(status().isOk());
        act(d, "/sign").andExpect(status().isOk());

        JsonNode events = audit(d);

        assertThat(events.findValuesAsText("action")).containsExactly(
                "CREATED", "FIELD_EDITED", "FIELD_REGENERATED", "REGENERATED", "SIGNED");
        assertThat(events.get(1).get("fieldKey").asText()).isEqualTo("plan");
        assertThat(events.get(2).get("fieldKey").asText()).isEqualTo("plan");
        assertThat(events.get(0).get("fieldKey").isNull()).isTrue();
        assertThat(events.findValuesAsText("doctorName")).containsOnly("Dr. Test");
        assertThat(events.get(0).get("at").asText()).isNotBlank();
    }
}
