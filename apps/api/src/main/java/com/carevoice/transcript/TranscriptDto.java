package com.carevoice.transcript;

import java.time.Instant;
import java.util.List;

public record TranscriptDto(long id, Long recordingId, long encounterId, List<Utterance> utterances,
        Instant createdAt) {

    public static TranscriptDto of(Transcript t) {
        return new TranscriptDto(t.getId(), t.getRecordingId(), t.getEncounterId(), t.getUtterances(),
                t.getCreatedAt());
    }
}
