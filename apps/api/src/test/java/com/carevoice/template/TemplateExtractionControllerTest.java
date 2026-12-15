package com.carevoice.template;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import com.carevoice.support.TemplateFixtures;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.ResultActions;

class TemplateExtractionControllerTest extends IntegrationTest {

    private ResultActions extract(TestDoctor doctor, String name, String type, byte[] bytes) throws Exception {
        return mvc.perform(as(doctor, multipart("/api/templates/extract").file(new MockMultipartFile("file", name, type, bytes))));
    }

    @Test
    void extractEndpoint_doesNotPersist() throws Exception {
        TestDoctor doctor = registerDoctor();
        int before = read(mvc.perform(as(doctor, get("/api/templates"))).andReturn()).size();

        extract(doctor, "progress-note.txt", "text/plain", TemplateFixtures.progressNoteTxt())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("progress note"))
                .andExpect(jsonPath("$.fields.length()").value(5))
                .andExpect(jsonPath("$.fields[0].key").value("reason_for_visit"))
                .andExpect(jsonPath("$.fields[0].kind").value("TEXT"));

        int after = read(mvc.perform(as(doctor, get("/api/templates"))).andReturn()).size();
        assertThat(after).isEqualTo(before);
    }

    @Test
    void extract_wordDocumentUsesHeadingStyles() throws Exception {
        extract(registerDoctor(), "intake-form.docx", TemplateFixtures.DOCX_TYPE, TemplateFixtures.intakeFormDocx())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fields[*].label").value(
                        org.hamcrest.Matchers.contains("Presenting Complaint", "Medications", "Social History")));
    }

    @Test
    void extract_rejectsWhatItCannotReadWithProblemDetails() throws Exception {
        TestDoctor doctor = registerDoctor();

        extract(doctor, "scanned.pdf", "application/pdf", TemplateFixtures.scannedPdf())
                .andExpect(status().isUnprocessableEntity())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value("No text found; is this a scanned image?"));
        extract(doctor, "photo.png", "image/png", new byte[] {1, 2, 3}).andExpect(status().isUnsupportedMediaType());
        extract(doctor, "empty.txt", "text/plain", new byte[0]).andExpect(status().isUnprocessableEntity());
        extract(doctor, "prose.txt", "text/plain", TemplateFixtures.text("Just one paragraph."))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value("No sections were found in the document"));
    }

    @Test
    void extract_requiresSignIn() throws Exception {
        mvc.perform(multipart("/api/templates/extract").file(
                        new MockMultipartFile("file", "a.txt", "text/plain", TemplateFixtures.progressNoteTxt())))
                .andExpect(status().isUnauthorized());
    }
}
