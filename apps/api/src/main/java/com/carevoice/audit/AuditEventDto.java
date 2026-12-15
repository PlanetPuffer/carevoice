package com.carevoice.audit;

import java.time.Instant;

public record AuditEventDto(long id, AuditAction action, String fieldKey, String detail, String doctorName,
        Instant at) {}
