package com.carevoice.transcription;

import com.carevoice.recording.RecordingRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** A restart kills in-flight jobs; their recordings would otherwise stay PROCESSING forever. */
@Component
class InterruptedRecordings implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(InterruptedRecordings.class);

    private final RecordingRepository recordings;

    InterruptedRecordings(RecordingRepository recordings) {
        this.recordings = recordings;
    }

    @Override
    public void run(ApplicationArguments args) {
        int failed = recordings.failInterrupted("Interrupted; retry");
        if (failed > 0) {
            log.warn("Marked {} interrupted recordings as failed", failed);
        }
    }
}
