package com.carevoice.support;

import java.util.LinkedHashMap;
import java.util.Map;

public final class Fixtures {

    private Fixtures() {}

    public static Map<String, Object> patient(String name, String healthNumber) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("name", name);
        p.put("dateOfBirth", "1980-04-12");
        p.put("sex", "FEMALE");
        p.put("healthNumber", healthNumber);
        p.put("allergies", "Penicillin");
        p.put("notes", "Prefers morning appointments");
        return p;
    }
}
