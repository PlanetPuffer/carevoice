package com.carevoice.recording;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
class RecordingController {

    private final RecordingService recordings;

    RecordingController(RecordingService recordings) {
        this.recordings = recordings;
    }

    @PostMapping("/encounters/{encounterId}/recordings")
    @ResponseStatus(HttpStatus.ACCEPTED)
    RecordingDto upload(@PathVariable long encounterId, @RequestPart("file") MultipartFile file) {
        return recordings.upload(encounterId, file);
    }

    @GetMapping("/recordings/{id}")
    RecordingDto get(@PathVariable long id) {
        return recordings.detail(id);
    }

    @GetMapping("/recordings/{id}/audio")
    ResponseEntity<Resource> audio(@PathVariable long id) {
        Recording recording = recordings.requireOwned(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(recording.getMimeType()))
                .body(new FileSystemResource(recordings.audioFile(recording)));
    }

    @PostMapping("/recordings/{id}/retry")
    @ResponseStatus(HttpStatus.ACCEPTED)
    RecordingDto retry(@PathVariable long id) {
        return recordings.retry(id);
    }
}
