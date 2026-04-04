package com.outthedoordeals.model;

import lombok.Data;

/**
 * Manufacturer lease program details for the requested vehicle/term/mileage.
 * Populated by DealsResearchService when purchaseType = "lease".
 */
@Data
public class LeaseProgram {

    private Double moneyFactor;          // e.g. 0.00125  (× 2400 = ~3% effective APR)
    private Double residualPercent;      // e.g. 55.0  (% of MSRP retained at lease end)
    private Double acquisitionFee;       // e.g. 650.0  (paid to bank, non-negotiable)
    private String advertisedPayment;    // "$299/mo — 36mo/10k miles/LE trim" or null
    private Integer termMonths;          // 24, 36, or 39
    private Integer annualMiles;         // 10000, 12000, or 15000
    private String notes;                // fine print, e.g. "Tier 1 credit required"
}
