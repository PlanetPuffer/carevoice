package com.carevoice.export;

import com.carevoice.export.ExportDocument.Section;
import com.carevoice.template.TemplateField.Kind;
import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

@Component
class PdfReportExporter implements ReportExporter {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{(\\w+)}}");

    private final String template;

    PdfReportExporter() {
        try (InputStream in = new ClassPathResource("export/report.html").getInputStream()) {
            this.template = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Override
    public ExportFormat format() {
        return ExportFormat.PDF;
    }

    @Override
    public byte[] render(ExportDocument doc) {
        Map<String, String> values = Map.of(
                "template", esc(doc.templateName()),
                "patient", esc(doc.patientName()),
                "dob", esc(doc.dateOfBirthText()),
                "healthNumber", esc(doc.healthNumber()),
                "encounter", esc(doc.encounterText()),
                "reason", esc(doc.reason()),
                "footer", esc(ExportDocument.FOOTER),
                "watermark", doc.signed() ? "" : "<div class=\"watermark\">DRAFT</div>",
                "signature", doc.signed() ? signature(doc) : "",
                "sections", sections(doc.sections()));
        String html = PLACEHOLDER.matcher(template)
                .replaceAll(m -> Matcher.quoteReplacement(values.getOrDefault(m.group(1), "")));
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PdfRendererBuilder builder = new PdfRendererBuilder();
            builder.useFastMode();
            builder.withHtmlContent(html, null);
            builder.toStream(out);
            builder.run();
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static String sections(List<Section> sections) {
        StringBuilder sb = new StringBuilder();
        for (Section section : sections) {
            sb.append("<div class=\"section\"><h2>").append(esc(section.label())).append("</h2>");
            if (section.empty()) {
                sb.append("<p class=\"none\">").append(ExportDocument.NOT_MENTIONED).append("</p>");
            } else if (section.kind() == Kind.LIST) {
                sb.append("<ul>");
                section.lines().forEach(line -> sb.append("<li>").append(esc(line)).append("</li>"));
                sb.append("</ul>");
            } else {
                section.lines().forEach(line -> sb.append("<p>").append(esc(line)).append("</p>"));
            }
            sb.append("</div>");
        }
        return sb.toString();
    }

    private static String signature(ExportDocument doc) {
        return "<div class=\"signature\"><p class=\"who\">Signed by " + esc(doc.signedByName()) + "</p><p class=\"when\">"
                + esc(doc.signedAtText()) + "</p></div>";
    }

    private static String esc(String value) {
        return HtmlUtils.htmlEscape(value == null ? "" : value, "UTF-8");
    }
}
