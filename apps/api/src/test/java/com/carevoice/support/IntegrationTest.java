package com.carevoice.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class IntegrationTest {

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected ObjectMapper json;

    protected record TestDoctor(long id, String email, String token) {}

    protected TestDoctor registerDoctor() throws Exception {
        String email = "dr-" + UUID.randomUUID() + "@example.test";
        MvcResult res = mvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "name", "Dr. Test",
                                "email", email,
                                "password", "correct-horse-battery",
                                "specialty", "Family Medicine"))))
                .andReturn();
        JsonNode body = json.readTree(res.getResponse().getContentAsString());
        return new TestDoctor(body.at("/doctor/id").asLong(), email, body.get("token").asText());
    }

    protected MockHttpServletRequestBuilder as(TestDoctor doctor, MockHttpServletRequestBuilder request) {
        return request.header("Authorization", "Bearer " + doctor.token());
    }

    protected String body(Object value) throws Exception {
        return json.writeValueAsString(value);
    }

    protected JsonNode read(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsString());
    }

    protected long createPatient(TestDoctor doctor, String name, String healthNumber) throws Exception {
        MvcResult res = mvc.perform(as(doctor, post("/api/patients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Fixtures.patient(name, healthNumber)))))
                .andExpect(status().isCreated())
                .andReturn();
        return read(res).get("id").asLong();
    }

    protected long createEncounter(TestDoctor doctor, long patientId, String reason) throws Exception {
        MvcResult res = mvc.perform(as(doctor, post("/api/patients/" + patientId + "/encounters")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("reason", reason)))))
                .andExpect(status().isCreated())
                .andReturn();
        return read(res).get("id").asLong();
    }
}
