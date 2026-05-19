package com.outthedoordeals.controller;

import com.outthedoordeals.model.Dealer;
import com.outthedoordeals.service.DealerLookupService;
import com.outthedoordeals.service.MarketCheckService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Dealer discovery endpoints.
 *
 * GET /api/dealers?make=Toyota&zipCode=07030&maxResults=20&radius=50
 *   → Returns nearby franchised dealers via MarketCheck (Phase 1).
 *     Falls back to Google Places (DealerLookupService) if MarketCheck returns nothing
 *     or the API key is not yet configured.
 */
@RestController
@RequestMapping("/api/dealers")
@RequiredArgsConstructor
@Slf4j
public class DealerController {

    private final MarketCheckService  marketCheckService;
    private final DealerLookupService dealerLookupService; // fallback

    @GetMapping
    public ResponseEntity<?> findDealers(
            @RequestParam                   String make,
            @RequestParam                   String zipCode,
            @RequestParam(defaultValue = "20") int maxResults,
            @RequestParam(defaultValue = "50") int radius) {

        if (make == null || make.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "make is required"));
        }
        if (zipCode == null || zipCode.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "zipCode is required"));
        }

        log.info("Dealer lookup: make={}, zip={}, radius={}", make, zipCode, radius);

        try {
            List<Dealer> dealers = marketCheckService.searchDealers(make, zipCode, radius);
            if (dealers.isEmpty()) {
                log.info("MarketCheck returned 0 dealers — falling back to Google Places");
                dealers = dealerLookupService.findDealers(make, zipCode, maxResults);
            }
            return ResponseEntity.ok(dealers);
        } catch (Exception e) {
            log.error("Dealer lookup failed: {}", e.getMessage(), e);
            return ResponseEntity.internalServerError()
                    .body(Map.of("error", "Dealer lookup failed.", "detail", e.getMessage()));
        }
    }
}
