package com.carevoice.report;

import com.carevoice.report.ReportDtos.CreateReportRequest;
import com.carevoice.report.ReportDtos.EditFieldRequest;
import com.carevoice.report.ReportDtos.ReportResponse;
import com.carevoice.report.ReportDtos.ReportSummary;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class ReportController {

    private final ReportService reports;

    ReportController(ReportService reports) {
        this.reports = reports;
    }

    @PostMapping("/encounters/{encounterId}/reports")
    @ResponseStatus(HttpStatus.CREATED)
    ReportResponse create(@PathVariable long encounterId, @Valid @RequestBody CreateReportRequest req) {
        return reports.toResponse(reports.generate(encounterId, req.templateId()));
    }

    @GetMapping("/reports")
    List<ReportSummary> list(@RequestParam(required = false) ReportStatus status) {
        return reports.list(status);
    }

    @GetMapping("/reports/{id}")
    ReportResponse get(@PathVariable long id) {
        return reports.detail(id);
    }

    @PatchMapping("/reports/{id}/fields/{key}")
    ReportResponse editField(@PathVariable long id, @PathVariable String key,
            @Valid @RequestBody EditFieldRequest req) {
        return reports.editField(id, key, req.text());
    }

    @PostMapping("/reports/{id}/fields/{key}/regenerate")
    ReportResponse regenerateField(@PathVariable long id, @PathVariable String key) {
        return reports.regenerateField(id, key);
    }

    @PostMapping("/reports/{id}/regenerate")
    ReportResponse regenerate(@PathVariable long id) {
        return reports.regenerateAll(id);
    }

    @PostMapping("/reports/{id}/sign")
    ReportResponse sign(@PathVariable long id) {
        return reports.sign(id);
    }
}
