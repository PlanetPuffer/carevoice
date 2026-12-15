package com.carevoice.audit;

import com.carevoice.auth.CurrentDoctor;
import com.carevoice.report.Report;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class AuditService {

    private final AuditRepository events;
    private final CurrentDoctor current;

    AuditService(AuditRepository events, CurrentDoctor current) {
        this.events = events;
        this.current = current;
    }

    /** Joins the caller's transaction, so an action and its audit entry commit together. */
    public void record(Report report, AuditAction action, String fieldKey, String detail) {
        events.save(new AuditEvent(report.getId(), current.id(), action, fieldKey, detail, Instant.now()));
    }

    /** The caller must have established that the report belongs to the signed-in doctor. */
    public List<AuditEventDto> list(long reportId) {
        return events.findByReport(reportId);
    }
}
