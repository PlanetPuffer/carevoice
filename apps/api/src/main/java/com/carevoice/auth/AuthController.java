package com.carevoice.auth;

import com.carevoice.auth.AuthDtos.AuthResponse;
import com.carevoice.auth.AuthDtos.LoginRequest;
import com.carevoice.auth.AuthDtos.RegisterRequest;
import com.carevoice.doctor.DoctorDto;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class AuthController {

    private final AuthService auth;
    private final CurrentDoctor current;

    AuthController(AuthService auth, CurrentDoctor current) {
        this.auth = auth;
        this.current = current;
    }

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    AuthResponse register(@Valid @RequestBody RegisterRequest req) {
        return auth.register(req);
    }

    @PostMapping("/auth/login")
    AuthResponse login(@Valid @RequestBody LoginRequest req) {
        return auth.login(req);
    }

    @GetMapping("/me")
    DoctorDto me() {
        return auth.me(current.id());
    }
}
