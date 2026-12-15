package com.carevoice.transcription;

import com.carevoice.transcript.Utterance;
import java.util.List;

public record TranscriptionResult(List<Utterance> utterances, Double durationSec) {}
