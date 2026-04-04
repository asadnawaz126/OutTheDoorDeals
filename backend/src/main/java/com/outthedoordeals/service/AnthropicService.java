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

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Phase 2 of the two-phase Claude pipeline.
 *
 * Builds a mode-aware negotiation package using the deal intelligence
 * collected by DealsResearchService (DealContext). Scripts reference real,
 * current incentives and are tailored to cash / finance / lease strategy.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AnthropicService {

    @Value("${anthropic.api.key}")
    private String apiKey;

    @Value("${anthropic.api.url}")
    private String apiUrl;

    @Value("${anthropic.model}")
    private String model;

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;

    /**
     * Generate a full deal package, enriched with the DealContext from Phase 1.
     */
    public DealPackage generateDealPackage(LeadRequest lead, DealContext context) {
        String prompt = buildDealPrompt(lead, context);
        String rawResponse = callClaude(prompt);
        return parseDealPackage(rawResponse, lead, context);
    }

    /**
     * Generate a counteroffer email from a dealer's reply.
     */
    public String generateCounterOffer(String dealerReply, String currentOffer, String carSummary) {
        String prompt = String.format("""
                You are an expert car deal negotiator helping a customer buy a %s.

                The customer's current best offer is: $%s out-the-door.

                The dealer just replied with this email:
                ---
                %s
                ---

                Write a concise, professional response email that:
                1. Acknowledges their response
                2. Holds firm on or improves the customer's position
                3. Creates urgency ("I'm deciding between two dealers today")
                4. Asks for their best and final OTD price

                Keep it under 100 words. Return ONLY the email body, no subject line.
                """, carSummary, currentOffer, dealerReply);

        return callClaude(prompt);
    }

    // ─── Prompt builder ───────────────────────────────────────────────────────────

    private String buildDealPrompt(LeadRequest lead, DealContext ctx) {
        String purchaseType = lead.getPurchaseType() != null ? lead.getPurchaseType() : "cash";

        // ── Car + customer context ──
        StringBuilder sb = new StringBuilder();
        sb.append(String.format("""
                You are an expert car deal negotiator. Generate a complete negotiation package
                for the following customer.

                VEHICLE: %d %s %s %s (%s)
                PURCHASE TYPE: %s
                BUDGET: $%.0f%s
                ZIP CODE: %s
                TRADE-IN: %s
                TIMELINE: %s

                """,
                lead.getYear(), lead.getMake(), lead.getModel(), lead.getTrim(), lead.getCondition(),
                purchaseType.toUpperCase(),
                lead.getBudget(),
                lead.getMaxMonthlyPayment() != null
                        ? " | Max monthly: $" + lead.getMaxMonthlyPayment().intValue()
                        : "",
                lead.getZipCode(),
                Boolean.TRUE.equals(lead.getHasTradeIn())
                        ? "Yes — " + lead.getTradeInDetails()
                        : "No trade-in",
                lead.getTimeline()));

        // ── Inject deal intelligence ──
        sb.append("CURRENT DEAL INTELLIGENCE (use this to make scripts specific and credible):\n");

        if (!ctx.getNationalIncentives().isEmpty()) {
            sb.append("National incentives this month:\n");
            ctx.getNationalIncentives().forEach(i -> sb.append("  • ").append(i).append("\n"));
        }
        if (!ctx.getRegionalDeals().isEmpty()) {
            sb.append("Regional dealer deals in the customer's area:\n");
            ctx.getRegionalDeals().forEach(d -> sb.append("  • ").append(d).append("\n"));
        }
        if (ctx.getMarketBenchmark() != null && !ctx.getMarketBenchmark().isBlank()) {
            sb.append("Market benchmark (what buyers in this region are achieving): ")
              .append(ctx.getMarketBenchmark()).append("\n");
        }
        if (!ctx.getStackableIncentives().isEmpty()) {
            sb.append("Stackable incentives (may apply on top of other offers):\n");
            ctx.getStackableIncentives().forEach(s -> sb.append("  • ").append(s).append("\n"));
        }

        if ("lease".equals(purchaseType) && ctx.getLeaseProgram() != null) {
            LeaseProgram lp = ctx.getLeaseProgram();
            sb.append(String.format("""
                    Lease program data (%d mo / %,d mi/yr):
                      Money factor: %.5f (× 2400 = %.1f%% effective APR)
                      Residual: %.0f%% of MSRP
                      Acquisition fee: $%.0f%s%s
                    """,
                    lp.getTermMonths(), lp.getAnnualMiles(),
                    lp.getMoneyFactor(), lp.getMoneyFactor() * 2400,
                    lp.getResidualPercent(),
                    lp.getAcquisitionFee(),
                    lp.getAdvertisedPayment() != null ? "\n  Advertised program: " + lp.getAdvertisedPayment() : "",
                    lp.getNotes() != null ? "\n  Notes: " + lp.getNotes() : ""));

        } else if ("finance".equals(purchaseType) && ctx.getFinanceProgram() != null) {
            FinanceProgram fp = ctx.getFinanceProgram();
            sb.append(String.format("""
                    Finance program data:
                      Advertised APR: %.2f%% for %d months
                      Credit tier required: %s
                      Mutually exclusive with cash back: %s%s
                    """,
                    fp.getAdvertisedApr(), fp.getAdvertisedTermMonths(),
                    fp.getCreditTierRequired() != null ? fp.getCreditTierRequired() : "Tier 1",
                    fp.getMutuallyExclusiveWithCashBack() != null && fp.getMutuallyExclusiveWithCashBack() ? "Yes" : "No",
                    fp.getNotes() != null ? "\n  Notes: " + fp.getNotes() : ""));
        }

        sb.append("\n");

        // ── Task instruction ──
        sb.append("""
                Generate a complete negotiation package. Respond ONLY with a valid JSON object
                (no markdown, no backticks, no explanation outside the JSON).

                """);

        // ── Mode-specific JSON schema ──
        if ("lease".equals(purchaseType)) {
            sb.append(buildLeaseJsonSchema(lead, ctx));
        } else if ("finance".equals(purchaseType)) {
            sb.append(buildFinanceJsonSchema(lead, ctx));
        } else {
            sb.append(buildCashJsonSchema());
        }

        // ── Guidelines ──
        sb.append(buildGuidelines(purchaseType, ctx));

        return sb.toString();
    }

    private String buildCashJsonSchema() {
        return """
                {
                  "msrp": <number>,
                  "fairMarketPrice": <number>,
                  "targetPrice": <number>,
                  "walkAwayPrice": <number>,
                  "pricingRationale": "<explain the price estimates, reference any cash back incentives found>",
                  "negotiationStrategy": "<overall approach for this car/market>",
                  "scriptInitialOutreach": "<email to blast to 10-20 dealers requesting OTD price>",
                  "scriptPushback": "<email when dealer avoids giving OTD price>",
                  "scriptLeverageOffer": "<email playing dealers against each other, uses [COMPETITOR_PRICE]>",
                  "scriptFinalClose": "<email locking in the price before showing up>",
                  "redFlags": ["<fee or tactic to watch for>", ...],
                  "proTips": ["<timing or strategy tip>", ...]
                }
                """;
    }

    private String buildFinanceJsonSchema(LeadRequest lead, DealContext ctx) {
        return """
                {
                  "msrp": <number>,
                  "fairMarketPrice": <number>,
                  "targetPrice": <number>,
                  "walkAwayPrice": <number>,
                  "targetApr": <number — best APR the customer should hold out for>,
                  "maxAcceptableApr": <number — walk-away APR threshold>,
                  "aprRationale": "<why this APR target based on the finance program data above>",
                  "pricingRationale": "<explain price estimates and how APR offers interact with them>",
                  "negotiationStrategy": "<overall approach: negotiate price first, THEN lock APR>",
                  "scriptInitialOutreach": "<email requesting OTD price, does NOT mention financing yet>",
                  "scriptPushback": "<email when dealer dodges OTD price or tries to focus on payments>",
                  "scriptLeverageOffer": "<email playing dealers against each other on price, uses [COMPETITOR_PRICE]>",
                  "scriptFinalClose": "<email confirming OTD price AND the agreed APR before showing up>",
                  "scriptFinanceOffice": "<what to say in the F&I office if they try to raise the APR or push add-ons>",
                  "redFlags": ["<include APR markup tactics, payment-focus deflection>", ...],
                  "proTips": ["<include: negotiate price before mentioning how you'll pay>", ...]
                }
                """;
    }

    private String buildLeaseJsonSchema(LeadRequest lead, DealContext ctx) {
        LeaseProgram lp = ctx.getLeaseProgram();
        double mfHint = lp != null ? lp.getMoneyFactor() : 0.0;
        double residHint = lp != null ? lp.getResidualPercent() : 0.0;
        double acqHint = lp != null ? lp.getAcquisitionFee() : 0.0;

        return String.format("""
                {
                  "msrp": <number>,
                  "fairMarketPrice": <number>,
                  "targetPrice": <same as targetCapCost — the selling price to negotiate>,
                  "walkAwayPrice": <max cap cost acceptable>,
                  "targetCapCost": <number — negotiated selling price to aim for>,
                  "targetMonthlyPayment": <number — estimated monthly at target cap cost using MF %.5f and residual %.0f%%>,
                  "maxMoneyFactor": %.5f,
                  "residualPercent": %.1f,
                  "acquisitionFee": %.0f,
                  "pricingRationale": "<explain cap cost target and how the money factor/residual affect payment>",
                  "negotiationStrategy": "<key insight: negotiate cap cost as if paying cash FIRST, never discuss monthly payment on the floor>",
                  "scriptInitialOutreach": "<email asking for selling price on specific trim — mention you are leasing but focus on cap cost not payment>",
                  "scriptPushback": "<email when dealer quotes monthly payment instead of cap cost or selling price>",
                  "scriptLeverageOffer": "<email playing dealers on cap cost, uses [COMPETITOR_CAP_COST]>",
                  "scriptFinalClose": "<email confirming cap cost, money factor, residual, and acquisition fee before showing up>",
                  "scriptFinanceOffice": "<what to say in the F&I office: how to verify MF, spot MF markup, reject add-ons that inflate cap cost>",
                  "redFlags": ["<include: MF markup, payment-focus deflection, cap cost padding with add-ons>", ...],
                  "proTips": ["<include: never tell them your target payment; negotiate price as if paying cash>", ...]
                }
                """, mfHint, residHint, mfHint, residHint, acqHint);
    }

    private String buildGuidelines(String purchaseType, DealContext ctx) {
        StringBuilder g = new StringBuilder("\nGuidelines:\n");
        g.append("- Price estimates must reflect real current market conditions\n");
        g.append("- Reference specific incentives from the deal intelligence above in the scripts\n");
        g.append("- Scripts must be professional, concise (under 130 words each), and reference the specific vehicle\n");
        g.append("- Include 3-5 red flags and 3-5 pro tips\n");

        if ("lease".equals(purchaseType)) {
            g.append("- targetCapCost should be 5-8% below fair market price (cap cost = selling price)\n");
            g.append("- targetMonthlyPayment = ((targetCapCost - residualValue) / term) + ((targetCapCost + residualValue) × moneyFactor)\n");
            g.append("- Scripts must NEVER focus on monthly payment when negotiating on the floor\n");
            g.append("- The finance office script must tell the customer how to ask for the money factor explicitly\n");
        } else if ("finance".equals(purchaseType)) {
            g.append("- targetApr should be the manufacturer subvented rate if the customer likely qualifies\n");
            g.append("- Scripts must separate price negotiation from APR discussion\n");
            g.append("- The finance office script must address the dealer's incentive to inflate APR\n");
        }

        if (!ctx.getMarketBenchmark().contains("unavailable")) {
            g.append("- Market benchmark: " + ctx.getMarketBenchmark() + " — use this as the anchor\n");
        }

        return g.toString();
    }

    // ─── HTTP ─────────────────────────────────────────────────────────────────────

    private String callClaude(String userMessage) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("x-api-key", apiKey);
        headers.set("anthropic-version", "2023-06-01");

        Map<String, Object> requestBody = Map.of(
                "model", model,
                "max_tokens", 3000,
                "messages", List.of(Map.of("role", "user", "content", userMessage))
        );

        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(requestBody, headers);

        log.debug("Calling Anthropic API with model: {}", model);

        ResponseEntity<String> response = restTemplate.exchange(
                apiUrl, HttpMethod.POST, entity, String.class);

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

    // ─── Response parser ──────────────────────────────────────────────────────────

    private DealPackage parseDealPackage(String jsonResponse, LeadRequest lead, DealContext ctx) {
        String cleaned = jsonResponse.trim()
                .replaceAll("(?s)^```json\\s*", "")
                .replaceAll("(?s)^```\\s*", "")
                .replaceAll("```$", "")
                .trim();

        try {
            JsonNode json = objectMapper.readTree(cleaned);
            String purchaseType = lead.getPurchaseType() != null ? lead.getPurchaseType() : "cash";

            DealPackage pkg = new DealPackage();
            pkg.setLeadId(UUID.randomUUID().toString());
            pkg.setPurchaseType(purchaseType);
            pkg.setCarSummary(String.format("%d %s %s %s (%s)",
                    lead.getYear(), lead.getMake(), lead.getModel(),
                    lead.getTrim(), lead.getCondition()));
            pkg.setDealContext(ctx);

            // Common pricing fields
            pkg.setMsrp(json.path("msrp").asDouble());
            pkg.setFairMarketPrice(json.path("fairMarketPrice").asDouble());
            pkg.setTargetPrice(json.path("targetPrice").asDouble());
            pkg.setWalkAwayPrice(json.path("walkAwayPrice").asDouble());
            pkg.setPricingRationale(json.path("pricingRationale").asText());
            pkg.setNegotiationStrategy(json.path("negotiationStrategy").asText());

            // Scripts
            pkg.setScriptInitialOutreach(json.path("scriptInitialOutreach").asText());
            pkg.setScriptPushback(json.path("scriptPushback").asText());
            pkg.setScriptLeverageOffer(json.path("scriptLeverageOffer").asText());
            pkg.setScriptFinalClose(json.path("scriptFinalClose").asText());

            if (!json.path("scriptFinanceOffice").isMissingNode()) {
                pkg.setScriptFinanceOffice(json.path("scriptFinanceOffice").asText());
            }

            // Mode-specific fields
            if ("finance".equals(purchaseType)) {
                pkg.setTargetApr(json.path("targetApr").asDouble());
                pkg.setMaxAcceptableApr(json.path("maxAcceptableApr").asDouble());
                pkg.setAprRationale(json.path("aprRationale").asText());
            } else if ("lease".equals(purchaseType)) {
                pkg.setTargetCapCost(json.path("targetCapCost").asDouble());
                pkg.setTargetMonthlyPayment(json.path("targetMonthlyPayment").asDouble());
                pkg.setMaxMoneyFactor(json.path("maxMoneyFactor").asDouble());
                pkg.setResidualPercent(json.path("residualPercent").asDouble());
                pkg.setAcquisitionFee(json.path("acquisitionFee").asDouble());
            }

            // Lists
            pkg.setRedFlags(objectMapper.convertValue(json.path("redFlags"),
                    objectMapper.getTypeFactory().constructCollectionType(List.class, String.class)));
            pkg.setProTips(objectMapper.convertValue(json.path("proTips"),
                    objectMapper.getTypeFactory().constructCollectionType(List.class, String.class)));

            return pkg;

        } catch (Exception e) {
            log.error("Failed to parse DealPackage from Claude response: {}", cleaned, e);
            throw new RuntimeException("Failed to parse Claude's response into a deal package", e);
        }
    }
}
