package com.outthedoordeals.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.outthedoordeals.model.CarListing;
import com.outthedoordeals.model.InventorySearchParams;
import com.outthedoordeals.service.CarDiscoveryService;
import com.outthedoordeals.service.GoogleSheetsService;
import com.outthedoordeals.service.MarketCheckService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Car discovery endpoints — Phase 1 core feature.
 *
 * POST /api/discovery/search
 *   Body: { "query": "used SUV under $20k near 75034" }   ← text/NLP mode
 *      OR { "filters": { make, model, condition, ... } }  ← structured filter mode
 *   Response: { listings: [...], count: N, params: {...} }
 *
 * GET /api/discovery/alternatives?vin=&zip=&make=&model=&year=&condition=&price=
 *   Response: { alternatives: [{ year, make, model, reason }] }
 */
@RestController
@RequestMapping("/api/discovery")
@RequiredArgsConstructor
@Slf4j
public class DiscoveryController {

    private final MarketCheckService   marketCheckService;
    private final CarDiscoveryService  carDiscoveryService;
    private final GoogleSheetsService  sheetsService;
    private final ObjectMapper         objectMapper;

    @PostMapping("/search")
    public ResponseEntity<?> search(@RequestBody Map<String, Object> body) {
        String query = (String) body.get("query");
        InventorySearchParams params;

        if (query != null && !query.isBlank()) {
            // ── Text / NLP mode ──
            log.info("Discovery search (NLP): {}", query);
            params = carDiscoveryService.parseNaturalLanguageQuery(query);
        } else {
            // ── Filter mode ──
            Object filtersObj = body.get("filters");
            if (filtersObj == null) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Provide either 'query' (text) or 'filters' (structured)"));
            }
            try {
                params = objectMapper.convertValue(filtersObj, InventorySearchParams.class);
            } catch (Exception e) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Invalid filters format"));
            }
        }

        if (params.getZipCode() == null || params.getZipCode().isBlank()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "zipCode is required — include it in your search query or filters"));
        }
        if (params.getRadiusMiles() == null) {
            params.setRadiusMiles(50); // sensible default
        }

        List<CarListing> listings = marketCheckService.searchInventory(params);
        sheetsService.logDiscoverySearch(query != null ? query : "[filter-mode]", params, listings.size());

        log.info("Discovery search returned {} listings for zip={}", listings.size(), params.getZipCode());
        return ResponseEntity.ok(Map.of(
                "listings", listings,
                "count",    listings.size(),
                "params",   params
        ));
    }

    @GetMapping("/alternatives")
    public ResponseEntity<?> alternatives(
            @RequestParam               String vin,
            @RequestParam               String zip,
            @RequestParam               String make,
            @RequestParam               String model,
            @RequestParam               int    year,
            @RequestParam(defaultValue = "used") String condition,
            @RequestParam(defaultValue = "0")    double price) {

        log.info("Alternatives requested for {} {} {}", year, make, model);

        CarListing selected = new CarListing();
        selected.setVin(vin);
        selected.setMake(make);
        selected.setModel(model);
        selected.setYear(year);
        selected.setCondition(condition);
        selected.setPrice(price > 0 ? price : null);

        List<Map<String, Object>> alternatives = carDiscoveryService.suggestAlternatives(selected);
        sheetsService.logAlternativeShown(vin, alternatives);
        return ResponseEntity.ok(Map.of("alternatives", alternatives));
    }
}
