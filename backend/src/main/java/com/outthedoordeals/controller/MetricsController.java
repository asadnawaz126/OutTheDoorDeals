package com.outthedoordeals.controller;

import com.outthedoordeals.service.GoogleSheetsService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Set;

/**
 * Lightweight metric capture endpoints — Phase 1 data foundation.
 *
 * POST /api/metrics/outcome
 *   Logs how a deal ended. Called by the result page "How did the deal go?" section.
 *   Body: { leadId, outcome: "closed"|"ongoing"|"walked", finalPrice? }
 */
@RestController
@RequestMapping("/api/metrics")
@RequiredArgsConstructor
@Slf4j
public class MetricsController {

    private final GoogleSheetsService sheetsService;

    @PostMapping("/outcome")
    public ResponseEntity<?> logOutcome(@RequestBody Map<String, Object> body) {
        String leadId  = (String) body.get("leadId");
        String outcome = (String) body.get("outcome");
        Object priceObj = body.get("finalPrice");
        Double finalPrice = priceObj instanceof Number ? ((Number) priceObj).doubleValue() : null;

        if (leadId == null || leadId.isBlank() || outcome == null || outcome.isBlank()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "leadId and outcome are required"));
        }
        if (!Set.of("closed", "ongoing", "walked").contains(outcome)) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "outcome must be one of: closed, ongoing, walked"));
        }

        log.info("Deal outcome: leadId={}, outcome={}, finalPrice={}", leadId, outcome, finalPrice);
        sheetsService.logDealOutcome(leadId, outcome, finalPrice);
        return ResponseEntity.ok(Map.of("status", "logged"));
    }
}
