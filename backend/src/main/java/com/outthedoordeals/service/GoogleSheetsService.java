package com.outthedoordeals.service;

import com.outthedoordeals.model.DealPackage;
import com.outthedoordeals.model.InventorySearchParams;
import com.outthedoordeals.model.LeadRequest;
import com.google.api.client.googleapis.javanet.GoogleNetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import com.google.api.services.sheets.v4.Sheets;
import com.google.api.services.sheets.v4.SheetsScopes;
import com.google.api.services.sheets.v4.model.ValueRange;
import com.google.auth.http.HttpCredentialsAdapter;
import com.google.auth.oauth2.GoogleCredentials;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Tracks all leads and deals in Google Sheets.
 *
 * Sheet structure (auto-created on first write):
 * - "Leads" tab: one row per customer lead
 * - "DealPackages" tab: Claude's generated pricing + scripts
 * - "DealerOutreach" tab: every email sent + response tracking
 */
@Service
@Slf4j
public class GoogleSheetsService {

    @Value("${google.sheets.spreadsheet-id}")
    private String spreadsheetId;

    private Sheets sheetsService;

    private static final String APPLICATION_NAME = "CardealAI";
    private static final DateTimeFormatter FORMATTER =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    @PostConstruct
    public void init() {
        try {
            String credentialsJson = System.getenv("GOOGLE_SERVICE_ACCOUNT_JSON");
            if (credentialsJson == null || credentialsJson.isBlank()) {
                log.warn("GOOGLE_SERVICE_ACCOUNT_JSON not set — Google Sheets will be disabled");
                return;
            }
            GoogleCredentials credentials = GoogleCredentials
                    .fromStream(new ByteArrayInputStream(credentialsJson.getBytes(StandardCharsets.UTF_8)))
                    .createScoped(Collections.singleton(SheetsScopes.SPREADSHEETS));

            sheetsService = new Sheets.Builder(
                    GoogleNetHttpTransport.newTrustedTransport(),
                    GsonFactory.getDefaultInstance(),
                    new HttpCredentialsAdapter(credentials))
                    .setApplicationName(APPLICATION_NAME)
                    .build();

            log.info("Google Sheets service initialized successfully");
        } catch (IOException | GeneralSecurityException e) {
            log.error("Failed to initialize Google Sheets service", e);
            // Don't throw — app still runs, just Sheets won't work
            // You'll see errors at runtime when Sheet methods are called
        }
    }

    /**
     * Appends a new lead row to the "Leads" sheet tab.
     * Columns A-S (extended with vin and listingSource for discovery tracking).
     */
    public void saveLead(LeadRequest lead, String leadId) {
        List<List<Object>> values = List.of(List.of(
                leadId,
                now(),
                lead.getCustomerName(),
                lead.getCustomerEmail(),
                lead.getCustomerPhone()     != null ? lead.getCustomerPhone()     : "",
                lead.getYear(),
                lead.getMake(),
                lead.getModel(),
                lead.getTrim(),
                lead.getCondition(),
                lead.getBudget(),
                lead.getMaxMonthlyPayment() != null ? lead.getMaxMonthlyPayment() : "",
                lead.getZipCode(),
                Boolean.TRUE.equals(lead.getHasTradeIn()) ? "Yes" : "No",
                lead.getTradeInDetails()    != null ? lead.getTradeInDetails()    : "",
                lead.getTimeline(),
                "NEW",  // status
                lead.getVin()           != null ? lead.getVin()           : "",
                lead.getListingSource() != null ? lead.getListingSource() : ""
        ));

        append("Leads!A:S", values);
    }

    /**
     * Appends the Claude-generated deal package to the "DealPackages" sheet tab.
     */
    public void saveDealPackage(DealPackage pkg) {
        List<List<Object>> values = List.of(List.of(
                pkg.getLeadId(),
                now(),
                pkg.getCarSummary(),
                pkg.getMsrp(),
                pkg.getFairMarketPrice(),
                pkg.getTargetPrice(),
                pkg.getWalkAwayPrice(),
                pkg.getPricingRationale(),
                pkg.getNegotiationStrategy()
        ));

        append("DealPackages!A:I", values);
    }

    // ─── Phase 1 metric capture ───────────────────────────────────────────────

    /**
     * Logs a discovery search event to the "DiscoverySearches" sheet tab.
     * Captured for Phase 5 NLP parser training.
     */
    public void logDiscoverySearch(String rawQuery, InventorySearchParams params, int resultCount) {
        List<List<Object>> values = List.of(List.of(
                now(),
                rawQuery,
                params.getZipCode()     != null ? params.getZipCode()               : "",
                params.getMake()        != null ? params.getMake()                   : "",
                params.getModel()       != null ? params.getModel()                  : "",
                params.getBodyType()    != null ? params.getBodyType()               : "",
                params.getCondition()   != null ? params.getCondition()              : "",
                params.getMinYear()     != null ? params.getMinYear().toString()     : "",
                params.getMaxYear()     != null ? params.getMaxYear().toString()     : "",
                params.getMinPrice()    != null ? params.getMinPrice().toString()    : "",
                params.getMaxPrice()    != null ? params.getMaxPrice().toString()    : "",
                params.getMaxMileage()  != null ? params.getMaxMileage().toString()  : "",
                params.getRadiusMiles() != null ? params.getRadiusMiles().toString() : "",
                resultCount
        ));
        append("DiscoverySearches!A:N", values);
    }

    /**
     * Logs alternative suggestions shown to a user to the "AlternativeShown" sheet tab.
     * Captured for Phase 4 fine-tune training data — records which alternatives Claude
     * recommended when a user selected a specific car.
     *
     * Columns: timestamp | selectedVin | alt1_year_make_model | alt1_reason | alt2_... | alt3_...
     */
    public void logAlternativeShown(String selectedVin, List<Map<String, Object>> alternatives) {
        // Flatten up to 3 alternatives into fixed columns so the sheet stays query-friendly
        List<Object> row = new java.util.ArrayList<>();
        row.add(now());
        row.add(selectedVin != null ? selectedVin : "");

        for (int i = 0; i < 3; i++) {
            if (i < alternatives.size()) {
                Map<String, Object> alt = alternatives.get(i);
                String label = alt.getOrDefault("year", "") + " "
                        + alt.getOrDefault("make", "") + " "
                        + alt.getOrDefault("model", "");
                row.add(label.trim());
                row.add(alt.getOrDefault("reason", "").toString());
            } else {
                row.add("");
                row.add("");
            }
        }

        append("AlternativeShown!A:H", List.of(row));
    }

    /**
     * Logs a deal outcome to the "DealOutcomes" sheet tab.
     * Outcome: "closed" | "ongoing" | "walked"
     */
    public void logDealOutcome(String leadId, String outcome, Double finalPrice) {
        List<List<Object>> values = List.of(List.of(
                leadId,
                now(),
                outcome,
                finalPrice != null ? finalPrice : ""
        ));
        append("DealOutcomes!A:D", values);
    }

    /**
     * Logs a dealer outreach email to the "DealerOutreach" sheet tab.
     */
    public void logDealerOutreach(String leadId, String dealerEmail,
                                  String scriptStage, String emailBody) {
        List<List<Object>> values = List.of(List.of(
                leadId,
                now(),
                dealerEmail,
                scriptStage,
                emailBody,
                "SENT",     // status — update to "REPLIED" when you get a response
                "",         // dealer reply (fill in manually for now)
                "",         // quoted price
                ""          // notes
        ));

        append("DealerOutreach!A:I", values);
    }

    // ─── Private helpers ──────────────────────────────────────────────────────

    private void append(String range, List<List<Object>> values) {
        if (sheetsService == null) {
            log.warn("Google Sheets not initialized — skipping write to range: {}", range);
            return;
        }

        try {
            ValueRange body = new ValueRange().setValues(values);
            sheetsService.spreadsheets().values()
                    .append(spreadsheetId, range, body)
                    .setValueInputOption("USER_ENTERED")
                    .execute();
            log.debug("Appended {} row(s) to {}", values.size(), range);
        } catch (IOException e) {
            log.error("Failed to write to Google Sheets range {}: {}", range, e.getMessage());
        }
    }

    private String now() {
        return LocalDateTime.now().format(FORMATTER);
    }
}
