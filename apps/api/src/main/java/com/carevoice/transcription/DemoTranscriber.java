package com.carevoice.transcription;

import com.carevoice.demo.DemoScenarios;
import com.carevoice.transcript.Utterance;
import java.nio.file.Path;
import java.util.List;

/** Ignores the audio and returns the scripted conversation that fits the visit reason. */
public class DemoTranscriber implements Transcriber {

    private final DemoScenarios scenarios;

    public DemoTranscriber(DemoScenarios scenarios) {
        this.scenarios = scenarios;
    }

    @Override
    public TranscriptionResult transcribe(Path audio, String mimeType, String encounterReason) {
        List<Utterance> utterances = scenarios.pick(encounterReason).utterances();
        double duration = utterances.isEmpty() ? 0 : utterances.get(utterances.size() - 1).end();
        return new TranscriptionResult(utterances, duration);
    }
}
