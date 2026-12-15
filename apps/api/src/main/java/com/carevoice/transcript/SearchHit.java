package com.carevoice.transcript;

import java.time.Instant;

public record SearchHit(long transcriptId, long encounterId, Instant encounterStartedAt, int utteranceIndex,
        Speaker speaker, String snippet) {}
