package com.carevoice.encounter;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class EncounterDtos {

    private EncounterDtos() {}

    public record CreateEncounterRequest(@NotBlank @Size(max = 300) String reason, @PastOrPresent Instant startedAt) {}

    // The count fields are filled in once recordings and reports exist.
    public record EncounterSummary(long id, String reason, Instant startedAt, long recordingCount,
            long reportCount, long signedReportCount) {

        public static EncounterSummary of(Encounter e) {
            return new EncounterSummary(e.getId(), e.getReason(), e.getStartedAt(), 0, 0, 0);
        }
    }

    public record EncounterDetail(long id, long patientId, String patientName, String reason, Instant startedAt,
            List<Object> recordings, List<Object> transcripts, List<Object> reports) {}

    public record EncounterWithPatient(long id, String reason, Instant startedAt, long patientId,
            String patientName) {}

    public record RecentEncounter(long id, String reason, Instant startedAt, long recordingCount, long reportCount,
            long signedReportCount, long patientId, String patientName) {

        public static RecentEncounter of(EncounterWithPatient e) {
            return new RecentEncounter(e.id(), e.reason(), e.startedAt(), 0, 0, 0, e.patientId(), e.patientName());
        }
    }
}
