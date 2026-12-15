package com.carevoice.transcript;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TranscriptRepository extends JpaRepository<Transcript, Long> {

    @Query("select t from Transcript t where t.encounterId = :encounterId order by t.id")
    List<Transcript> findReadyByEncounter(@Param("encounterId") long encounterId);

    Optional<Transcript> findByRecordingId(long recordingId);

    List<Transcript> findByEncounterIdInOrderByIdAsc(Collection<Long> encounterIds);

    boolean existsByEncounterIdAndCreatedAtAfter(long encounterId, Instant after);
}
