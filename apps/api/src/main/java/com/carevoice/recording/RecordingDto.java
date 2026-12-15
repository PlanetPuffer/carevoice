package com.carevoice.recording;

import java.time.Instant;

public record RecordingDto(long id, long encounterId, Status status, String error, Double durationSec,
        String mimeType, Instant createdAt, Long transcriptId) {

    public enum Status {
        PROCESSING, READY, FAILED
    }
}
