package com.carevoice.ai;

import com.carevoice.transcript.Utterance;
import java.util.List;

public record TranscriptInput(long transcriptId, List<Utterance> utterances) {}
