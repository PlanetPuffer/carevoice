package com.carevoice.auth;

import com.auth0.jwt.JWT;
import com.auth0.jwt.JWTVerifier;
import com.auth0.jwt.algorithms.Algorithm;
import com.auth0.jwt.exceptions.JWTVerificationException;
import com.carevoice.doctor.Doctor;
import java.time.Duration;
import java.time.Instant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    private static final int MIN_SECRET_LENGTH = 32;

    private final Algorithm algorithm;
    private final JWTVerifier verifier;
    private final Duration ttl;

    public JwtService(@Value("${carevoice.jwt.secret}") String secret,
            @Value("${carevoice.jwt.ttl-hours}") long ttlHours) {
        if (secret == null || secret.length() < MIN_SECRET_LENGTH) {
            throw new IllegalStateException("JWT_SECRET must be at least " + MIN_SECRET_LENGTH + " characters");
        }
        this.algorithm = Algorithm.HMAC256(secret);
        this.verifier = JWT.require(algorithm).build();
        this.ttl = Duration.ofHours(ttlHours);
    }

    public String issue(Doctor doctor) {
        Instant now = Instant.now();
        return JWT.create()
                .withSubject(String.valueOf(doctor.getId()))
                .withIssuedAt(now)
                .withExpiresAt(now.plus(ttl))
                .sign(algorithm);
    }

    public long verify(String token) {
        try {
            return Long.parseLong(verifier.verify(token).getSubject());
        } catch (JWTVerificationException | NumberFormatException e) {
            throw new InvalidTokenException(e);
        }
    }
}
