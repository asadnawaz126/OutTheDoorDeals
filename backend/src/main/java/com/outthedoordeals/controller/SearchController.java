package com.outthedoordeals.controller;

import com.outthedoordeals.service.DealerLookupService;
import com.outthedoordeals.service.MarketCheckService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

/**
 * Landing-page preview search.
 *
 * GET /api/search/preview?make=Toyota&model=Camry&year=2025&zipCode=75034
 *   → Returns actual vehicle count from MarketCheck near the zip.
 *     Falls back to Google Places dealer count if MarketCheck is not configured.
 *     Used to show "We found X vehicles at Y dealerships" before checkout.
 */
@RestController
@RequestMapping("/api/search")
@RequiredArgsConstructor
@Slf4j
public class SearchController {

    private final MarketCheckService  marketCheckService;
    private final DealerLookupService dealerLookupService; // fallback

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
            int vehicleCount = marketCheckService.countInventory(make, model, zipCode, 50);
            int dealerCount;

            if (vehicleCount > 0) {
                // Estimate dealer count from vehicle count (~7 vehicles per dealer on average)
                dealerCount = Math.max(1, vehicleCount / 7);
            } else {
                // MarketCheck not configured or returned nothing — fall back to Google Places
                int dealers = dealerLookupService.findDealers(make, zipCode, 20).size();
                dealerCount  = dealers;
                vehicleCount = dealers * 5; // conservative estimate
            }

            Map<String, Object> response = new HashMap<>();
            response.put("dealerCount",           dealerCount);
            response.put("estimatedVehicleCount", vehicleCount);
            response.put("make",    make);
            response.put("model",   model);
            response.put("year",    year);
            response.put("zipCode", zipCode);

            return ResponseEntity.ok(response);
        } catch (Exception e) {
            log.error("Search preview failed: {}", e.getMessage(), e);
            return ResponseEntity.internalServerError()
                    .body(Map.of("error", "Search failed. Please try again."));
        }
    }
}
