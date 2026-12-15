package com.carevoice.report;

import com.carevoice.report.ReportDtos.ReportSummary;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ReportRepository extends JpaRepository<Report, Long> {

    String SUMMARY = """
            select new com.carevoice.report.ReportDtos$ReportSummary(
                r.id, r.encounterId, r.patientId, p.name, r.templateName, r.status, r.generatedAt, r.signedAt)
            from Report r join Patient p on p.id = r.patientId
            """;

    Optional<Report> findByIdAndDoctorId(long id, long doctorId);

    /** Serialises writers, so a sign-off can never interleave with an edit. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Report r where r.id = :id and r.doctorId = :doctorId")
    Optional<Report> findForUpdate(@Param("id") long id, @Param("doctorId") long doctorId);

    long countByDoctorIdAndStatus(long doctorId, ReportStatus status);

    boolean existsByEncounterIdAndStatus(long encounterId, ReportStatus status);

    long countByDoctorIdAndStatusAndSignedAtAfter(long doctorId, ReportStatus status, Instant after);

    @Query(SUMMARY + " where r.doctorId = :doctorId order by r.generatedAt desc, r.id desc")
    List<ReportSummary> summaries(@Param("doctorId") long doctorId);

    @Query(SUMMARY + " where r.doctorId = :doctorId and r.status = :status order by r.generatedAt desc, r.id desc")
    List<ReportSummary> summariesByStatus(@Param("doctorId") long doctorId, @Param("status") ReportStatus status,
            Pageable page);

    @Query(SUMMARY + " where r.doctorId = :doctorId and r.encounterId = :encounterId"
            + " order by r.generatedAt desc, r.id desc")
    List<ReportSummary> summariesByEncounter(@Param("doctorId") long doctorId, @Param("encounterId") long encounterId);
}
