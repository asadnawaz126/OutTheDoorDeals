package com.outthedoordeals.controller;

import com.outthedoordeals.model.Dealer;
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
 * GET /api/dealers?make=Toyota&zipCode=07030&maxResults=50&radius=50
 */
@RestController
@RequestMapping("/api/dealers")
@RequiredArgsConstructor
@Slf4j
public class DealerController {

    private final MarketCheckService marketCheckService;

    @GetMapping
    public ResponseEntity<?> findDealers(
            @RequestParam                        String  make,
            @RequestParam                        String  zipCode,
            @RequestParam(required = false)      String  model,
            @RequestParam(required = false)      String  trim,
            @RequestParam(required = false)      Integer year,
            @RequestParam(required = false)      String  condition,
            @RequestParam(defaultValue = "50")   int     radius) {

        if (make == null || make.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "make is required"));
        }
        if (zipCode == null || zipCode.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "zipCode is required"));
        }

        log.info("Dealer lookup: make={}, model={}, trim={}, year={}, zip={}, radius={}",
                make, model, trim, year, zipCode, radius);

        try {
            List<Dealer> dealers = marketCheckService.searchDealersWithInventory(
                    make, model, trim, year, condition, zipCode, radius);
            return ResponseEntity.ok(dealers);
        } catch (Exception e) {
            log.error("Dealer lookup failed: {}", e.getMessage(), e);
            return ResponseEntity.internalServerError()
                    .body(Map.of("error", "Dealer lookup failed.", "detail", e.getMessage()));
        }
    }
}
