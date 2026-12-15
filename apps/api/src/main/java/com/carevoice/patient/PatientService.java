package com.carevoice.patient;

import com.carevoice.auth.CurrentDoctor;
import com.carevoice.common.ConflictException;
import com.carevoice.common.NotFoundException;
import com.carevoice.encounter.EncounterDtos.EncounterSummary;
import com.carevoice.encounter.EncounterRepository;
import com.carevoice.patient.PatientDtos.CreatePatientRequest;
import com.carevoice.patient.PatientDtos.PatientDetail;
import com.carevoice.patient.PatientDtos.PatientResponse;
import com.carevoice.patient.PatientDtos.PatientSummary;
import com.carevoice.patient.PatientDtos.UpdatePatientRequest;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PatientService {

    private final PatientRepository patients;
    private final EncounterRepository encounters;
    private final CurrentDoctor current;

    PatientService(PatientRepository patients, EncounterRepository encounters, CurrentDoctor current) {
        this.patients = patients;
        this.encounters = encounters;
        this.current = current;
    }

    /** Missing and other doctors' patients are indistinguishable on purpose. */
    @Transactional(readOnly = true)
    public Patient requireOwned(long patientId) {
        return patients.findByIdAndDoctorId(patientId, current.id())
                .orElseThrow(() -> new NotFoundException("Patient not found"));
    }

    @Transactional(readOnly = true)
    public List<PatientSummary> search(String query) {
        return patients.search(current.id(), likePattern(query));
    }

    @Transactional
    public PatientResponse create(CreatePatientRequest req) {
        long doctorId = current.id();
        String healthNumber = req.healthNumber().trim();
        if (patients.existsByDoctorIdAndHealthNumber(doctorId, healthNumber)) {
            throw duplicateHealthNumber();
        }
        Patient saved = patients.save(new Patient(doctorId, req.name().trim(), req.dateOfBirth(), req.sex(),
                healthNumber, orEmpty(req.allergies()), orEmpty(req.notes())));
        return PatientResponse.of(saved);
    }

    @Transactional(readOnly = true)
    public PatientDetail detail(long patientId) {
        Patient patient = requireOwned(patientId);
        List<EncounterSummary> history = encounters
                .findByPatientIdAndDoctorIdOrderByStartedAtDescIdDesc(patient.getId(), patient.getDoctorId())
                .stream().map(EncounterSummary::of).toList();
        return PatientDetail.of(patient, history);
    }

    @Transactional
    public PatientResponse update(long patientId, UpdatePatientRequest req) {
        Patient patient = requireOwned(patientId);
        if (req.healthNumber() != null) {
            String healthNumber = req.healthNumber().trim();
            if (patients.existsByDoctorIdAndHealthNumberAndIdNot(patient.getDoctorId(), healthNumber, patient.getId())) {
                throw duplicateHealthNumber();
            }
            patient.setHealthNumber(healthNumber);
        }
        if (req.name() != null) patient.setName(req.name().trim());
        if (req.dateOfBirth() != null) patient.setDateOfBirth(req.dateOfBirth());
        if (req.sex() != null) patient.setSex(req.sex());
        if (req.allergies() != null) patient.setAllergies(req.allergies());
        if (req.notes() != null) patient.setNotes(req.notes());
        return PatientResponse.of(patient);
    }

    private static ConflictException duplicateHealthNumber() {
        return new ConflictException("You already have a patient with this health number");
    }

    private static String orEmpty(String value) {
        return value == null ? "" : value;
    }

    private static String likePattern(String query) {
        if (query == null || query.isBlank()) {
            return "%";
        }
        String escaped = query.trim().toLowerCase(Locale.ROOT)
                .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return "%" + escaped + "%";
    }
}
