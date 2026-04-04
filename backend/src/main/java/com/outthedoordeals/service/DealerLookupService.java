package com.outthedoordeals.service;

import com.outthedoordeals.model.Dealer;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Finds franchised dealerships near a customer's zip code using the Google Places API,
 * then attempts to discover their internet sales email address by:
 *   1. Fetching the dealer's contact page and scanning for mailto: links / email patterns
 *   2. Falling back to common internet sales email patterns (internet@, sales@, etc.)
 *
 * Flow:
 *   Text Search  →  Place Details (per result)  →  Email Discovery (per dealer)
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class DealerLookupService {

    private static final String PLACES_TEXT_SEARCH_URL =
            "https://maps.googleapis.com/maps/api/place/textsearch/json";
    private static final String PLACES_DETAILS_URL =
            "https://maps.googleapis.com/maps/api/place/details/json";

    // Paths to try on dealer website for contact email
    private static final String[] CONTACT_PATHS = {
            "/contact", "/contact-us", "/contacts", "/about",
            "/dealer-info", "/about-us", "/internet-sales"
    };

    // Common internet sales email prefixes used by dealers
    private static final String[] EMAIL_PREFIXES = {
            "internet", "sales", "internetsales", "isales",
            "internetmanager", "newcar", "newcars"
    };

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("[a-zA-Z0-9._%+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]{2,}");

    @Value("${google.places.api.key}")
    private String placesApiKey;

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;

    /**
     * Find franchised dealerships for a given make near a zip code.
     *
     * @param make      Car make, e.g. "Toyota"
     * @param zipCode   Customer's zip code
     * @param maxResults Max dealers to return (capped at 20)
     * @return List of Dealer objects, sorted by rating descending
     */
    public List<Dealer> findDealers(String make, String zipCode, int maxResults) {
        log.info("Looking up {} dealers near {}", make, zipCode);

        List<String> placeIds = textSearch(make, zipCode, Math.min(maxResults, 20));
        List<Dealer> dealers = new ArrayList<>();

        for (String placeId : placeIds) {
            try {
                Dealer dealer = fetchPlaceDetails(placeId);
                if (dealer != null) {
                    discoverEmail(dealer);
                    dealers.add(dealer);
                }
            } catch (Exception e) {
                log.warn("Failed to fetch details for placeId {}: {}", placeId, e.getMessage());
            }
        }

        dealers.sort((a, b) -> {
            double ratingA = a.getRating() != null ? a.getRating() : 0;
            double ratingB = b.getRating() != null ? b.getRating() : 0;
            return Double.compare(ratingB, ratingA);
        });

        log.info("Found {} {} dealers near {}. {} have emails.",
                dealers.size(), make, zipCode,
                dealers.stream().filter(d -> !"not_found".equals(d.getEmailSource())).count());

        return dealers;
    }

    // ─── Google Places Text Search ────────────────────────────────────────────────

    private List<String> textSearch(String make, String zipCode, int maxResults) {
        String query = make + " car dealer near " + zipCode;

        URI uri = UriComponentsBuilder.fromHttpUrl(PLACES_TEXT_SEARCH_URL)
                .queryParam("query", query)
                .queryParam("type", "car_dealer")
                .queryParam("key", placesApiKey)
                .build()
                .toUri();

        try {
            ResponseEntity<String> response = restTemplate.getForEntity(uri, String.class);
            if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) {
                log.error("Places Text Search failed: {}", response.getStatusCode());
                return List.of();
            }

            JsonNode root = objectMapper.readTree(response.getBody());
            String status = root.path("status").asText();

            if (!"OK".equals(status) && !"ZERO_RESULTS".equals(status)) {
                log.error("Places API error status: {} — {}",
                        status, root.path("error_message").asText(""));
                return List.of();
            }

            List<String> placeIds = new ArrayList<>();
            for (JsonNode result : root.path("results")) {
                if (placeIds.size() >= maxResults) break;
                String placeId = result.path("place_id").asText(null);
                if (placeId != null) placeIds.add(placeId);
            }
            return placeIds;

        } catch (Exception e) {
            log.error("Text search failed: {}", e.getMessage());
            return List.of();
        }
    }

    // ─── Google Places Details ────────────────────────────────────────────────────

    private Dealer fetchPlaceDetails(String placeId) {
        URI uri = UriComponentsBuilder.fromHttpUrl(PLACES_DETAILS_URL)
                .queryParam("place_id", placeId)
                .queryParam("fields", "place_id,name,formatted_address,formatted_phone_number,website,rating,user_ratings_total")
                .queryParam("key", placesApiKey)
                .build()
                .toUri();

        try {
            ResponseEntity<String> response = restTemplate.getForEntity(uri, String.class);
            if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) return null;

            JsonNode root = objectMapper.readTree(response.getBody());
            JsonNode result = root.path("result");
            if (result.isMissingNode()) return null;

            Dealer dealer = new Dealer();
            dealer.setPlaceId(result.path("place_id").asText(null));
            dealer.setName(result.path("name").asText(null));
            dealer.setAddress(result.path("formatted_address").asText(null));
            dealer.setPhone(result.path("formatted_phone_number").asText(null));
            dealer.setWebsite(normalizeUrl(result.path("website").asText(null)));

            if (!result.path("rating").isMissingNode())
                dealer.setRating(result.path("rating").asDouble());
            if (!result.path("user_ratings_total").isMissingNode())
                dealer.setUserRatingsTotal(result.path("user_ratings_total").asInt());

            return dealer;

        } catch (Exception e) {
            log.warn("Failed to fetch place details for {}: {}", placeId, e.getMessage());
            return null;
        }
    }

    // ─── Email Discovery ──────────────────────────────────────────────────────────

    private void discoverEmail(Dealer dealer) {
        if (dealer.getWebsite() == null) {
            dealer.setEmailSource("not_found");
            return;
        }

        // Step 1: scrape contact pages for a real email
        String scraped = scrapeEmailFromSite(dealer.getWebsite());
        if (scraped != null) {
            dealer.setEmail(scraped);
            dealer.setEmailSource("scraped");
            return;
        }

        // Step 2: try common email prefixes using the dealer's domain
        String domain = extractDomain(dealer.getWebsite());
        if (domain != null) {
            for (String prefix : EMAIL_PREFIXES) {
                String candidate = prefix + "@" + domain;
                dealer.setEmail(candidate);
                dealer.setEmailSource("pattern");
                return; // return the first pattern — user can correct if it bounces
            }
        }

        dealer.setEmailSource("not_found");
    }

    private String scrapeEmailFromSite(String baseUrl) {
        // Try homepage first, then common contact paths
        String[] urlsToTry = new String[CONTACT_PATHS.length + 1];
        urlsToTry[0] = baseUrl;
        for (int i = 0; i < CONTACT_PATHS.length; i++) {
            urlsToTry[i + 1] = baseUrl.replaceAll("/$", "") + CONTACT_PATHS[i];
        }

        for (String url : urlsToTry) {
            try {
                HttpHeaders headers = new HttpHeaders();
                headers.set("User-Agent", "Mozilla/5.0 (compatible; CarDealAI/1.0)");
                HttpEntity<Void> entity = new HttpEntity<>(headers);

                ResponseEntity<String> response = restTemplate.exchange(
                        url, HttpMethod.GET, entity, String.class);

                if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) continue;

                String body = response.getBody();

                // Prefer mailto: links — these are intentional contact addresses
                Pattern mailtoPattern = Pattern.compile("mailto:([a-zA-Z0-9._%+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]{2,})");
                Matcher mailtoMatcher = mailtoPattern.matcher(body);
                while (mailtoMatcher.find()) {
                    String email = mailtoMatcher.group(1).toLowerCase();
                    if (isInternetSalesEmail(email)) return email;
                }

                // Fall back to any email pattern in the page
                Matcher emailMatcher = EMAIL_PATTERN.matcher(body);
                while (emailMatcher.find()) {
                    String email = emailMatcher.group().toLowerCase();
                    if (isInternetSalesEmail(email)) return email;
                }

            } catch (Exception e) {
                // Silently skip — dealer site may block bots, have SSL issues, etc.
                log.debug("Could not scrape {}: {}", url, e.getMessage());
            }
        }
        return null;
    }

    private boolean isInternetSalesEmail(String email) {
        if (email.contains("noreply") || email.contains("no-reply")) return false;
        if (email.contains("privacy") || email.contains("legal")) return false;
        if (email.endsWith(".png") || email.endsWith(".jpg")) return false; // false positive from img src

        for (String prefix : EMAIL_PREFIXES) {
            if (email.startsWith(prefix)) return true;
        }
        // Also accept generic "contact@" or "info@" as fallback
        return email.startsWith("contact@") || email.startsWith("info@");
    }

    // ─── Helpers ──────────────────────────────────────────────────────────────────

    private String extractDomain(String url) {
        try {
            URI uri = new URI(url);
            String host = uri.getHost();
            if (host == null) return null;
            return host.startsWith("www.") ? host.substring(4) : host;
        } catch (Exception e) {
            return null;
        }
    }

    private String normalizeUrl(String url) {
        if (url == null) return null;
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            return "https://" + url;
        }
        return url;
    }
}
