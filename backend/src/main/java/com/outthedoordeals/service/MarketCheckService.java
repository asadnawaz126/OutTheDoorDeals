package com.outthedoordeals.service;

import com.outthedoordeals.mapper.CarListingMapper;
import com.outthedoordeals.mapper.DealerMapper;
import com.outthedoordeals.model.CarListing;
import com.outthedoordeals.model.Dealer;
import com.outthedoordeals.model.InventorySearchParams;
import com.outthedoordeals.model.marketcheck.MarketCheckDealerDto;
import com.outthedoordeals.model.marketcheck.MarketCheckListingDto;
import com.outthedoordeals.service.GeocodingService.Coordinates;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.ArrayList;
import java.util.List;

/**
 * MarketCheck API client.
 *
 * Provides:
 *   - searchInventory()  — active car listings near a zip code
 *   - searchDealers()    — franchised dealers near a zip code
 *   - countInventory()   — total matching listings (landing page preview)
 *
 * Free tier: 500 calls/month, 100-mile radius limit, 5 calls/sec.
 * API docs: https://docs.marketcheck.com
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class MarketCheckService {

    private static final int FREE_TIER_RADIUS_CAP = 100;

    @Value("${marketcheck.api.key}")
    private String apiKey;

    @Value("${marketcheck.api.url}")
    private String baseUrl;

    private final RestTemplate     restTemplate;
    private final ObjectMapper     objectMapper;
    private final CarListingMapper carListingMapper;
    private final DealerMapper     dealerMapper;
    private final GeocodingService geocodingService;

    // ─── Public methods ───────────────────────────────────────────────────────────

    public List<CarListing> searchInventory(InventorySearchParams params) {
        if (!isConfigured()) {
            log.warn("MarketCheck API key not configured — skipping inventory search");
            return List.of();
        }

        UriComponentsBuilder b = UriComponentsBuilder.fromHttpUrl(baseUrl + "/search/car/active")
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
            log.info("MarketCheck inventory search: zip={}, make={}, model={}, condition={}",
                    params.getZipCode(), params.getMake(), params.getModel(), params.getCondition());
            JsonNode root = fetch(b.build().toUriString());
            List<CarListing> listings = new ArrayList<>();
            for (JsonNode node : root.path("listings")) {
                listings.add(carListingMapper.toCarListing(objectMapper.treeToValue(node, MarketCheckListingDto.class)));
            }
            log.info("MarketCheck returned {} listings", listings.size());
            return listings;
        } catch (Exception e) {
            log.error("MarketCheck inventory search failed: {}", e.getMessage(), e);
            return List.of();
        }
    }

    public List<Dealer> searchDealers(String make, String zipCode, int radius, int rows) {
        if (!isConfigured()) {
            log.warn("MarketCheck API key not configured — skipping dealer search");
            return List.of();
        }

        UriComponentsBuilder b = UriComponentsBuilder.fromHttpUrl(baseUrl + "/dealerships/car")
                .queryParam("radius", Math.min(radius, FREE_TIER_RADIUS_CAP))
                .queryParam("rows",   rows);

        Coordinates coords = geocodingService.toCoordinates(zipCode);
        if (coords != null) {
            b.queryParam("latitude",  coords.latitude());
            b.queryParam("longitude", coords.longitude());
        } else {
            log.warn("Geocoding failed for zip={} — falling back to zip param", zipCode);
            b.queryParam("zip", zipCode);
        }

        if (make != null && !make.isBlank()) b.queryParam("make", make);

        try {
            log.info("MarketCheck dealer search: zip={}, make={}", zipCode, make);
            JsonNode root = fetch(b.build().toUriString());
            List<Dealer> dealers = new ArrayList<>();
            for (JsonNode node : root.path("mc_dealerships")) {
                dealers.add(dealerMapper.toDealer(objectMapper.treeToValue(node, MarketCheckDealerDto.class)));
            }
            log.info("MarketCheck returned {} dealers", dealers.size());
            return dealers;
        } catch (Exception e) {
            log.error("MarketCheck dealer search failed: {}", e.getMessage(), e);
            return List.of();
        }
    }

    public int countInventory(String make, String model, String zipCode, int radius) {
        if (!isConfigured()) return 0;

        UriComponentsBuilder b = UriComponentsBuilder.fromHttpUrl(baseUrl + "/search/car/active")
                .queryParam("zip",    zipCode)
                .queryParam("radius", Math.min(radius, FREE_TIER_RADIUS_CAP))
                .queryParam("rows",   1)
                .queryParam("start",  0);
        if (make  != null && !make.isBlank())  b.queryParam("make",  make);
        if (model != null && !model.isBlank()) b.queryParam("model", model);

        try {
            return fetch(b.build().toUriString()).path("num_found").asInt(0);
        } catch (Exception e) {
            log.error("MarketCheck count failed: {}", e.getMessage(), e);
            return 0;
        }
    }

    // ─── Helpers ──────────────────────────────────────────────────────────────────

    private JsonNode fetch(String url) throws Exception {
        String authedUrl = UriComponentsBuilder.fromUriString(url)
                .queryParam("api_key", apiKey)
                .build().toUriString();
        ResponseEntity<String> res = restTemplate.getForEntity(authedUrl, String.class);
        return objectMapper.readTree(res.getBody());
    }

    private boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank() && !apiKey.startsWith("your-");
    }
}
