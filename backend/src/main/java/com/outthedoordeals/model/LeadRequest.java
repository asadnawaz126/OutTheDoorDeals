package com.outthedoordeals.model;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.Data;

/**
 * Intake form submission from the customer.
 * Maps directly to what the frontend form collects.
 */
@Data
public class LeadRequest {

    @NotBlank(message = "Car make is required")
    private String make;           // e.g. "Toyota"

    @NotBlank(message = "Car model is required")
    private String model;          // e.g. "Camry"

    @NotBlank(message = "Trim is required")
    private String trim;           // e.g. "XSE V6"

    @NotNull(message = "Year is required")
    private Integer year;          // e.g. 2024

    @NotBlank(message = "Condition is required")
    private String condition;      // "new", "used", or "cpo"

    // ─── How the customer intends to pay ────────────────────────────────────────

    @NotBlank(message = "Purchase type is required")
    private String purchaseType;   // "cash" | "finance" | "lease"

    // Finance sub-fields (optional, used when purchaseType = "finance")
    private String  creditScoreTier;   // "excellent" | "good" | "fair" | "rebuilding"
    private Integer loanTermMonths;    // 36 | 48 | 60 | 72 | 84

    // Lease sub-fields (optional, used when purchaseType = "lease")
    private Integer leaseTermMonths;   // 24 | 36 | 39
    private Integer preferredMileage;  // 10000 | 12000 | 15000

    // ─── Budget ──────────────────────────────────────────────────────────────────

    @NotNull(message = "Budget is required")
    @Positive(message = "Budget must be positive")
    private Double budget;             // max total budget (cash/finance) or max monthly (lease)

    private Double maxMonthlyPayment;  // optional ceiling for financed/leased monthly payment

    // ─── Location & timing ───────────────────────────────────────────────────────

    @NotBlank(message = "Zip code is required")
    private String zipCode;

    @NotBlank(message = "Timeline is required")
    private String timeline;           // "asap" | "this_week" | "this_month" | "just_browsing"

    // ─── Trade-in ────────────────────────────────────────────────────────────────

    private Boolean hasTradeIn;
    private String  tradeInDetails;    // e.g. "2019 Honda Civic EX, ~60k miles"

    // ─── Contact ─────────────────────────────────────────────────────────────────

    @NotBlank(message = "Name is required")
    private String customerName;

    @Email(message = "Valid email is required")
    @NotBlank(message = "Email is required")
    private String customerEmail;

    private String customerPhone;

    // ─── Discovery pre-fill (optional — set when lead originates from /discover) ─

    private String vin;             // VIN of the specific listing the customer selected
    private String listingSource;   // "marketcheck" | null
}
