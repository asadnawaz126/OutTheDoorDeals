package com.outthedoordeals.controller;

import com.outthedoordeals.model.Dealer;
import com.outthedoordeals.service.DealerLookupService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Dealer discovery endpoints.
 *
 * GET /api/dealers?make=Toyota&zipCode=07030&maxResults=20
 *   → Returns nearby franchised dealers with name, address, phone,
 *     website, and internet sales email (when discoverable).
 */
@RestController
@RequestMapping("/api/dealers")
@RequiredArgsConstructor
@Slf4j
public class DealerController {

    private final DealerLookupService dealerLookupService;

    @GetMapping
    public ResponseEntity<?> findDealers(
            @RequestParam String make,
            @RequestParam String zipCode,
            @RequestParam(defaultValue = "20") int maxResults) {

        if (make == null || make.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "make is required"));
        }
        if (zipCode == null || zipCode.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "zipCode is required"));
        }

        log.info("Dealer lookup: make={}, zip={}, max={}", make, zipCode, maxResults);

        try {
            List<Dealer> dealers = dealerLookupService.findDealers(make, zipCode, maxResults);
            return ResponseEntity.ok(dealers);
        } catch (Exception e) {
            log.error("Dealer lookup failed: {}", e.getMessage(), e);
            return ResponseEntity.internalServerError()
                    .body(Map.of("error", "Dealer lookup failed. Check your Google Places API key.",
                                 "detail", e.getMessage()));
        }
    }
}
