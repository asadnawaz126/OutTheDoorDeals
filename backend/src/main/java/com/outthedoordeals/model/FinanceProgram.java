package com.outthedoordeals.model;

import lombok.Data;

/**
 * Manufacturer finance program details for the requested vehicle/term.
 * Populated by DealsResearchService when purchaseType = "finance".
 */
@Data
public class FinanceProgram {

    private Double  advertisedApr;                  // e.g. 1.9
    private Integer advertisedTermMonths;            // e.g. 48
    private String  creditTierRequired;              // "Tier 1 — 720+ score"
    private Boolean mutuallyExclusiveWithCashBack;   // true = can't stack with cash back offer
    private String  notes;                           // fine print
}
