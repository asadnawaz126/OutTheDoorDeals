package com.outthedoordeals.controller;

import com.outthedoordeals.model.Dealer;
import com.outthedoordeals.service.DealerLookupService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Landing-page preview search.
 *
 * GET /api/search/preview?make=Toyota&model=Camry&year=2025&zipCode=75034
 *   → Returns dealer count near zip for the given make.
 *     Used to show "We found X vehicles at Y dealerships" before checkout.
 */
@RestController
@RequestMapping("/api/search")
@RequiredArgsConstructor
@Slf4j
public class SearchController {

    private final DealerLookupService dealerLookupService;

    @GetMapping("/preview")
    public ResponseEntity<?> preview(
            @RequestParam String make,
            @RequestParam String model,
            @RequestParam String year,
            @RequestParam String zipCode) {

        if (make == null || make.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "make is required"));
        }
        if (zipCode == null || zipCode.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "zipCode is required"));
        }

        log.info("Search preview: make={}, model={}, year={}, zip={}", make, model, year, zipCode);

        try {
            List<Dealer> dealers = dealerLookupService.findDealers(make, zipCode, 20);
            int dealerCount = dealers.size();
            // Conservative lower-bound estimate: ~5 matching vehicles per dealer
            int estimatedVehicleCount = dealerCount * 5;

            Map<String, Object> response = new HashMap<>();
            response.put("dealerCount", dealerCount);
            response.put("estimatedVehicleCount", estimatedVehicleCount);
            response.put("make", make);
            response.put("model", model);
            response.put("year", year);
            response.put("zipCode", zipCode);

            return ResponseEntity.ok(response);
        } catch (Exception e) {
            log.error("Search preview failed: {}", e.getMessage(), e);
            return ResponseEntity.internalServerError()
                    .body(Map.of("error", "Search failed. Please try again."));
        }
    }
}
