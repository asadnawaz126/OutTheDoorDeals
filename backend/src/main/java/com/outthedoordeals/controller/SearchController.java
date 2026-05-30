package com.outthedoordeals.controller;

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
 *   → Returns vehicle and dealer count from MarketCheck near the zip.
 *     Used to show "We found X vehicles at Y dealerships" before checkout.
 */
@RestController
@RequestMapping("/api/search")
@RequiredArgsConstructor
@Slf4j
public class SearchController {

    private final MarketCheckService marketCheckService;

    @GetMapping("/preview")
    public ResponseEntity<?> preview(
            @RequestParam                   String make,
            @RequestParam                   String model,
            @RequestParam                   String year,
            @RequestParam                   String zipCode,
            @RequestParam(required = false) String trim) {

        if (make == null || make.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "make is required"));
        }
        if (zipCode == null || zipCode.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "zipCode is required"));
        }

        log.info("Search preview: make={}, model={}, trim={}, year={}, zip={}",
                make, model, trim, year, zipCode);

        try {
            Integer yearInt = null;
            try { yearInt = Integer.parseInt(year); } catch (NumberFormatException ignored) {}
            MarketCheckService.PreviewCounts counts =
                    marketCheckService.previewCounts(make, model, trim, yearInt, zipCode, 50);

            Map<String, Object> response = new HashMap<>();
            response.put("dealerCount",           counts.dealerCount());
            response.put("estimatedVehicleCount", counts.vehicleCount());
            response.put("make",    make);
            response.put("model",   model);
            response.put("trim",    trim);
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
