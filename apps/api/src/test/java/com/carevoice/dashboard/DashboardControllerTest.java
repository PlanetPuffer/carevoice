package com.carevoice.dashboard;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.carevoice.support.IntegrationTest;
import org.junit.jupiter.api.Test;

class DashboardControllerTest extends IntegrationTest {

    @Test
    void dashboard_countsOnlyOwnData() throws Exception {
        TestDoctor a = registerDoctor();
        TestDoctor b = registerDoctor();
        long a1 = createPatient(a, "Maria Santos", "HN-1");
        createPatient(a, "Tom Okafor", "HN-2");
        createEncounter(a, a1, "Persistent cough");
        long b1 = createPatient(b, "Lena Fischer", "HN-3");
        createEncounter(b, b1, "Back pain");
        createEncounter(b, b1, "Follow-up");

        mvc.perform(as(a, get("/api/dashboard")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.patientCount").value(2))
                .andExpect(jsonPath("$.draftCount").value(0))
                .andExpect(jsonPath("$.signedThisWeek").value(0))
                .andExpect(jsonPath("$.recentEncounters", hasSize(1)))
                .andExpect(jsonPath("$.recentEncounters[0].patientName").value("Maria Santos"))
                .andExpect(jsonPath("$.recentEncounters[0].reason").value("Persistent cough"))
                .andExpect(jsonPath("$.drafts", hasSize(0)));

        mvc.perform(as(b, get("/api/dashboard")))
                .andExpect(jsonPath("$.patientCount").value(1))
                .andExpect(jsonPath("$.recentEncounters", hasSize(2)));
    }

    @Test
    void dashboard_withoutToken_401() throws Exception {
        mvc.perform(get("/api/dashboard")).andExpect(status().isUnauthorized());
    }
}
