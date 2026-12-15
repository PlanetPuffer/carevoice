package com.carevoice.recording;

import com.carevoice.auth.CurrentDoctor;
import com.carevoice.common.ConflictException;
import com.carevoice.common.NotFoundException;
import com.carevoice.common.PayloadTooLargeException;
import com.carevoice.common.UnprocessableException;
import com.carevoice.common.UnsupportedMediaException;
import com.carevoice.encounter.Encounter;
import com.carevoice.encounter.EncounterService;
import com.carevoice.transcript.TranscriptRepository;
import com.carevoice.transcription.TranscriptionJob;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.unit.DataSize;
import org.springframework.web.multipart.MultipartFile;

@Service
public class RecordingService {

    private static final Map<String, String> EXTENSION_BY_TYPE = Map.of(
            "audio/webm", "webm",
            "audio/ogg", "ogg",
            "audio/mpeg", "mp3",
            "audio/wav", "wav",
            "audio/x-wav", "wav",
            "audio/mp4", "mp4",
            "audio/x-m4a", "m4a");
    private static final Set<String> EXTENSIONS = Set.copyOf(EXTENSION_BY_TYPE.values());

    private static final int MAX_FILENAME = 255;

    private final RecordingRepository recordings;
    private final TranscriptRepository transcripts;
    private final EncounterService encounters;
    private final AudioStorage storage;
    private final TranscriptionJob job;
    private final CurrentDoctor current;
    private final long maxBytes;

    RecordingService(RecordingRepository recordings, TranscriptRepository transcripts, EncounterService encounters,
            AudioStorage storage, TranscriptionJob job, CurrentDoctor current,
            @Value("${carevoice.recording.max-size:100MB}") DataSize maxSize) {
        this.recordings = recordings;
        this.transcripts = transcripts;
        this.encounters = encounters;
        this.storage = storage;
        this.job = job;
        this.current = current;
        this.maxBytes = maxSize.toBytes();
    }

    /** Missing and other doctors' recordings are indistinguishable on purpose. */
    @Transactional(readOnly = true)
    public Recording requireOwned(long recordingId) {
        return recordings.findByIdAndDoctorId(recordingId, current.id())
                .orElseThrow(() -> new NotFoundException("Recording not found"));
    }

    @Transactional
    public RecordingDto upload(long encounterId, MultipartFile file) {
        Encounter encounter = encounters.requireOwned(encounterId);
        String mimeType = baseType(file.getContentType());
        String extension = extensionFor(mimeType, file.getOriginalFilename());
        if (file.isEmpty()) {
            throw new UnprocessableException("The audio file is empty");
        }
        if (file.getSize() > maxBytes) {
            throw new PayloadTooLargeException(
                    "The audio file is larger than " + DataSize.ofBytes(maxBytes).toMegabytes() + " MB");
        }
        String stored;
        try (InputStream in = file.getInputStream()) {
            stored = storage.store(encounter.getDoctorId(), extension, in);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        deleteIfRolledBack(stored);
        String filename = displayName(file.getOriginalFilename(), extension);
        Recording saved = recordings.save(
                new Recording(encounter.getDoctorId(), encounterId, mimeType, filename, stored));
        startAfterCommit(saved.getId());
        return RecordingDto.of(saved, null);
    }

    @Transactional
    public RecordingDto retry(long recordingId) {
        Recording recording = requireOwned(recordingId);
        if (recording.getStatus() != RecordingStatus.FAILED) {
            throw new ConflictException("Only a failed recording can be retried");
        }
        recording.restart();
        recordings.save(recording);
        startAfterCommit(recording.getId());
        return RecordingDto.of(recording, null);
    }

    @Transactional(readOnly = true)
    public RecordingDto detail(long recordingId) {
        Recording recording = requireOwned(recordingId);
        Long transcriptId = transcripts.findByRecordingId(recording.getId()).map(t -> t.getId()).orElse(null);
        return RecordingDto.of(recording, transcriptId);
    }

    @Transactional(readOnly = true)
    public Path audioFile(Recording recording) {
        Path file = storage.resolve(recording.getStoragePath());
        if (!Files.isReadable(file)) {
            throw new NotFoundException("The audio file is no longer available");
        }
        return file;
    }

    // The job reads the row it is handed, so it must only start once this transaction is visible.
    private void startAfterCommit(long recordingId) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                job.start(recordingId);
            }
        });
    }

    private void deleteIfRolledBack(String stored) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_ROLLED_BACK) {
                    storage.delete(stored);
                }
            }
        });
    }

    // original_filename is VARCHAR(255); keep the extension when shortening.
    private static String displayName(String filename, String extension) {
        if (filename == null || filename.isBlank()) {
            return "recording." + extension;
        }
        if (filename.length() <= MAX_FILENAME) {
            return filename;
        }
        String suffix = "." + extension;
        return filename.substring(0, MAX_FILENAME - suffix.length()) + suffix;
    }

    private static String baseType(String contentType) {
        if (contentType == null) {
            return "";
        }
        int semicolon = contentType.indexOf(';');
        String base = semicolon < 0 ? contentType : contentType.substring(0, semicolon);
        return base.trim().toLowerCase(Locale.ROOT);
    }

    // Recorders in browsers often send a bare blob name, so a missing extension falls back to the type's.
    private static String extensionFor(String mimeType, String filename) {
        String fromType = EXTENSION_BY_TYPE.get(mimeType);
        if (fromType == null) {
            throw new UnsupportedMediaException("Unsupported audio type; use webm, ogg, mp3, wav, mp4 or m4a");
        }
        String name = filename == null ? "" : filename;
        int dot = name.lastIndexOf('.');
        if (dot < 0 || dot == name.length() - 1) {
            return fromType;
        }
        String ext = name.substring(dot + 1).toLowerCase(Locale.ROOT);
        if (!EXTENSIONS.contains(ext)) {
            throw new UnsupportedMediaException("Unsupported audio file extension ." + ext);
        }
        return ext;
    }
}
