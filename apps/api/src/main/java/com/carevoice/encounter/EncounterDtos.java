package com.carevoice.encounter;

import com.carevoice.recording.RecordingDto;
import com.carevoice.report.ReportDtos.ReportSummary;
import com.carevoice.transcript.TranscriptDto;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class EncounterDtos {

    private EncounterDtos() {}

    public record CreateEncounterRequest(@NotBlank @Size(max = 300) String reason, @PastOrPresent Instant startedAt) {}

    public record EncounterSummary(long id, String reason, Instant startedAt, long recordingCount,
            long reportCount, long signedReportCount) {

        public static EncounterSummary ofNew(Encounter e) {
            return new EncounterSummary(e.getId(), e.getReason(), e.getStartedAt(), 0, 0, 0);
        }
    }

    public record EncounterDetail(long id, long patientId, String patientName, String reason, Instant startedAt,
            List<RecordingDto> recordings, List<TranscriptDto> transcripts, List<ReportSummary> reports) {}

    public record RecentEncounter(long id, String reason, Instant startedAt, long recordingCount, long reportCount,
            long signedReportCount, long patientId, String patientName) {}
}
