package com.carevoice.template;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.carevoice.common.PayloadTooLargeException;
import com.carevoice.common.UnprocessableException;
import com.carevoice.common.UnsupportedMediaException;
import com.carevoice.support.TemplateFixtures;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.util.unit.DataSize;

class DocumentTextReaderTest {

    private final DocumentTextReader reader = new DocumentTextReader(DataSize.ofKilobytes(64));

    private static MockMultipartFile file(String name, String type, byte[] bytes) {
        return new MockMultipartFile("file", name, type, bytes);
    }

    @Test
    void read_docx_pdf_txt_returnText() {
        String docx = reader.read(file("intake-form.docx", TemplateFixtures.DOCX_TYPE, TemplateFixtures.intakeFormDocx()));
        String pdf = reader.read(file("consult-note.pdf", "application/pdf", TemplateFixtures.consultNotePdf()));
        String txt = reader.read(file("progress-note.txt", "text/plain", TemplateFixtures.progressNoteTxt()));

        assertThat(docx).contains("Presenting Complaint:", "Write here.");
        assertThat(pdf).contains("Reason for Visit:", "Plan:");
        assertThat(txt).contains("Reason for Visit:", "HISTORY");
    }

    @Test
    void read_scannedPdf_422NoText() {
        assertThatThrownBy(() -> reader.read(file("scanned.pdf", "application/pdf", TemplateFixtures.scannedPdf())))
                .isInstanceOf(UnprocessableException.class)
                .hasMessage("No text found; is this a scanned image?");
    }

    @Test
    void read_unsupported_415() {
        assertThatThrownBy(() -> reader.read(file("photo.png", "image/png", new byte[] {1, 2, 3})))
                .isInstanceOf(UnsupportedMediaException.class);
        assertThatThrownBy(() -> reader.read(file("old.doc", "application/msword", new byte[] {1, 2, 3})))
                .isInstanceOf(UnsupportedMediaException.class);
        assertThatThrownBy(() -> reader.read(file("note.pdf", "text/plain", new byte[] {1, 2, 3})))
                .isInstanceOf(UnsupportedMediaException.class);
    }

    @Test
    void read_extensionStandsInForGenericContentType() {
        String text = reader.read(file("form.docx", "application/octet-stream", TemplateFixtures.intakeFormDocx()));

        assertThat(text).contains("Medications:");
    }

    @Test
    void read_emptyDamagedAndOversized() {
        assertThatThrownBy(() -> reader.read(file("empty.txt", "text/plain", new byte[0])))
                .isInstanceOf(UnprocessableException.class).hasMessage("The file is empty");
        assertThatThrownBy(() -> reader.read(file("bad.docx", TemplateFixtures.DOCX_TYPE, new byte[] {1, 2, 3})))
                .isInstanceOf(UnprocessableException.class);
        assertThatThrownBy(() -> reader.read(file("bad.pdf", "application/pdf", new byte[] {1, 2, 3})))
                .isInstanceOf(UnprocessableException.class);
        assertThatThrownBy(() -> reader.read(file("big.txt", "text/plain", new byte[70 * 1024])))
                .isInstanceOf(PayloadTooLargeException.class);
    }
}
