package com.carevoice.encounter;

import com.carevoice.encounter.EncounterDtos.EncounterDetail;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/encounters")
class EncounterController {

    private final EncounterService encounters;

    EncounterController(EncounterService encounters) {
        this.encounters = encounters;
    }

    @GetMapping("/{id}")
    EncounterDetail get(@PathVariable long id) {
        return encounters.detail(id);
    }
}
