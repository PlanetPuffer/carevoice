package com.carevoice.export;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.xwpf.extractor.XWPFWordExtractor;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;

class ReportExportTest extends IntegrationTest {

    private record Draft(TestDoctor doctor, long id) {}

    private Draft draft(String patientName) throws Exception {
        TestDoctor doctor = registerDoctor();
        long encounter = createEncounter(doctor, createPatient(doctor, patientName, "HN-9"), "Persistent cough");
        addTranscript(encounter, "respiratory");
        long template = createTemplate(doctor, "Cough clinic", "chief_complaint", "plan", "zebra_quantum");
        return new Draft(doctor, read(generateReport(doctor, encounter, template)).get("id").asLong());
    }

    private MockHttpServletResponse export(Draft d, String format) throws Exception {
        return mvc.perform(as(d.doctor(), get("/api/reports/" + d.id() + "/export?format=" + format)))
                .andExpect(status().isOk()).andReturn().getResponse();
    }

    private static String pdfText(byte[] bytes) {
        try (PDDocument pdf = Loader.loadPDF(bytes)) {
            return new PDFTextStripper().getText(pdf);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static String docxText(byte[] bytes) {
        try (XWPFDocument doc = new XWPFDocument(new ByteArrayInputStream(bytes));
                XWPFWordExtractor extractor = new XWPFWordExtractor(doc)) {
            return extractor.getText();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private void sign(Draft d) throws Exception {
        mvc.perform(as(d.doctor(), post("/api/reports/" + d.id() + "/sign"))).andExpect(status().isOk());
    }

    @Test
    void pdf_containsPatientNameTemplateNameAndEveryLabel() throws Exception {
        Draft d = draft("Maria Santos");

        MockHttpServletResponse res = export(d, "pdf");

        assertThat(res.getContentType()).isEqualTo("application/pdf");
        String text = pdfText(res.getContentAsByteArray());
        assertThat(text).contains("Maria Santos", "Cough clinic", "chief complaint", "plan", "zebra quantum",
                "HN-9", "Persistent cough", "12 Apr 1980", "Not mentioned",
                "Generated with CareVoice — demo software, not for clinical use", "Page 1 of 1");
    }

    @Test
    void docx_containsSameContent() throws Exception {
        Draft d = draft("Maria Santos");

        MockHttpServletResponse res = export(d, "docx");

        assertThat(res.getContentType()).isEqualTo(ExportFormat.DOCX.contentType());
        String text = docxText(res.getContentAsByteArray());
        assertThat(text).contains("Maria Santos", "Cough clinic", "chief complaint", "plan", "zebra quantum",
                "HN-9", "Persistent cough", "12 Apr 1980", "Not mentioned",
                "Generated with CareVoice — demo software, not for clinical use");
    }

    @Test
    void export_valuesAreTheEditedOnes() throws Exception {
        Draft d = draft("Maria Santos");
        mvc.perform(as(d.doctor(), patch("/api/reports/" + d.id() + "/fields/plan")
                .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("text", "- Rest\n- Fluids")))))
                .andExpect(status().isOk());

        assertThat(pdfText(export(d, "pdf").getContentAsByteArray())).contains("Rest", "Fluids");
        assertThat(docxText(export(d, "docx").getContentAsByteArray())).contains("Rest", "Fluids");
    }

    @Test
    void export_draft_hasDraftWatermark_signed_hasSignatureBlock() throws Exception {
        Draft d = draft("Maria Santos");

        assertThat(pdfText(export(d, "pdf").getContentAsByteArray())).contains("DRAFT").doesNotContain("Signed by");
        assertThat(docxText(export(d, "docx").getContentAsByteArray())).contains("DRAFT").doesNotContain("Signed by");

        sign(d);

        String pdf = pdfText(export(d, "pdf").getContentAsByteArray());
        String docx = docxText(export(d, "docx").getContentAsByteArray());
        assertThat(pdf).doesNotContain("DRAFT").contains("Signed by Dr. Test", "UTC");
        assertThat(docx).doesNotContain("DRAFT").contains("Signed by Dr. Test", "UTC");
    }

    @Test
    void export_recordsExportedAudit() throws Exception {
        Draft d = draft("Maria Santos");

        export(d, "pdf");
        export(d, "docx");

        var events = read(mvc.perform(as(d.doctor(), get("/api/reports/" + d.id() + "/audit"))).andReturn());
        assertThat(events.findValuesAsText("action")).containsExactly("CREATED", "EXPORTED", "EXPORTED");
        assertThat(events.get(1).get("detail").asText()).isEqualTo("pdf");
        assertThat(events.get(2).get("detail").asText()).isEqualTo("docx");
    }

    @Test
    void contentDisposition_filenameIsSafe() throws Exception {
        Draft d = draft("Renée O'Brien-Nuñez \"Ren\"");
        String date = LocalDate.now(ZoneOffset.UTC).toString();

        String disposition = export(d, "pdf").getHeader("Content-Disposition");

        assertThat(disposition).isEqualTo(
                "attachment; filename=\"carevoice-renee-o-brien-nunez-ren-cough-clinic-" + date + ".pdf\"");
        assertThat(export(d, "docx").getHeader("Content-Disposition")).endsWith(date + ".docx\"");
    }

    @Test
    void export_namesThatCannotBeRenderedStillExport() throws Exception {
        Draft d = draft("李雷 <b>&</b>");

        MockHttpServletResponse res = export(d, "pdf");

        assertThat(res.getHeader("Content-Disposition")).contains("carevoice-b-b-cough-clinic-");
        assertThat(pdfText(res.getContentAsByteArray())).contains("<b>&</b>");
        assertThat(docxText(export(d, "docx").getContentAsByteArray())).contains("<b>&</b>");
    }

    @Test
    void export_badFormat_400() throws Exception {
        Draft d = draft("Maria Santos");

        mvc.perform(as(d.doctor(), get("/api/reports/" + d.id() + "/export?format=rtf")))
                .andExpect(status().isBadRequest());
        mvc.perform(as(d.doctor(), get("/api/reports/" + d.id() + "/export"))).andExpect(status().isBadRequest());
    }

    @Test
    void export_controlCharactersInTextAreDropped() throws Exception {
        Draft d = draft("Maria Santos");
        mvc.perform(as(d.doctor(), patch("/api/reports/" + d.id() + "/fields/plan")
                .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("text", "a\u000bb\u0001c")))))
                .andExpect(status().isOk());

        assertThat(pdfText(export(d, "pdf").getContentAsByteArray())).contains("abc");
        assertThat(docxText(export(d, "docx").getContentAsByteArray())).contains("abc");
    }
}
