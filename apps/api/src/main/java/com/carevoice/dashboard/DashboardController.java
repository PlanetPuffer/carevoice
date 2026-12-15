package com.carevoice.dashboard;

import com.carevoice.auth.CurrentDoctor;
import com.carevoice.encounter.EncounterDtos.RecentEncounter;
import com.carevoice.encounter.EncounterRepository;
import com.carevoice.patient.PatientRepository;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/dashboard")
class DashboardController {

    private static final int RECENT_LIMIT = 5;

    private final PatientRepository patients;
    private final EncounterRepository encounters;
    private final CurrentDoctor current;

    DashboardController(PatientRepository patients, EncounterRepository encounters, CurrentDoctor current) {
        this.patients = patients;
        this.encounters = encounters;
        this.current = current;
    }

    // Draft and signed report figures stay at zero until reports exist.
    record Dashboard(long patientCount, long draftCount, long signedThisWeek,
            List<RecentEncounter> recentEncounters, List<Object> drafts) {}

    @GetMapping
    Dashboard get() {
        long doctorId = current.id();
        List<RecentEncounter> recent = encounters.recent(doctorId, PageRequest.of(0, RECENT_LIMIT))
                .stream().map(RecentEncounter::of).toList();
        return new Dashboard(patients.countByDoctorId(doctorId), 0, 0, recent, List.of());
    }
}
