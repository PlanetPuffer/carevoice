package com.carevoice.patient;

import com.carevoice.patient.PatientDtos.PatientSummary;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PatientRepository extends JpaRepository<Patient, Long> {

    Optional<Patient> findByIdAndDoctorId(long id, long doctorId);

    boolean existsByDoctorIdAndHealthNumber(long doctorId, String healthNumber);

    boolean existsByDoctorIdAndHealthNumberAndIdNot(long doctorId, String healthNumber, long id);

    long countByDoctorId(long doctorId);

    @Query("""
            select new com.carevoice.patient.PatientDtos$PatientSummary(
                p.id, p.name, p.dateOfBirth, p.sex, p.healthNumber, max(e.startedAt), count(e.id),
                (select count(r) from Report r
                    where r.patientId = p.id and r.status = com.carevoice.report.ReportStatus.DRAFT))
            from Patient p
            left join Encounter e on e.patientId = p.id and e.doctorId = p.doctorId
            where p.doctorId = :doctorId
              and (lower(p.name) like :pattern escape '\\' or lower(p.healthNumber) like :pattern escape '\\')
            group by p.id, p.name, p.dateOfBirth, p.sex, p.healthNumber
            order by p.name, p.id
            """)
    List<PatientSummary> search(@Param("doctorId") long doctorId, @Param("pattern") String pattern);
}
