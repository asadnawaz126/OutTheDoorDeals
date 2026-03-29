package com.cardealai.controller;

import com.cardealai.model.DealContext;
import com.cardealai.model.DealPackage;
import com.cardealai.model.LeadRequest;
import com.cardealai.service.AnthropicService;
import com.cardealai.service.DealsResearchService;
import com.cardealai.service.GoogleSheetsService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Handles customer lead submissions from the intake form.
 *
 * POST /api/leads — two-phase pipeline:
 *   Phase 1: DealsResearchService researches current incentives for the vehicle/region
 *   Phase 2: AnthropicService generates a deal package enriched with that context
 */
@RestController
@RequestMapping("/api/leads")
@RequiredArgsConstructor
@Slf4j
public class LeadController {

    private final DealsResearchService dealsResearchService;
    private final AnthropicService anthropicService;
    private final GoogleSheetsService sheetsService;

    @PostMapping
    public ResponseEntity<?> submitLead(@Valid @RequestBody LeadRequest lead) {
        log.info("New lead: {} {} {} {} | type={} | {}",
                lead.getYear(), lead.getMake(), lead.getModel(), lead.getTrim(),
                lead.getPurchaseType(), lead.getCustomerEmail());

        try {
            // Phase 1 — research current deals for this vehicle + region
            DealContext dealContext = dealsResearchService.researchDeals(lead);

            // Phase 2 — generate mode-aware negotiation package
            DealPackage dealPackage = anthropicService.generateDealPackage(lead, dealContext);

            // Persist to Google Sheets
            sheetsService.saveLead(lead, dealPackage.getLeadId());
            sheetsService.saveDealPackage(dealPackage);

            log.info("Deal package ready for lead {}: targetPrice=${}, type={}",
                    dealPackage.getLeadId(), dealPackage.getTargetPrice(), dealPackage.getPurchaseType());

            return ResponseEntity.ok(dealPackage);

        } catch (Exception e) {
            log.error("Error processing lead for {}: {}", lead.getCustomerEmail(), e.getMessage(), e);
            return ResponseEntity.internalServerError()
                    .body(Map.of(
                            "error", "Failed to generate deal package. Please try again.",
                            "detail", e.getMessage()));
        }
    }
}
