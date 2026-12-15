package com.carevoice.transcript;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.List;

@Entity
@Table(name = "transcript")
public class Transcript {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "recording_id")
    private Long recordingId;

    @Column(name = "encounter_id")
    private long encounterId;

    @Convert(converter = UtterancesConverter.class)
    private List<Utterance> utterances;

    @Column(name = "created_at")
    private Instant createdAt = Instant.now();

    protected Transcript() {}

    public Transcript(Long recordingId, long encounterId, List<Utterance> utterances) {
        this.recordingId = recordingId;
        this.encounterId = encounterId;
        this.utterances = utterances;
    }

    public Transcript(Long recordingId, long encounterId, List<Utterance> utterances, Instant createdAt) {
        this(recordingId, encounterId, utterances);
        this.createdAt = createdAt;
    }

    public void swapSpeakers() {
        utterances = utterances.stream()
                .map(u -> new Utterance(u.index(), u.speaker() == Speaker.DOCTOR ? Speaker.PATIENT : Speaker.DOCTOR,
                        u.start(), u.end(), u.text()))
                .toList();
    }

    public Long getId() {
        return id;
    }

    public Long getRecordingId() {
        return recordingId;
    }

    public long getEncounterId() {
        return encounterId;
    }

    public List<Utterance> getUtterances() {
        return utterances;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
