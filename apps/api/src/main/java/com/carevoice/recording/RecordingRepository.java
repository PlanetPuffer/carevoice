package com.carevoice.recording;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface RecordingRepository extends JpaRepository<Recording, Long> {

    Optional<Recording> findByIdAndDoctorId(long id, long doctorId);

    List<Recording> findByEncounterIdOrderByCreatedAtAscIdAsc(long encounterId);

    @Transactional
    @Modifying(clearAutomatically = true)
    @Query("update Recording r set r.status = com.carevoice.recording.RecordingStatus.FAILED, r.error = :message "
            + "where r.status = com.carevoice.recording.RecordingStatus.PROCESSING")
    int failInterrupted(@Param("message") String message);
}
