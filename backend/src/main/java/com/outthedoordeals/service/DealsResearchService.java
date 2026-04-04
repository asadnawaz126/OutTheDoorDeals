package com.outthedoordeals.service;

import com.outthedoordeals.model.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Phase 1 of the two-phase Claude pipeline.
 *
 * Calls Claude to research current deal intelligence for the requested vehicle:
 *   - National manufacturer incentives (APR, cash back, lease programs)
 *   - Regional dealer specials in the customer's area
 *   - Market benchmark (what buyers in the region are actually achieving)
 *   - Stackable incentives (military, loyalty, conquest)
 *   - Mode-specific program data (money factor/residual for lease, APR tiers for finance)
 *
 * The resulting DealContext is passed to AnthropicService.generateDealPackage()
 * so the negotiation scripts reference real, current incentives.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class DealsResearchService {

    @Value("${anthropic.api.key}")
    private String apiKey;

    @Value("${anthropic.api.url}")
    private String apiUrl;

    @Value("${anthropic.model}")
    private String model;

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;

    public DealContext researchDeals(LeadRequest lead) {
        log.info("Researching deals for {} {} {} ({}), zip {}, mode {}",
                lead.getYear(), lead.getMake(), lead.getModel(), lead.getTrim(),
                lead.getZipCode(), lead.getPurchaseType());

        try {
            String prompt = buildResearchPrompt(lead);
            String rawResponse = callClaude(prompt);
            DealContext ctx = parseDealContext(rawResponse);
            log.info("Deal research complete: {} national, {} regional, {} stackable incentives",
                    ctx.getNationalIncentives().size(),
                    ctx.getRegionalDeals().size(),
                    ctx.getStackableIncentives().size());
            return ctx;
        } catch (Exception e) {
            log.error("Deal research failed, returning empty context: {}", e.getMessage());
            return emptyContext();
        }
    }

    // ─── Prompt builder ───────────────────────────────────────────────────────────

    private String buildResearchPrompt(LeadRequest lead) {
        String monthYear = LocalDate.now()
                .getMonth().getDisplayName(TextStyle.FULL, Locale.US)
                + " " + LocalDate.now().getYear();

        String purchaseType = lead.getPurchaseType() != null ? lead.getPurchaseType() : "cash";

        StringBuilder sb = new StringBuilder();
        sb.append(String.format("""
                You are an automotive deal intelligence analyst with deep knowledge of manufacturer
                incentive programs, regional dealer patterns, and car-buying community benchmarks.
                Today is %s.

                Vehicle: %d %s %s %s (%s)
                Purchase type: %s
                Customer zip code: %s (determine the state/region from this)

                Your task: research and summarize the current deal landscape for this vehicle
                in this customer's region.

                Use your knowledge of:
                1. Manufacturer incentive programs published this month — APR offers, cash back,
                   lease specials. These are updated monthly; be as specific as possible.
                2. Regional dealer advertising patterns for the customer's state/metro area.
                3. Community data from Leasehackr, Reddit r/askcarsales, CarTalk — what are buyers
                   in this region actually achieving? Note broker deal benchmarks if relevant but
                   NEVER recommend a broker as a service to the customer.

                """,
                monthYear,
                lead.getYear(), lead.getMake(), lead.getModel(), lead.getTrim(), lead.getCondition(),
                purchaseType, lead.getZipCode()));

        if ("lease".equals(purchaseType)) {
            int term  = lead.getLeaseTermMonths()  != null ? lead.getLeaseTermMonths()  : 36;
            int miles = lead.getPreferredMileage()  != null ? lead.getPreferredMileage() : 12000;
            sb.append(String.format("""
                    LEASE PROGRAM RESEARCH:
                    Requested term: %d months | %,d miles/year

                    Find the current:
                    - Base money factor (MF) from the manufacturer's captive finance arm
                      (prefix with "Est:" if estimating, e.g. "Est: 0.00125")
                    - Residual value percentage for this trim/term/mileage combination
                    - Bank acquisition fee
                    - Any advertised monthly payment program for this vehicle

                    """, term, miles));

        } else if ("finance".equals(purchaseType)) {
            String tier = lead.getCreditScoreTier() != null ? lead.getCreditScoreTier() : "good";
            int    term = lead.getLoanTermMonths()   != null ? lead.getLoanTermMonths()   : 60;
            sb.append(String.format("""
                    FINANCE PROGRAM RESEARCH:
                    Customer credit tier: %s | Preferred term: %d months

                    Find the current:
                    - Manufacturer subvented APR offers (these beat bank rates for qualified buyers)
                    - Which credit score tier qualifies for the advertised rate
                    - Whether taking the subvented APR is mutually exclusive with cash back

                    """, tier, term));
        }

        sb.append("""
                Return ONLY a valid JSON object — no markdown fences, no explanation outside the JSON:

                {
                  "nationalIncentives": [
                    "<specific offer with dollar amount or % and validity period>"
                  ],
                  "regionalDeals": [
                    "<local dealer advertising or pattern specific to the customer's region>"
                  ],
                  "marketBenchmark": "<what buyers in this region are achieving, e.g. '8-10% below MSRP' or '$289/mo on a 36mo lease'>",
                  "stackableIncentives": [
                    "<bonus program, e.g. 'Military bonus cash: $500' or 'Loyalty: $750'>"
                  ],
                  "leaseProgram": null,
                  "financeProgram": null,
                  "researchSummary": "<2-3 sentence plain-English summary of the overall deal landscape>"
                }

                """);

        if ("lease".equals(purchaseType)) {
            int term  = lead.getLeaseTermMonths()  != null ? lead.getLeaseTermMonths()  : 36;
            int miles = lead.getPreferredMileage()  != null ? lead.getPreferredMileage() : 12000;
            sb.append(String.format("""
                    Replace "leaseProgram": null with the actual data:
                    "leaseProgram": {
                      "moneyFactor": <number, e.g. 0.00125>,
                      "residualPercent": <number, e.g. 55.0>,
                      "acquisitionFee": <number, e.g. 650.0>,
                      "advertisedPayment": "<e.g. '$299/mo — 36mo/10k/XLE' or null if no advertised program>",
                      "termMonths": %d,
                      "annualMiles": %d,
                      "notes": "<caveats, e.g. 'Tier 1 credit required; excludes XSE trim'>"
                    }

                    """, term, miles));

        } else if ("finance".equals(purchaseType)) {
            sb.append("""
                    Replace "financeProgram": null with the actual data:
                    "financeProgram": {
                      "advertisedApr": <number, e.g. 1.9>,
                      "advertisedTermMonths": <number, e.g. 48>,
                      "creditTierRequired": "<e.g. 'Tier 1 — 720+ score'>",
                      "mutuallyExclusiveWithCashBack": <true or false>,
                      "notes": "<caveats, e.g. 'Longer terms available at higher APR'>"
                    }

                    """);
        }

        sb.append("""
                Guidelines:
                - Be specific with numbers when you know them (e.g. "$2,500 cash back" not "some cash back")
                - Prefix estimates with "Est:" (e.g. "Est: 0.00125 money factor — verify at toyota.com/offers")
                - Use empty arrays [] when no data is available for a tier
                - "No regional data found" is an acceptable marketBenchmark value if truly unknown
                """);

        return sb.toString();
    }

    // ─── HTTP + parsing ───────────────────────────────────────────────────────────

    private String callClaude(String userMessage) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("x-api-key", apiKey);
        headers.set("anthropic-version", "2023-06-01");

        Map<String, Object> requestBody = Map.of(
                "model", model,
                "max_tokens", 2000,
                "messages", List.of(Map.of("role", "user", "content", userMessage))
        );

        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(requestBody, headers);
        ResponseEntity<String> response = restTemplate.exchange(apiUrl, HttpMethod.POST, entity, String.class);

        if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) {
            throw new RuntimeException("Anthropic API call failed: " + response.getStatusCode());
        }

        try {
            JsonNode root = objectMapper.readTree(response.getBody());
            return root.path("content").get(0).path("text").asText();
        } catch (Exception e) {
            throw new RuntimeException("Failed to parse Anthropic API response", e);
        }
    }

    private DealContext parseDealContext(String jsonResponse) {
        String cleaned = jsonResponse.trim()
                .replaceAll("(?s)^```json\\s*", "")
                .replaceAll("(?s)^```\\s*", "")
                .replaceAll("```$", "")
                .trim();

        try {
            JsonNode json = objectMapper.readTree(cleaned);
            DealContext ctx = new DealContext();

            ctx.setNationalIncentives(parseStringList(json.path("nationalIncentives")));
            ctx.setRegionalDeals(parseStringList(json.path("regionalDeals")));
            ctx.setMarketBenchmark(json.path("marketBenchmark").asText("No benchmark data available"));
            ctx.setStackableIncentives(parseStringList(json.path("stackableIncentives")));
            ctx.setResearchSummary(json.path("researchSummary").asText(""));
            ctx.setResearchedAt(Instant.now().toString());

            JsonNode lp = json.path("leaseProgram");
            if (!lp.isNull() && lp.isObject()) {
                LeaseProgram leaseProgram = new LeaseProgram();
                leaseProgram.setMoneyFactor(lp.path("moneyFactor").asDouble());
                leaseProgram.setResidualPercent(lp.path("residualPercent").asDouble());
                leaseProgram.setAcquisitionFee(lp.path("acquisitionFee").asDouble());
                leaseProgram.setAdvertisedPayment(nullIfEmpty(lp.path("advertisedPayment").asText(null)));
                leaseProgram.setTermMonths(lp.path("termMonths").asInt());
                leaseProgram.setAnnualMiles(lp.path("annualMiles").asInt());
                leaseProgram.setNotes(nullIfEmpty(lp.path("notes").asText(null)));
                ctx.setLeaseProgram(leaseProgram);
            }

            JsonNode fp = json.path("financeProgram");
            if (!fp.isNull() && fp.isObject()) {
                FinanceProgram financeProgram = new FinanceProgram();
                financeProgram.setAdvertisedApr(fp.path("advertisedApr").asDouble());
                financeProgram.setAdvertisedTermMonths(fp.path("advertisedTermMonths").asInt());
                financeProgram.setCreditTierRequired(fp.path("creditTierRequired").asText(null));
                financeProgram.setMutuallyExclusiveWithCashBack(fp.path("mutuallyExclusiveWithCashBack").asBoolean(false));
                financeProgram.setNotes(nullIfEmpty(fp.path("notes").asText(null)));
                ctx.setFinanceProgram(financeProgram);
            }

            return ctx;

        } catch (Exception e) {
            log.error("Failed to parse DealContext JSON: {}", cleaned, e);
            return emptyContext();
        }
    }

    private List<String> parseStringList(JsonNode node) {
        if (node == null || node.isNull() || !node.isArray()) return List.of();
        return objectMapper.convertValue(node,
                objectMapper.getTypeFactory().constructCollectionType(List.class, String.class));
    }

    private String nullIfEmpty(String s) {
        return (s == null || s.isBlank() || "null".equalsIgnoreCase(s)) ? null : s;
    }

    private DealContext emptyContext() {
        DealContext ctx = new DealContext();
        ctx.setNationalIncentives(List.of());
        ctx.setRegionalDeals(List.of());
        ctx.setStackableIncentives(List.of());
        ctx.setMarketBenchmark("Research unavailable — verify current offers on the manufacturer's website.");
        ctx.setResearchSummary("Automated deal research could not complete. Check the manufacturer's official offers page for current incentives.");
        ctx.setResearchedAt(Instant.now().toString());
        return ctx;
    }
}
