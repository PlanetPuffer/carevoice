package com.carevoice.encounter;

import com.carevoice.encounter.EncounterDtos.EncounterSummary;
import com.carevoice.encounter.EncounterDtos.RecentEncounter;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EncounterRepository extends JpaRepository<Encounter, Long> {

    Optional<Encounter> findByIdAndDoctorId(long id, long doctorId);

    // Recordings land in a later migration; their count stays 0 until then.
    String REPORT_COUNTS = """
            0L,
            (select count(r) from Report r where r.encounterId = e.id),
            (select count(r) from Report r
                where r.encounterId = e.id and r.status = com.carevoice.report.ReportStatus.SIGNED)
            """;

    @Query("""
            select new com.carevoice.encounter.EncounterDtos$EncounterSummary(e.id, e.reason, e.startedAt,
            """ + REPORT_COUNTS + """
            ) from Encounter e
            where e.patientId = :patientId and e.doctorId = :doctorId
            order by e.startedAt desc, e.id desc
            """)
    List<EncounterSummary> summariesForPatient(@Param("patientId") long patientId, @Param("doctorId") long doctorId);

    @Query("""
            select new com.carevoice.encounter.EncounterDtos$RecentEncounter(e.id, e.reason, e.startedAt,
            """ + REPORT_COUNTS + """
            , p.id, p.name)
            from Encounter e join Patient p on p.id = e.patientId
            where e.doctorId = :doctorId
            order by e.startedAt desc, e.id desc
            """)
    List<RecentEncounter> recent(@Param("doctorId") long doctorId, Pageable page);
}
