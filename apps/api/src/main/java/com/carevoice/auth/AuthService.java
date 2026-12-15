package com.carevoice.auth;

import com.carevoice.auth.AuthDtos.AuthResponse;
import com.carevoice.auth.AuthDtos.LoginRequest;
import com.carevoice.auth.AuthDtos.RegisterRequest;
import com.carevoice.common.ConflictException;
import com.carevoice.common.UnauthorizedException;
import com.carevoice.doctor.Doctor;
import com.carevoice.doctor.DoctorDto;
import com.carevoice.doctor.DoctorRepository;
import java.util.Locale;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final DoctorRepository doctors;
    private final PasswordEncoder encoder;
    private final JwtService jwt;

    AuthService(DoctorRepository doctors, PasswordEncoder encoder, JwtService jwt) {
        this.doctors = doctors;
        this.encoder = encoder;
        this.jwt = jwt;
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        String email = normalize(req.email());
        if (doctors.existsByEmail(email)) {
            throw new ConflictException("An account with this email already exists");
        }
        Doctor doctor = doctors.save(new Doctor(req.name().trim(), email,
                encoder.encode(req.password()), req.specialty().trim()));
        return respond(doctor);
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest req) {
        Doctor doctor = doctors.findByEmail(normalize(req.email()))
                .filter(d -> encoder.matches(req.password(), d.getPasswordHash()))
                .orElseThrow(() -> new UnauthorizedException("Invalid email or password"));
        return respond(doctor);
    }

    @Transactional(readOnly = true)
    public DoctorDto me(long doctorId) {
        return doctors.findById(doctorId)
                .map(DoctorDto::of)
                .orElseThrow(() -> new UnauthorizedException("Account no longer exists"));
    }

    private AuthResponse respond(Doctor doctor) {
        return new AuthResponse(jwt.issue(doctor), DoctorDto.of(doctor));
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
