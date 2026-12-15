package com.carevoice.transcription;

import java.nio.file.Path;

public interface Transcriber {

    TranscriptionResult transcribe(Path audio, String mimeType, String encounterReason);
}
