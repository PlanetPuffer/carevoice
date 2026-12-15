package com.carevoice.patient;

import com.carevoice.encounter.EncounterDtos.CreateEncounterRequest;
import com.carevoice.encounter.EncounterDtos.EncounterSummary;
import com.carevoice.encounter.EncounterService;
import com.carevoice.patient.PatientDtos.CreatePatientRequest;
import com.carevoice.patient.PatientDtos.PatientDetail;
import com.carevoice.patient.PatientDtos.PatientResponse;
import com.carevoice.patient.PatientDtos.PatientSummary;
import com.carevoice.patient.PatientDtos.UpdatePatientRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/patients")
class PatientController {

    private final PatientService patients;
    private final EncounterService encounters;

    PatientController(PatientService patients, EncounterService encounters) {
        this.patients = patients;
        this.encounters = encounters;
    }

    @GetMapping
    List<PatientSummary> list(@RequestParam(required = false) String query) {
        return patients.search(query);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    PatientResponse create(@Valid @RequestBody CreatePatientRequest req) {
        return patients.create(req);
    }

    @GetMapping("/{id}")
    PatientDetail get(@PathVariable long id) {
        return patients.detail(id);
    }

    @PatchMapping("/{id}")
    PatientResponse update(@PathVariable long id, @Valid @RequestBody UpdatePatientRequest req) {
        return patients.update(id, req);
    }

    @PostMapping("/{id}/encounters")
    @ResponseStatus(HttpStatus.CREATED)
    EncounterSummary createEncounter(@PathVariable long id, @Valid @RequestBody CreateEncounterRequest req) {
        return encounters.create(id, req);
    }
}
