package com.outthedoordeals.controller;

import com.outthedoordeals.model.ListingDetail;
import com.outthedoordeals.service.MarketCheckService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Single-listing lookup for the detail page.
 *
 * GET /api/listings/{vin} → CarListing JSON, or 404 if no active listing for that VIN.
 */
@RestController
@RequestMapping("/api/listings")
@RequiredArgsConstructor
@Slf4j
public class ListingsController {

    private final MarketCheckService marketCheckService;

    @GetMapping("/{vin}")
    public ResponseEntity<?> get(@PathVariable String vin) {
        log.info("Listing detail lookup for VIN={}", vin);
        ListingDetail detail = marketCheckService.getListingDetailByVin(vin);
        if (detail == null) {
            return ResponseEntity.status(404).body(Map.of("error", "Listing not found", "vin", vin));
        }
        return ResponseEntity.ok(detail);
    }
}
