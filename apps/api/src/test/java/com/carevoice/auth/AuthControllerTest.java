package com.carevoice.auth;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.emptyString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class AuthControllerTest extends IntegrationTest {

    private String registerBody(String email) throws Exception {
        return body(Map.of("name", "Dr. Ada Lovelace", "email", email,
                "password", "correct-horse-battery", "specialty", "Cardiology"));
    }

    @Test
    void register_returnsTokenAndDoctor() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(registerBody("ada@example.test")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token", not(emptyString())))
                .andExpect(jsonPath("$.doctor.id").isNumber())
                .andExpect(jsonPath("$.doctor.name").value("Dr. Ada Lovelace"))
                .andExpect(jsonPath("$.doctor.email").value("ada@example.test"))
                .andExpect(jsonPath("$.doctor.specialty").value("Cardiology"))
                .andExpect(content().string(not(containsString("password"))))
                .andExpect(content().string(not(containsString("$2"))));
    }

    @Test
    void register_duplicateEmail_409() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(registerBody("dup@example.test"))).andExpect(status().isCreated());

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(registerBody("DUP@example.test")))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void register_shortPassword_400() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "Dr. X", "email", "x@example.test",
                                "password", "short", "specialty", "Surgery"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void login_returnsTokenForValidCredentials() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(registerBody("login@example.test"))).andExpect(status().isCreated());

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", "login@example.test", "password", "correct-horse-battery"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", not(emptyString())))
                .andExpect(jsonPath("$.doctor.email").value("login@example.test"));
    }

    @Test
    void login_badPassword_401() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(registerBody("bad@example.test"))).andExpect(status().isCreated());

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", "bad@example.test", "password", "wrong-password-here"))))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void login_unknownEmail_401() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", "nobody@example.test", "password", "whatever-password"))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void me_withoutToken_401() throws Exception {
        mvc.perform(get("/api/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void me_withGarbageToken_401() throws Exception {
        mvc.perform(get("/api/me").header("Authorization", "Bearer not-a-jwt"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void me_withToken_returnsDoctor() throws Exception {
        TestDoctor doctor = registerDoctor();

        mvc.perform(as(doctor, get("/api/me")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(doctor.id()))
                .andExpect(jsonPath("$.email").value(doctor.email()));
    }
}
