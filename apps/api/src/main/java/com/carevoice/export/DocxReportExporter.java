package com.carevoice.export;

import com.carevoice.export.ExportDocument.Section;
import com.carevoice.template.TemplateField.Kind;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigInteger;
import org.apache.poi.wp.usermodel.HeaderFooterType;
import org.apache.poi.xwpf.usermodel.Borders;
import org.apache.poi.xwpf.usermodel.ParagraphAlignment;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFFooter;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFRun;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.STBorder;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.STFldCharType;
import org.springframework.stereotype.Component;

@Component
class DocxReportExporter implements ReportExporter {

    private static final String TEAL = "0D9488";
    private static final String GREY = "6B7280";

    @Override
    public ExportFormat format() {
        return ExportFormat.DOCX;
    }

    @Override
    public byte[] render(ExportDocument doc) {
        try (XWPFDocument word = new XWPFDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            header(word);
            if (!doc.signed()) {
                draftHeader(word);
            }
            XWPFParagraph title = word.createParagraph();
            title.setSpacingBefore(240);
            run(title, doc.templateName(), 18, true, false, "111827");
            patientTable(word, doc);
            for (Section section : doc.sections()) {
                XWPFParagraph label = word.createParagraph();
                label.setSpacingBefore(240);
                label.setKeepNext(true);
                run(label, section.label(), 12, true, false, TEAL);
                if (section.empty()) {
                    run(word.createParagraph(), ExportDocument.NOT_MENTIONED, 10, false, true, GREY);
                    continue;
                }
                for (String line : section.lines()) {
                    boolean item = section.kind() == Kind.LIST;
                    XWPFParagraph p = word.createParagraph();
                    if (item) {
                        p.setIndentationLeft(360);
                    }
                    run(p, item ? "• " + line : line, 11, false, false, "111827");
                }
            }
            if (doc.signed()) {
                signature(word, doc);
            }
            footer(word);
            word.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void header(XWPFDocument word) {
        XWPFParagraph brand = word.createParagraph();
        brand.setBorderBottom(Borders.SINGLE);
        run(brand, "CareVoice", 16, true, false, TEAL);
        brand.getCTP().getPPr().getPBdr().getBottom().setColor(TEAL);
        brand.getCTP().getPPr().getPBdr().getBottom().setSz(BigInteger.valueOf(12));
        brand.getCTP().getPPr().getPBdr().getBottom().setVal(STBorder.SINGLE);
    }

    // A page header repeats on every page, which is the closest DOCX gets to the PDF watermark.
    private static void draftHeader(XWPFDocument word) {
        XWPFParagraph p = word.createHeader(HeaderFooterType.DEFAULT).createParagraph();
        p.setAlignment(ParagraphAlignment.CENTER);
        run(p, "DRAFT - not signed", 14, true, false, "9CA3AF");
    }

    private static void patientTable(XWPFDocument word, ExportDocument doc) {
        String[][] rows = {
                {"Patient", doc.patientName()},
                {"Date of birth", doc.dateOfBirthText()},
                {"Health number", doc.healthNumber()},
                {"Encounter", doc.encounterText()},
                {"Reason", doc.reason()}};
        XWPFTable table = word.createTable(rows.length, 2);
        for (int i = 0; i < rows.length; i++) {
            XWPFTableRow row = table.getRow(i);
            XWPFParagraph label = row.getCell(0).getParagraphs().get(0);
            run(label, rows[i][0], 10, true, false, GREY);
            XWPFParagraph value = row.getCell(1).getParagraphs().get(0);
            run(value, rows[i][1], 10, false, false, "111827");
        }
    }

    private static void signature(XWPFDocument word, ExportDocument doc) {
        XWPFParagraph rule = word.createParagraph();
        rule.setSpacingBefore(480);
        rule.setBorderTop(Borders.SINGLE);
        run(rule, "Signed by " + doc.signedByName(), 11, true, false, "111827");
        run(word.createParagraph(), doc.signedAtText(), 10, false, false, GREY);
    }

    private static void footer(XWPFDocument word) {
        XWPFFooter footer = word.createFooter(HeaderFooterType.DEFAULT);
        XWPFParagraph p = footer.createParagraph();
        p.setAlignment(ParagraphAlignment.CENTER);
        run(p, ExportDocument.FOOTER + " · Page ", 8, false, false, GREY);
        XWPFRun page = p.createRun();
        page.setFontSize(8);
        page.setColor(GREY);
        page.getCTR().addNewFldChar().setFldCharType(STFldCharType.BEGIN);
        XWPFRun code = p.createRun();
        code.getCTR().addNewInstrText().setStringValue(" PAGE ");
        XWPFRun end = p.createRun();
        end.getCTR().addNewFldChar().setFldCharType(STFldCharType.END);
    }

    private static void run(XWPFParagraph paragraph, String text, int size, boolean bold, boolean italic,
            String color) {
        XWPFRun run = paragraph.createRun();
        run.setText(text);
        run.setFontSize(size);
        run.setBold(bold);
        run.setItalic(italic);
        run.setColor(color);
    }
}
