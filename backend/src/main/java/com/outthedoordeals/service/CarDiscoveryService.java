package com.outthedoordeals.service;

import com.outthedoordeals.model.CarListing;
import com.outthedoordeals.model.InventorySearchParams;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.*;

/**
 * NLP query parsing and AI alternative suggestions via Claude.
 *
 * parseNaturalLanguageQuery() — turns free-text like "used SUV under $20k near 75034"
 *   into a structured InventorySearchParams object. Claude extracts what it can; missing
 *   fields are left null and MarketCheck does a broader search.
 *
 * suggestAlternatives() — given a selected CarListing, Claude suggests 2-3 vehicles
 *   the buyer should consider, with reasoning. Shown as a dismissible card before
 *   the user commits to the intake form.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class CarDiscoveryService {

    @Value("${anthropic.api.key}")
    private String apiKey;

    @Value("${anthropic.api.url}")
    private String apiUrl;

    @Value("${anthropic.model}")
    private String model;

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;

    // ─── Public methods ───────────────────────────────────────────────────────────

    /**
     * Parse a natural language car search query into structured params.
     * Example: "used Honda Accord under $18k near 10001" →
     *   { make: "Honda", model: "Accord", condition: "used", maxPrice: 18000, zipCode: "10001" }
     */
    public InventorySearchParams parseNaturalLanguageQuery(String query) {
        String prompt = String.format("""
                Extract car search parameters from this natural language query: "%s"

                Return ONLY a valid JSON object — no markdown, no explanation outside the JSON:
                {
                  "make": "<string or null>",
                  "model": "<string or null>",
                  "bodyType": "<suv|sedan|truck|minivan|coupe|hatchback|convertible or null>",
                  "condition": "<new|used|cpo or null>",
                  "minYear": <integer or null>,
                  "maxYear": <integer or null>,
                  "minPrice": <number or null>,
                  "maxPrice": <number or null>,
                  "maxMileage": <integer or null>,
                  "zipCode": "<5-digit string or null>",
                  "radiusMiles": <25|50|100 or null>
                }

                Only extract what is explicitly stated or strongly implied. Set unknown fields to null.
                """, query);

        try {
            String raw = callClaude(prompt, 400);
            String cleaned = stripMarkdown(raw);
            return objectMapper.readValue(cleaned, InventorySearchParams.class);
        } catch (Exception e) {
            log.error("NLP query parsing failed for '{}': {}", query, e.getMessage());
            return new InventorySearchParams(); // broad search, caller must validate zipCode
        }
    }

    /**
     * Suggest 2-3 alternative vehicles to the selected CarListing.
     * Claude reasons about reliability, common issues, and price-to-value.
     * Returns a list of maps: [{ year, make, model, reason }]
     */
    public List<Map<String, Object>> suggestAlternatives(CarListing selected) {
        String prompt = String.format("""
                A car buyer is considering this vehicle:
                  %d %s %s %s
                  Condition: %s
                  Price: $%.0f
                  Mileage: %s

                Suggest 2-3 alternative vehicles they should consider before proceeding.
                For each alternative:
                  - Pick a comparable year range and price point
                  - Give a concise 1-2 sentence reason (reliability, known issues with the selected car, better value, etc.)

                Return ONLY a valid JSON array:
                [
                  {
                    "year": <integer — representative year, e.g. 2019>,
                    "make": "<string>",
                    "model": "<string>",
                    "reason": "<why this is worth considering instead or alongside>"
                  }
                ]

                No markdown, no explanation outside the JSON.
                """,
                selected.getYear(),
                selected.getMake(),
                selected.getModel(),
                selected.getTrim() != null ? selected.getTrim() : "",
                selected.getCondition() != null ? selected.getCondition() : "used",
                selected.getPrice()    != null ? selected.getPrice()    : 0.0,
                selected.getMileage()  != null ? selected.getMileage() + " miles" : "new");

        try {
            String raw = callClaude(prompt, 800);
            String cleaned = stripMarkdown(raw);
            JsonNode array = objectMapper.readTree(cleaned);
            List<Map<String, Object>> result = new ArrayList<>();
            for (JsonNode node : array) {
                Map<String, Object> alt = new LinkedHashMap<>();
                alt.put("year",   node.path("year").asInt());
                alt.put("make",   node.path("make").asText());
                alt.put("model",  node.path("model").asText());
                alt.put("reason", node.path("reason").asText());
                result.add(alt);
            }
            return result;
        } catch (Exception e) {
            log.error("Alternative suggestions failed: {}", e.getMessage());
            return List.of();
        }
    }

    // ─── Claude HTTP ──────────────────────────────────────────────────────────────

    private String callClaude(String userMessage, int maxTokens) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("x-api-key", apiKey);
        headers.set("anthropic-version", "2023-06-01");

        Map<String, Object> body = Map.of(
                "model",      model,
                "max_tokens", maxTokens,
                "messages",   List.of(Map.of("role", "user", "content", userMessage))
        );

        ResponseEntity<String> response = restTemplate.exchange(
                apiUrl, HttpMethod.POST, new HttpEntity<>(body, headers), String.class);

        if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) {
            throw new RuntimeException("Anthropic API error: " + response.getStatusCode());
        }

        try {
            JsonNode root = objectMapper.readTree(response.getBody());
            return root.path("content").get(0).path("text").asText();
        } catch (Exception e) {
            throw new RuntimeException("Failed to parse Anthropic response", e);
        }
    }

    private String stripMarkdown(String raw) {
        return raw.trim()
                .replaceAll("(?s)^```json\\s*", "")
                .replaceAll("(?s)^```\\s*",     "")
                .replaceAll("```$",             "")
                .trim();
    }
}
