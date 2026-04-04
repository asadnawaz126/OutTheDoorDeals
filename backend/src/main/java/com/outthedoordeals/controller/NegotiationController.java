package com.outthedoordeals.controller;

import com.outthedoordeals.model.DealerOutreachRequest;
import com.outthedoordeals.service.AnthropicService;
import com.outthedoordeals.service.EmailService;
import com.outthedoordeals.service.GoogleSheetsService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Handles dealer outreach and negotiation actions.
 *
 * POST /api/negotiation/outreach    — sends emails to list of dealers
 * POST /api/negotiation/counteroffer — generates a counteroffer from a dealer reply
 */
@RestController
@RequestMapping("/api/negotiation")
@RequiredArgsConstructor
@Slf4j
public class NegotiationController {

    private final EmailService emailService;
    private final AnthropicService anthropicService;
    private final GoogleSheetsService sheetsService;

    /**
     * Sends the outreach email to a list of dealer email addresses.
     * Logs each send to Google Sheets.
     */
    @PostMapping("/outreach")
    public ResponseEntity<?> sendDealerOutreach(@Valid @RequestBody DealerOutreachRequest request) {
        log.info("Sending {} outreach emails for lead {}",
                request.getDealerEmails().size(), request.getLeadId());

        List<String> failedEmails = emailService.sendBulkDealerOutreach(
                request.getDealerEmails(),
                request.getSubject(),
                request.getEmailBody()
        );

        // Log each send to Google Sheets
        for (String email : request.getDealerEmails()) {
            boolean failed = failedEmails.contains(email);
            sheetsService.logDealerOutreach(
                    request.getLeadId(),
                    email,
                    request.getScriptStage(),
                    failed ? "[SEND FAILED]" : request.getEmailBody()
            );
        }

        int sentCount = request.getDealerEmails().size() - failedEmails.size();

        return ResponseEntity.ok(Map.of(
                "sent", sentCount,
                "failed", failedEmails.size(),
                "failedEmails", failedEmails,
                "message", String.format("Sent %d/%d emails successfully",
                        sentCount, request.getDealerEmails().size())
        ));
    }

    /**
     * Given a dealer's reply and the current deal context,
     * generates the next counteroffer email via Claude.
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
