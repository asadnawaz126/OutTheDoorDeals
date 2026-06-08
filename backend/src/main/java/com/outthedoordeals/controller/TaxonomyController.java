package com.outthedoordeals.controller;

import com.outthedoordeals.model.TaxonomyItem;
import com.outthedoordeals.service.TaxonomyService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Read-only taxonomy used to populate the search-preview dropdowns.
 *
 * GET /api/taxonomy/makes
 * GET /api/taxonomy/models?make=BMW
 * GET /api/taxonomy/trims?make=BMW&model=3%20Series
 *
 * All responses are cached server-side for 24h to keep MarketCheck quota usage flat.
 */
@RestController
@RequestMapping("/api/taxonomy")
@RequiredArgsConstructor
public class TaxonomyController {

    private final TaxonomyService taxonomyService;

    @GetMapping("/makes")
    public ResponseEntity<List<TaxonomyItem>> makes() {
        return ResponseEntity.ok(taxonomyService.getMakes());
    }

    @GetMapping("/models")
    public ResponseEntity<List<TaxonomyItem>> models(@RequestParam String make) {
        return ResponseEntity.ok(taxonomyService.getModels(make));
    }

    @GetMapping("/trims")
    public ResponseEntity<List<TaxonomyItem>> trims(@RequestParam String make,
                                                    @RequestParam String model) {
        return ResponseEntity.ok(taxonomyService.getTrims(make, model));
    }

    /**
     * Year facet for the current make/model (both optional). The /discover page
     * uses this to bound its min/max year dropdowns to actual inventory.
     */
    @GetMapping("/years")
    public ResponseEntity<List<TaxonomyItem>> years(@RequestParam(required = false) String make,
                                                    @RequestParam(required = false) String model) {
        return ResponseEntity.ok(taxonomyService.getYears(make, model));
    }
}
