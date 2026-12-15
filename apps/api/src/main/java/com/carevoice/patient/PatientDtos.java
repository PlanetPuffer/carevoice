package com.carevoice.patient;

import com.carevoice.encounter.EncounterDtos.EncounterSummary;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class PatientDtos {

    private static final String NOT_BLANK = ".*\\S.*";

    private PatientDtos() {}

    public record CreatePatientRequest(
            @NotBlank @Size(max = 160) String name,
            @NotNull @Past LocalDate dateOfBirth,
            @NotNull Sex sex,
            @NotBlank @Size(max = 40) String healthNumber,
            String allergies,
            String notes) {}

    public record UpdatePatientRequest(
            @Pattern(regexp = NOT_BLANK, message = "must not be blank") @Size(max = 160) String name,
            @Past LocalDate dateOfBirth,
            Sex sex,
            @Pattern(regexp = NOT_BLANK, message = "must not be blank") @Size(max = 40) String healthNumber,
            String allergies,
            String notes) {}

    public record PatientResponse(long id, String name, LocalDate dateOfBirth, Sex sex, String healthNumber,
            String allergies, String notes) {

        static PatientResponse of(Patient p) {
            return new PatientResponse(p.getId(), p.getName(), p.getDateOfBirth(), p.getSex(),
                    p.getHealthNumber(), p.getAllergies(), p.getNotes());
        }
    }

    public record PatientSummary(long id, String name, LocalDate dateOfBirth, Sex sex, String healthNumber,
            Instant lastEncounterAt, long encounterCount, long draftReportCount) {}

    public record PatientDetail(long id, String name, LocalDate dateOfBirth, Sex sex, String healthNumber,
            String allergies, String notes, List<EncounterSummary> encounters) {

        static PatientDetail of(Patient p, List<EncounterSummary> encounters) {
            return new PatientDetail(p.getId(), p.getName(), p.getDateOfBirth(), p.getSex(),
                    p.getHealthNumber(), p.getAllergies(), p.getNotes(), encounters);
        }
    }
}
