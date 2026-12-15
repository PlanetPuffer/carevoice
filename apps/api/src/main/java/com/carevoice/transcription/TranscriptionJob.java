package com.carevoice.transcription;

import com.carevoice.encounter.EncounterRepository;
import com.carevoice.recording.AudioStorage;
import com.carevoice.recording.Recording;
import com.carevoice.recording.RecordingRepository;
import com.carevoice.recording.RecordingStatus;
import com.carevoice.transcript.Transcript;
import com.carevoice.transcript.TranscriptRepository;
import jakarta.annotation.PreDestroy;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class TranscriptionJob {

    private static final Logger log = LoggerFactory.getLogger(TranscriptionJob.class);

    private final RecordingRepository recordings;
    private final TranscriptRepository transcripts;
    private final EncounterRepository encounters;
    private final AudioStorage storage;
    private final Transcriber transcriber;
    private final Executor executor;
    // The audio call can take minutes, so database work happens in short transactions around it.
    private final TransactionTemplate tx;

    @Autowired
    TranscriptionJob(RecordingRepository recordings, TranscriptRepository transcripts, EncounterRepository encounters,
            AudioStorage storage, Transcriber transcriber, PlatformTransactionManager txManager) {
        // Not a bean: any Executor bean would switch off Boot's default applicationTaskExecutor.
        // Rejecting beats queueing without limit; the recording is marked failed and the doctor can retry.
        this(recordings, transcripts, encounters, storage, transcriber, txManager,
                new ThreadPoolExecutor(2, 2, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(50),
                        Thread.ofPlatform().name("transcription-", 1).factory(),
                        new ThreadPoolExecutor.AbortPolicy()));
    }

    TranscriptionJob(RecordingRepository recordings, TranscriptRepository transcripts, EncounterRepository encounters,
            AudioStorage storage, Transcriber transcriber, PlatformTransactionManager txManager, Executor executor) {
        this.recordings = recordings;
        this.transcripts = transcripts;
        this.encounters = encounters;
        this.storage = storage;
        this.transcriber = transcriber;
        this.executor = executor;
        this.tx = new TransactionTemplate(txManager);
        this.tx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @PreDestroy
    void shutdown() {
        if (executor instanceof ExecutorService service) {
            service.shutdown();
        }
    }

    /** Queues the recording for transcription; call after the transaction that wrote it has committed. */
    public void start(long recordingId) {
        try {
            executor.execute(() -> process(recordingId));
        } catch (RejectedExecutionException e) {
            fail(recordingId, "Too many recordings are being processed; retry in a moment");
        }
    }

    void process(long recordingId) {
        try {
            Recording recording = recordings.findById(recordingId).orElse(null);
            if (recording == null || recording.getStatus() != RecordingStatus.PROCESSING) {
                return;
            }
            String reason = encounters.findById(recording.getEncounterId()).map(e -> e.getReason()).orElse("");
            TranscriptionResult result = transcriber.transcribe(storage.resolve(recording.getStoragePath()),
                    recording.getMimeType(), reason);
            tx.executeWithoutResult(status -> {
                Recording fresh = recordings.findById(recordingId).orElseThrow();
                fresh.markReady(result.durationSec());
                recordings.save(fresh);
                transcripts.save(new Transcript(recordingId, fresh.getEncounterId(), result.utterances()));
            });
        } catch (TranscriptionException e) {
            log.warn("Transcription of recording {} failed: {}", recordingId, e.getMessage());
            fail(recordingId, e.getMessage());
        } catch (Exception e) {
            log.error("Transcription of recording {} failed", recordingId, e);
            fail(recordingId, "Transcription failed; try again");
        }
    }

    private void fail(long recordingId, String message) {
        tx.executeWithoutResult(status -> recordings.findById(recordingId).ifPresent(r -> {
            r.markFailed(message);
            recordings.save(r);
        }));
    }
}
