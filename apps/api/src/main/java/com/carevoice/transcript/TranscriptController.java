package com.carevoice.transcript;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class TranscriptController {

    private final TranscriptService transcripts;

    TranscriptController(TranscriptService transcripts) {
        this.transcripts = transcripts;
    }

    @GetMapping("/transcripts/{id}")
    TranscriptDto get(@PathVariable long id) {
        return transcripts.detail(id);
    }

    @PostMapping("/transcripts/{id}/swap-speakers")
    TranscriptDto swapSpeakers(@PathVariable long id) {
        return transcripts.swapSpeakers(id);
    }

    @GetMapping("/patients/{patientId}/transcripts/search")
    List<SearchHit> search(@PathVariable long patientId, @RequestParam(name = "q", defaultValue = "") String q) {
        return transcripts.search(patientId, q);
    }
}
