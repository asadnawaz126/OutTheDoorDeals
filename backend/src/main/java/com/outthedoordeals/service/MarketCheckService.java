package com.outthedoordeals.service;

import com.outthedoordeals.model.CarListing;
import com.outthedoordeals.model.Dealer;
import com.outthedoordeals.model.InventorySearchParams;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.ArrayList;
import java.util.List;

/**
 * MarketCheck API client — replaces DealerLookupService (Google Places).
 *
 * Provides:
 *   - searchInventory()   — active car listings near a zip code
 *   - searchDealers()     — franchised dealers near a zip code (for /api/dealers)
 *   - countInventory()    — total matching listings (used by landing page preview)
 *
 * Free tier: 500 calls/month, 100-mile radius limit, 5 calls/sec.
 * API docs: https://docs.marketcheck.com
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class MarketCheckService {

    private static final String BASE_URL = "https://marketcheck-prod.apigee.net/v1";
    private static final int    FREE_TIER_RADIUS_CAP = 100;

    @Value("${marketcheck.api.key}")
    private String apiKey;

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;

    // ─── Private helpers ─────────────────────────────────────────────────────────

    /** API key in header, never in URL, to avoid log/proxy leakage. */
    private HttpEntity<Void> authHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.set("x-api-key", apiKey);
        return new HttpEntity<>(headers);
    }

    private String get(String url) {
        ResponseEntity<String> res = restTemplate.exchange(url, HttpMethod.GET, authHeaders(), String.class);
        return res.getBody();
    }

    // ─── Public methods ───────────────────────────────────────────────────────────

    /**
     * Search active inventory using structured params.
     * Returns up to 20 listings; cap at free-tier radius limit.
     */
    public List<CarListing> searchInventory(InventorySearchParams params) {
        if (!isConfigured()) {
            log.warn("MarketCheck API key not configured — skipping inventory search");
            return List.of();
        }

        UriComponentsBuilder b = UriComponentsBuilder.fromHttpUrl(BASE_URL + "/search")
                .queryParam("rows", 20)
                .queryParam("start", 0);

        if (params.getZipCode()     != null) b.queryParam("zip",       params.getZipCode());
        if (params.getRadiusMiles() != null) b.queryParam("radius",    Math.min(params.getRadiusMiles(), FREE_TIER_RADIUS_CAP));
        if (params.getMake()        != null) b.queryParam("make",      params.getMake());
        if (params.getModel()       != null) b.queryParam("model",     params.getModel());
        if (params.getCondition()   != null) b.queryParam("car_type",  params.getCondition());
        if (params.getMinYear()     != null) b.queryParam("year_min",  params.getMinYear());
        if (params.getMaxYear()     != null) b.queryParam("year_max",  params.getMaxYear());
        if (params.getMinPrice()    != null) b.queryParam("price_min", params.getMinPrice().intValue());
        if (params.getMaxPrice()    != null) b.queryParam("price_max", params.getMaxPrice().intValue());
        if (params.getMaxMileage()  != null) b.queryParam("miles_max", params.getMaxMileage());
        if (params.getBodyType()    != null) b.queryParam("body_type", params.getBodyType());

        try {
            String url = b.build().toUriString();
            log.info("MarketCheck inventory search: zip={}, make={}, model={}, condition={}",
                    params.getZipCode(), params.getMake(), params.getModel(), params.getCondition());
            String response = get(url);
            if (response == null) return List.of();
            JsonNode root = objectMapper.readTree(response);
            List<CarListing> listings = parseListings(root.path("listings"));
            log.info("MarketCheck returned {} listings", listings.size());
            return listings;
        } catch (Exception e) {
            log.error("MarketCheck inventory search failed: {}", e.getMessage(), e);
            return List.of();
        }
    }

    /**
     * Find franchised dealers near a zip code.
     * Used by DealerController as primary source (replaces Google Places).
     */
    public List<Dealer> searchDealers(String make, String zipCode, int radius) {
        if (!isConfigured()) {
            log.warn("MarketCheck API key not configured — skipping dealer search");
            return List.of();
        }

        UriComponentsBuilder b = UriComponentsBuilder.fromHttpUrl(BASE_URL + "/dealer/search")
                .queryParam("zip",    zipCode)
                .queryParam("radius", Math.min(radius, FREE_TIER_RADIUS_CAP))
                .queryParam("rows",   20);
        if (make != null && !make.isBlank()) b.queryParam("make", make);

        try {
            log.info("MarketCheck dealer search: zip={}, make={}", zipCode, make);
            String response = get(b.build().toUriString());
            if (response == null) return List.of();
            JsonNode root = objectMapper.readTree(response);
            List<Dealer> dealers = parseDealers(root);
            log.info("MarketCheck returned {} dealers", dealers.size());
            return dealers;
        } catch (Exception e) {
            log.error("MarketCheck dealer search failed: {}", e.getMessage(), e);
            return List.of();
        }
    }

    /**
     * Returns the total number of matching listings for a make/model near a zip.
     * Used by SearchController for the landing page preview widget.
     * Costs 1 API call (rows=1 to minimize data transfer).
     */
    public int countInventory(String make, String model, String zipCode, int radius) {
        if (!isConfigured()) return 0;

        UriComponentsBuilder b = UriComponentsBuilder.fromHttpUrl(BASE_URL + "/search")
                .queryParam("zip",    zipCode)
                .queryParam("radius", Math.min(radius, FREE_TIER_RADIUS_CAP))
                .queryParam("rows",   1)
                .queryParam("start",  0);
        if (make  != null && !make.isBlank())  b.queryParam("make",  make);
        if (model != null && !model.isBlank()) b.queryParam("model", model);

        try {
            String response = get(b.build().toUriString());
            if (response == null) return 0;
            JsonNode root = objectMapper.readTree(response);
            return root.path("num_found").asInt(0);
        } catch (Exception e) {
            log.error("MarketCheck count failed: {}", e.getMessage(), e);
            return 0;
        }
    }

    // ─── Parsers ──────────────────────────────────────────────────────────────────

    private List<CarListing> parseListings(JsonNode listingsNode) {
        List<CarListing> listings = new ArrayList<>();
        if (listingsNode == null || !listingsNode.isArray()) return listings;

        for (JsonNode node : listingsNode) {
            try {
                CarListing listing = new CarListing();
                listing.setVin(node.path("vin").asText(null));

                JsonNode build = node.path("build");
                listing.setYear(build.path("year").asInt(0));
                listing.setMake(build.path("make").asText(null));
                listing.setModel(build.path("model").asText(null));
                listing.setTrim(build.path("trim").asText(null));
                listing.setExteriorColor(build.path("ext_color_generic").asText(null));

                String carType = node.path("car_type").asText(null);
                listing.setCondition(carType != null ? carType : "used");

                listing.setPrice(node.path("price").asDouble(0));
                listing.setMileage(node.path("miles").asInt(0));
                listing.setDaysOnMarket(node.path("dom").asInt(0));

                JsonNode dealer = node.path("dealer");
                listing.setDealerId(dealer.path("id").asText(null));
                listing.setDealerName(dealer.path("name").asText(null));
                listing.setDealerPhone(dealer.path("phone").asText(null));
                String street = dealer.path("street").asText("");
                String city   = dealer.path("city").asText("");
                String state  = dealer.path("state").asText("");
                listing.setDealerAddress((street + ", " + city + ", " + state).strip().replaceAll("^,\\s*|,\\s*$", ""));

                JsonNode photoLinks = node.path("media").path("photo_links");
                if (photoLinks.isArray() && photoLinks.size() > 0) {
                    listing.setImageUrl(photoLinks.get(0).asText(null));
                }

                listing.setSource("marketcheck");
                listings.add(listing);
            } catch (Exception e) {
                log.warn("Skipped malformed listing: {}", e.getMessage());
            }
        }
        return listings;
    }

    private List<Dealer> parseDealers(JsonNode root) {
        List<Dealer> dealers = new ArrayList<>();
        // MarketCheck may return a top-level array or { dealers: [...] }
        JsonNode arr = root.isArray() ? root : root.path("dealers");
        if (!arr.isArray()) return dealers;

        for (JsonNode node : arr) {
            try {
                Dealer dealer = new Dealer();
                dealer.setPlaceId(node.path("id").asText(null));  // repurpose placeId for MarketCheck dealer ID
                dealer.setName(node.path("name").asText(null));

                String street = node.path("street").asText("");
                String city   = node.path("city").asText("");
                String state  = node.path("state").asText("");
                String zip    = node.path("zip").asText("");
                dealer.setAddress((street + ", " + city + ", " + state + " " + zip).strip());

                dealer.setPhone(node.path("phone").asText(null));
                dealer.setWebsite(node.path("website").asText(null));

                String email = node.path("email").asText(null);
                if (email != null && !email.isBlank()) {
                    dealer.setEmail(email);
                    dealer.setEmailSource("scraped");
                } else {
                    dealer.setEmailSource("not_found");
                }

                dealers.add(dealer);
            } catch (Exception e) {
                log.warn("Skipped malformed dealer: {}", e.getMessage());
            }
        }
        return dealers;
    }

    // ─── Helpers ──────────────────────────────────────────────────────────────────

    private boolean isConfigured() {
        return apiKey != null
                && !apiKey.isBlank()
                && !apiKey.startsWith("your-");
    }
}
