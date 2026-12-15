package com.carevoice.audit;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuditRepository extends JpaRepository<AuditEvent, Long> {

    @Query("""
            select new com.carevoice.audit.AuditEventDto(e.id, e.action, e.fieldKey, e.detail, d.name, e.createdAt)
            from AuditEvent e join Doctor d on d.id = e.doctorId
            where e.reportId = :reportId order by e.id
            """)
    List<AuditEventDto> findByReport(@Param("reportId") long reportId);
}
