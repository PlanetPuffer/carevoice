package com.carevoice.template;

import com.carevoice.common.PayloadTooLargeException;
import com.carevoice.common.UnprocessableException;
import com.carevoice.common.UnsupportedMediaException;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.xwpf.usermodel.IBodyElement;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.unit.DataSize;
import org.springframework.web.multipart.MultipartFile;

@Component
public class DocumentTextReader {

    private enum Kind { DOCX, PDF, TXT }

    private static final Map<String, Kind> BY_TYPE = Map.of(
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document", Kind.DOCX,
            "application/pdf", Kind.PDF,
            "text/plain", Kind.TXT);
    private static final Map<String, Kind> BY_EXTENSION = Map.of("docx", Kind.DOCX, "pdf", Kind.PDF, "txt", Kind.TXT);

    private final long maxBytes;

    DocumentTextReader(@Value("${carevoice.template.max-size:5MB}") DataSize maxSize) {
        this.maxBytes = maxSize.toBytes();
    }

    public String read(MultipartFile file) {
        Kind kind = kindOf(file);
        if (file.isEmpty()) {
            throw new UnprocessableException("The file is empty");
        }
        if (file.getSize() > maxBytes) {
            throw new PayloadTooLargeException(
                    "The file is larger than " + DataSize.ofBytes(maxBytes).toMegabytes() + " MB");
        }
        String text;
        try (InputStream in = file.getInputStream()) {
            byte[] bytes = in.readAllBytes();
            text = switch (kind) {
                case DOCX -> docx(bytes);
                case PDF -> pdf(bytes);
                case TXT -> txt(bytes);
            };
        } catch (IOException | RuntimeException e) {
            throw new UnprocessableException("The file could not be read; is it damaged or password protected?");
        }
        if (text.isBlank()) {
            throw new UnprocessableException(kind == Kind.PDF
                    ? "No text found; is this a scanned image?"
                    : "No text found in the file");
        }
        return text;
    }

    private static Kind kindOf(MultipartFile file) {
        String type = file.getContentType() == null ? "" : file.getContentType().split(";")[0].trim().toLowerCase(Locale.ROOT);
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        int dot = name.lastIndexOf('.');
        Kind byExtension = dot < 0 ? null : BY_EXTENSION.get(name.substring(dot + 1).toLowerCase(Locale.ROOT));
        Kind byType = BY_TYPE.get(type);
        // Browsers send application/octet-stream for some Word files, so the extension can stand in.
        Kind kind = byType != null ? byType : byExtension;
        if (kind == null || byExtension != null && byExtension != kind) {
            throw new UnsupportedMediaException("Unsupported file type; use docx, pdf or txt");
        }
        return kind;
    }

    private static String txt(byte[] bytes) throws IOException {
        String text = new String(bytes, StandardCharsets.UTF_8);
        if (text.indexOf('\0') >= 0) {
            throw new IOException("Binary content");
        }
        return text.startsWith("﻿") ? text.substring(1) : text;
    }

    private static String pdf(byte[] bytes) throws IOException {
        try (PDDocument document = Loader.loadPDF(bytes)) {
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            return stripper.getText(document);
        }
    }

    // Word headings get a trailing colon so they read as labels for the extractors.
    private static String docx(byte[] bytes) throws IOException {
        List<String> lines = new ArrayList<>();
        try (XWPFDocument document = new XWPFDocument(new ByteArrayInputStream(bytes))) {
            for (IBodyElement element : document.getBodyElements()) {
                if (element instanceof XWPFParagraph paragraph) {
                    String text = paragraph.getText().strip();
                    if (!text.isEmpty()) {
                        lines.add(isHeading(paragraph) && !text.endsWith(":") ? text + ":" : text);
                    }
                } else if (element instanceof XWPFTable table) {
                    for (XWPFTableRow row : table.getRows()) {
                        String cells = row.getTableCells().stream().map(c -> c.getText().strip())
                                .filter(c -> !c.isEmpty()).collect(Collectors.joining(" | "));
                        if (!cells.isEmpty()) {
                            lines.add(cells);
                        }
                    }
                }
            }
        }
        return String.join("\n", lines);
    }

    private static boolean isHeading(XWPFParagraph paragraph) {
        String style = paragraph.getStyle();
        return style != null && style.toLowerCase(Locale.ROOT).startsWith("heading");
    }
}
