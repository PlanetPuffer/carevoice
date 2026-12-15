package com.carevoice.doctor;

public record DoctorDto(long id, String name, String email, String specialty) {

    public static DoctorDto of(Doctor d) {
        return new DoctorDto(d.getId(), d.getName(), d.getEmail(), d.getSpecialty());
    }
}
