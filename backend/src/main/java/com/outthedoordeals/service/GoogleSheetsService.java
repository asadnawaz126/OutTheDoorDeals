package com.outthedoordeals.service;

import com.outthedoordeals.model.DealPackage;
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
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.security.GeneralSecurityException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Collections;
import java.util.List;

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

    @Value("${google.sheets.credentials-path}")
    private Resource credentialsResource;

    private Sheets sheetsService;

    private static final String APPLICATION_NAME = "CardealAI";
    private static final DateTimeFormatter FORMATTER =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    @PostConstruct
    public void init() {
        try {
            GoogleCredentials credentials = GoogleCredentials
                    .fromStream(credentialsResource.getInputStream())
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
     */
    public void saveLead(LeadRequest lead, String leadId) {
        List<List<Object>> values = List.of(List.of(
                leadId,
                now(),
                lead.getCustomerName(),
                lead.getCustomerEmail(),
                lead.getCustomerPhone() != null ? lead.getCustomerPhone() : "",
                lead.getYear(),
                lead.getMake(),
                lead.getModel(),
                lead.getTrim(),
                lead.getCondition(),
                lead.getBudget(),
                lead.getMaxMonthlyPayment() != null ? lead.getMaxMonthlyPayment() : "",
                lead.getZipCode(),
                Boolean.TRUE.equals(lead.getHasTradeIn()) ? "Yes" : "No",
                lead.getTradeInDetails() != null ? lead.getTradeInDetails() : "",
                lead.getTimeline(),
                "NEW"  // status
        ));

        append("Leads!A:Q", values);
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
