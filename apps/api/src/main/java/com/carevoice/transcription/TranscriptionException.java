package com.carevoice.transcription;

/** The message is shown to the doctor on the failed recording, so it must be safe to display. */
public class TranscriptionException extends RuntimeException {

    public TranscriptionException(String message) {
        super(message);
    }

    public TranscriptionException(String message, Throwable cause) {
        super(message, cause);
    }
}
