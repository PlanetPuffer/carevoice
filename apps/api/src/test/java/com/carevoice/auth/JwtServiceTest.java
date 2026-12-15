package com.carevoice.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.carevoice.doctor.Doctor;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class JwtServiceTest {

    private static final String SECRET = "a-secret-that-is-comfortably-over-32-chars";

    private Doctor doctor(long id) {
        Doctor d = new Doctor("Dr. T", "t@example.test", "hash", "Surgery");
        ReflectionTestUtils.setField(d, "id", id);
        return d;
    }

    @Test
    void issuedTokenVerifiesToDoctorId() {
        JwtService jwt = new JwtService(SECRET, 1);

        assertThat(jwt.verify(jwt.issue(doctor(42)))).isEqualTo(42L);
    }

    @Test
    void secretShorterThan32CharsFailsAtStartup() {
        assertThatThrownBy(() -> new JwtService("too-short", 1))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("32");
    }

    @Test
    void tokenSignedWithAnotherSecretIsRejected() {
        String token = new JwtService("another-secret-that-is-also-over-32-chars", 1).issue(doctor(1));

        assertThatThrownBy(() -> new JwtService(SECRET, 1).verify(token))
                .isInstanceOf(InvalidTokenException.class);
    }
}
