package com.carevoice.recording;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class AudioStorage {

    private final Path root;

    AudioStorage(@Value("${carevoice.audio-dir}") String dir) {
        this.root = Path.of(dir).toAbsolutePath().normalize();
    }

    /** Returns the path relative to the storage root, which is what the database keeps. */
    public String store(long doctorId, String extension, InputStream audio) {
        String relative = doctorId + "/" + UUID.randomUUID() + "." + extension;
        Path target = resolve(relative);
        try {
            Files.createDirectories(target.getParent());
            Files.copy(audio, target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new UncheckedIOException("Could not store the audio file", e);
        }
        return relative;
    }

    public Path resolve(String relative) {
        Path path = root.resolve(relative).normalize();
        if (!path.startsWith(root)) {
            throw new IllegalArgumentException("Path escapes the audio directory");
        }
        return path;
    }

    public void delete(String relative) {
        try {
            Files.deleteIfExists(resolve(relative));
        } catch (IOException e) {
            throw new UncheckedIOException("Could not delete the audio file", e);
        }
    }
}
