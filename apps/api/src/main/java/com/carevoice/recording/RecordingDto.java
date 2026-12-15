package com.carevoice.recording;

import java.time.Instant;

public record RecordingDto(long id, long encounterId, RecordingStatus status, String error, Double durationSec,
        String mimeType, Instant createdAt, Long transcriptId) {

    public static RecordingDto of(Recording r, Long transcriptId) {
        return new RecordingDto(r.getId(), r.getEncounterId(), r.getStatus(), r.getError(), r.getDurationSec(),
                r.getMimeType(), r.getCreatedAt(), transcriptId);
    }
}
