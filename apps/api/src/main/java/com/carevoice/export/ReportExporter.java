package com.carevoice.export;

public interface ReportExporter {

    ExportFormat format();

    byte[] render(ExportDocument document);
}
