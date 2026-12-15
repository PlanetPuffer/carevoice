package com.carevoice.dashboard;

import com.carevoice.auth.CurrentDoctor;
import com.carevoice.encounter.EncounterDtos.RecentEncounter;
import com.carevoice.encounter.EncounterRepository;
import com.carevoice.patient.PatientRepository;
import com.carevoice.report.ReportDtos.ReportSummary;
import com.carevoice.report.ReportRepository;
import com.carevoice.report.ReportStatus;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/dashboard")
class DashboardController {

    private static final int RECENT_LIMIT = 5;
    private static final int DRAFT_LIMIT = 5;
    private static final Duration SIGNED_WINDOW = Duration.ofDays(7);

    private final PatientRepository patients;
    private final EncounterRepository encounters;
    private final ReportRepository reports;
    private final CurrentDoctor current;

    DashboardController(PatientRepository patients, EncounterRepository encounters, ReportRepository reports,
            CurrentDoctor current) {
        this.patients = patients;
        this.encounters = encounters;
        this.reports = reports;
        this.current = current;
    }

    record Dashboard(long patientCount, long draftCount, long signedThisWeek,
            List<RecentEncounter> recentEncounters, List<ReportSummary> drafts) {}

    @GetMapping
    Dashboard get() {
        long doctorId = current.id();
        return new Dashboard(
                patients.countByDoctorId(doctorId),
                reports.countByDoctorIdAndStatus(doctorId, ReportStatus.DRAFT),
                reports.countByDoctorIdAndStatusAndSignedAtAfter(doctorId, ReportStatus.SIGNED,
                        Instant.now().minus(SIGNED_WINDOW)),
                encounters.recent(doctorId, PageRequest.of(0, RECENT_LIMIT)),
                reports.summariesByStatus(doctorId, ReportStatus.DRAFT, PageRequest.of(0, DRAFT_LIMIT)));
    }
}
