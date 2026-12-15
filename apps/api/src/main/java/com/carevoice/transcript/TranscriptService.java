package com.carevoice.transcript;

import com.carevoice.common.NotFoundException;
import com.carevoice.encounter.EncounterDtos.EncounterSummary;
import com.carevoice.encounter.EncounterRepository;
import com.carevoice.encounter.EncounterService;
import com.carevoice.patient.Patient;
import com.carevoice.patient.PatientService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TranscriptService {

    private static final int SNIPPET_CONTEXT = 60;

    private final TranscriptRepository transcripts;
    private final EncounterRepository encounterRepository;
    private final EncounterService encounters;
    private final PatientService patients;

    TranscriptService(TranscriptRepository transcripts, EncounterRepository encounterRepository,
            EncounterService encounters, PatientService patients) {
        this.transcripts = transcripts;
        this.encounterRepository = encounterRepository;
        this.encounters = encounters;
        this.patients = patients;
    }

    /** A transcript is owned through its encounter; missing and foreign ones look the same. */
    @Transactional(readOnly = true)
    public Transcript requireOwned(long transcriptId) {
        Transcript transcript = transcripts.findById(transcriptId)
                .orElseThrow(() -> new NotFoundException("Transcript not found"));
        encounters.requireOwned(transcript.getEncounterId());
        return transcript;
    }

    @Transactional(readOnly = true)
    public TranscriptDto detail(long transcriptId) {
        return TranscriptDto.of(requireOwned(transcriptId));
    }

    @Transactional
    public TranscriptDto swapSpeakers(long transcriptId) {
        Transcript transcript = requireOwned(transcriptId);
        transcript.swapSpeakers();
        return TranscriptDto.of(transcripts.save(transcript));
    }

    @Transactional(readOnly = true)
    public List<SearchHit> search(long patientId, String query) {
        Patient patient = patients.requireOwned(patientId);
        String needle = query == null ? "" : query.strip().toLowerCase(Locale.ROOT);
        if (needle.isEmpty()) {
            return List.of();
        }
        List<EncounterSummary> history = encounterRepository.summariesForPatient(patient.getId(),
                patient.getDoctorId());
        Map<Long, Instant> startedAt = new HashMap<>();
        history.forEach(e -> startedAt.put(e.id(), e.startedAt()));
        List<Transcript> candidates = transcripts.findByEncounterIdInOrderByIdAsc(startedAt.keySet());
        candidates.sort((a, b) -> startedAt.get(b.getEncounterId()).compareTo(startedAt.get(a.getEncounterId())));

        List<SearchHit> hits = new ArrayList<>();
        for (Transcript t : candidates) {
            for (Utterance u : t.getUtterances()) {
                int at = u.text().toLowerCase(Locale.ROOT).indexOf(needle);
                if (at >= 0) {
                    hits.add(new SearchHit(t.getId(), t.getEncounterId(), startedAt.get(t.getEncounterId()),
                            u.index(), u.speaker(), snippet(u.text(), at, needle.length())));
                }
            }
        }
        return hits;
    }

    private static String snippet(String text, int at, int length) {
        int from = Math.max(0, at - SNIPPET_CONTEXT);
        int to = Math.min(text.length(), at + length + SNIPPET_CONTEXT);
        return text.substring(from, to);
    }
}
