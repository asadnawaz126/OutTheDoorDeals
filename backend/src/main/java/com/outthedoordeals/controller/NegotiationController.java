package com.outthedoordeals.controller;

import com.outthedoordeals.service.AnthropicService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Negotiation support endpoints.
 *
 * POST /api/negotiation/counteroffer — generates a counteroffer email from a dealer reply.
 *                                      Customer copies the output and sends it themselves.
 *
 * Note: /api/negotiation/outreach (bulk email sending) was removed when the product
 * pivoted from OTTD-sends-on-behalf to customer-sends-themselves via mailto links.
 */
@RestController
@RequestMapping("/api/negotiation")
@RequiredArgsConstructor
@Slf4j
public class NegotiationController {

    private final AnthropicService anthropicService;

    /**
     * Given a dealer's reply and the current deal context,
     * generates the next counteroffer email via Claude.
     * The customer copies the output and sends it from their own inbox.
     */
    @PostMapping("/counteroffer")
    public ResponseEntity<?> generateCounterOffer(@RequestBody Map<String, String> body) {
        String dealerReply = body.get("dealerReply");
        String currentOffer = body.get("currentOffer");
        String carSummary = body.get("carSummary");

        if (dealerReply == null || currentOffer == null || carSummary == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "dealerReply, currentOffer, and carSummary are required"));
        }

        log.info("Generating counteroffer for: {}", carSummary);

        try {
            String counterOffer = anthropicService.generateCounterOffer(
                    dealerReply, currentOffer, carSummary);

            return ResponseEntity.ok(Map.of("counterOffer", counterOffer));

        } catch (Exception e) {
            log.error("Error generating counteroffer: {}", e.getMessage(), e);
            return ResponseEntity.internalServerError()
                    .body(Map.of("error", "Failed to generate counteroffer"));
        }
    }
}
