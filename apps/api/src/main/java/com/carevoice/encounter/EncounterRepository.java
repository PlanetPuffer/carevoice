package com.carevoice.encounter;

import com.carevoice.encounter.EncounterDtos.EncounterWithPatient;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EncounterRepository extends JpaRepository<Encounter, Long> {

    Optional<Encounter> findByIdAndDoctorId(long id, long doctorId);

    List<Encounter> findByPatientIdAndDoctorIdOrderByStartedAtDescIdDesc(long patientId, long doctorId);

    @Query("""
            select new com.carevoice.encounter.EncounterDtos$EncounterWithPatient(
                e.id, e.reason, e.startedAt, p.id, p.name)
            from Encounter e join Patient p on p.id = e.patientId
            where e.doctorId = :doctorId
            order by e.startedAt desc, e.id desc
            """)
    List<EncounterWithPatient> recent(@Param("doctorId") long doctorId, Pageable page);
}
