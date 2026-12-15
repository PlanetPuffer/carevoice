package com.carevoice.audit;

import com.carevoice.report.ReportService;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reports/{reportId}/audit")
class AuditController {

    private final ReportService reports;
    private final AuditService audit;

    AuditController(ReportService reports, AuditService audit) {
        this.reports = reports;
        this.audit = audit;
    }

    @GetMapping
    List<AuditEventDto> list(@PathVariable long reportId) {
        reports.requireOwned(reportId);
        return audit.list(reportId);
    }
}
