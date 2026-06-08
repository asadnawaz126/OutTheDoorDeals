package com.outthedoordeals.service;

import com.outthedoordeals.mapper.CarListingMapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.outthedoordeals.model.CarListing;
import com.outthedoordeals.model.Dealer;
import com.outthedoordeals.model.InventorySearchParams;
import com.outthedoordeals.model.ListingDetail;
import com.outthedoordeals.model.TaxonomyItem;
import com.outthedoordeals.model.marketcheck.MarketCheckListingDto;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/**
 * MarketCheck API client.
 *
 * Provides:
 *   - searchInventory()             — active car listings near a zip code
 *   - searchDealersWithInventory()  — dealers that have the specific car in stock
 *   - getListingByVin()             — single active listing for the detail page
 *   - previewCounts()               — vehicle + distinct-dealer counts (landing page preview)
 *
 * Free tier: 500 calls/month, 100-mile radius limit, 5 calls/sec.
 * API docs: https://docs.marketcheck.com
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class MarketCheckService {

    private static final int FREE_TIER_RADIUS_CAP = 100;
    private static final int MAX_ROWS             = 50;   // MarketCheck per-request cap
    private static final int DEFAULT_ROWS         = 20;
    private static final int DEALER_SCAN_ROWS     = 50;   // wider scan so dedup yields more dealers

    @Value("${marketcheck.api.key}")
    private String apiKey;

    @Value("${marketcheck.api.url}")
    private String baseUrl;

    private final RestTemplate     restTemplate;
    private final ObjectMapper     objectMapper;
    private final CarListingMapper carListingMapper;
    private final PriceReadService priceReadService;

    // ─── Public methods ───────────────────────────────────────────────────────────

    public List<CarListing> searchInventory(InventorySearchParams params) {
        if (!isConfigured()) {
            log.warn("MarketCheck API key not configured — skipping inventory search");
            return List.of();
        }

        List<CarListing> listings = runInventorySearch(params, false);
        // MarketCheck stores e.g. "M340i" as a trim of model "3 Series" — if the term
        // matched no model, retry it as a trim before giving up. Only safe when the
        // caller hasn't already specified a separate trim (otherwise we'd collide).
        if (listings.isEmpty() && hasText(params.getModel()) && !hasText(params.getTrim())) {
            listings = runInventorySearch(params, true);
        }
        return listings;
    }

    private List<CarListing> runInventorySearch(InventorySearchParams params, boolean modelAsTrim) {
        int rows = params.getRows() != null ? Math.min(params.getRows(), MAX_ROWS) : DEFAULT_ROWS;

        UriComponentsBuilder b = UriComponentsBuilder.fromHttpUrl(baseUrl + "/search/car/active")
                .queryParam("rows", rows)
                .queryParam("start", 0);

        // Nearest-first so the dealer dedup keeps the closest listing per dealer
        if (params.getZipCode() != null) {
            b.queryParam("zip", params.getZipCode());
            b.queryParam("sort_by", "dist").queryParam("sort_order", "asc");
        }
        if (params.getRadiusMiles() != null) b.queryParam("radius",    Math.min(params.getRadiusMiles(), FREE_TIER_RADIUS_CAP));
        if (hasText(params.getMake()))      b.queryParam("make",     params.getMake());
        if (hasText(params.getModel()))     b.queryParam(modelAsTrim ? "trim" : "model", params.getModel());
        if (hasText(params.getTrim()))      b.queryParam("trim",     params.getTrim());
        if (hasText(params.getCondition())) b.queryParam("car_type", params.getCondition());
        String year = yearParam(params.getMinYear(), params.getMaxYear());
        if (year != null)                    b.queryParam("year",         year);
        String priceRange = rangeParam(params.getMinPrice(), params.getMaxPrice());
        if (priceRange != null)              b.queryParam("price_range",  priceRange);
        if (params.getMaxMileage()  != null)  b.queryParam("miles_range",  "0-" + params.getMaxMileage());
        if (hasText(params.getBodyType()))    b.queryParam("body_type",    params.getBodyType());

        try {
            log.info("MarketCheck inventory search: zip={}, make={}, {}={}, condition={}, year={}",
                    params.getZipCode(), params.getMake(), modelAsTrim ? "trim" : "model",
                    params.getModel(), params.getCondition(), year);
            JsonNode root = fetch(b.build().toUriString());
            List<CarListing> listings = new ArrayList<>();
            for (JsonNode node : root.path("listings")) {
                CarListing l = carListingMapper.toCarListing(objectMapper.treeToValue(node, MarketCheckListingDto.class));
                normalizeCondition(l);
                priceReadService.annotate(l);
                listings.add(l);
            }
            log.info("MarketCheck returned {} listings", listings.size());
            return listings;
        } catch (Exception e) {
            log.error("MarketCheck inventory search failed: {}", e.getMessage(), e);
            return List.of();
        }
    }

    /**
     * Returns dealers that actually have the specified vehicle in stock near zipCode.
     * Uses inventory search and deduplicates by dealer ID, preserving distance order.
     */
    public List<Dealer> searchDealersWithInventory(String make, String model, String trim,
                                                    Integer year, String condition,
                                                    String zipCode, int radius) {
        InventorySearchParams params = new InventorySearchParams();
        params.setMake(make);
        params.setModel(model);
        params.setTrim(trim);
        if (year != null) {
            params.setMinYear(year);
            params.setMaxYear(year);
        }
        params.setCondition(condition);
        params.setZipCode(zipCode);
        params.setRadiusMiles(radius);
        params.setRows(DEALER_SCAN_ROWS);

        return searchInventory(params).stream()
                .filter(l -> l.getDealerId() != null && l.getDealerName() != null)
                .collect(Collectors.toMap(
                        CarListing::getDealerId,
                        this::toDealer,
                        (existing, dupe) -> existing,  // keep first (closest, since sorted by dist)
                        LinkedHashMap::new
                ))
                .values().stream()
                .toList();
    }

    private Dealer toDealer(CarListing l) {
        Dealer d = new Dealer();
        d.setDealerId(l.getDealerId());
        d.setName(l.getDealerName());
        d.setAddress(l.getDealerAddress());
        d.setPhone(l.getDealerPhone());
        d.setWebsite(l.getDealerWebsite());
        d.setEmail(l.getDealerEmail());
        boolean hasEmail = l.getDealerEmail() != null && !l.getDealerEmail().isBlank();
        d.setEmailSource(hasEmail ? "marketcheck" : "not_found");
        return d;
    }

    /** Landing-page preview counts: matching vehicles and the distinct dealers carrying them. */
    public record PreviewCounts(int vehicleCount, int dealerCount) {}

    public PreviewCounts previewCounts(String make, String model, String trim,
                                       Integer year, String zipCode, int radius) {
        if (!isConfigured()) return new PreviewCounts(0, 0);

        PreviewCounts counts = runPreviewCounts(make, model, trim, year, zipCode, radius, false);
        // Defensive fallback for legacy/NLP callers that may pass a trim term in the model slot
        // (the cascading-dropdown UI sends model and trim correctly and skips this path).
        if (counts.vehicleCount() == 0 && hasText(model) && !hasText(trim)) {
            counts = runPreviewCounts(make, model, trim, year, zipCode, radius, true);
        }
        return counts;
    }

    private PreviewCounts runPreviewCounts(String make, String model, String trim, Integer year,
                                           String zipCode, int radius, boolean modelAsTrim) {
        UriComponentsBuilder b = UriComponentsBuilder.fromHttpUrl(baseUrl + "/search/car/active")
                .queryParam("zip",    zipCode)
                .queryParam("radius", Math.min(radius, FREE_TIER_RADIUS_CAP))
                .queryParam("rows",   1)
                .queryParam("start",  0)
                .queryParam("facets", "dealer_id");   // distinct-dealer buckets for an honest dealer count
        if (hasText(make)) b.queryParam("make", make);
        if (hasText(model)) b.queryParam(modelAsTrim ? "trim" : "model", model);
        if (hasText(trim))  b.queryParam("trim", trim);
        if (year != null)   b.queryParam("year", year);

        try {
            JsonNode root = fetch(b.build().toUriString());
            int vehicleCount = root.path("num_found").asInt(0);
            JsonNode buckets = root.path("facets").path("dealer_id");
            int dealerCount  = buckets.isArray() ? buckets.size() : 0;
            if (dealerCount == 0 && vehicleCount > 0) dealerCount = Math.max(1, vehicleCount / 7); // fallback estimate
            return new PreviewCounts(vehicleCount, dealerCount);
        } catch (Exception e) {
            log.error("MarketCheck preview counts failed: {}", e.getMessage(), e);
            return new PreviewCounts(0, 0);
        }
    }

    /**
     * Full detail-page payload: the active listing plus NeoVIN spec decode
     * (MSRP, engine, MPG, colors, features). Either piece can be empty if the
     * underlying call returns nothing or fails — the page renders what's present.
     */
    public ListingDetail getListingDetailByVin(String vin) {
        CarListing listing = getListingByVin(vin);
        if (listing == null) return null;
        Map<String, Object> specs = fetchNeoVinSpecs(vin);
        // Backfill MSRP from NeoVIN if the listing didn't carry it, then recompute
        // the price read so the detail page banner reflects the richer signal.
        if (listing.getMsrp() == null) {
            Double specMsrp = readNumber(specs.get("msrp"));
            if (specMsrp == null) specMsrp = readNumber(specs.get("msrp_amount"));
            if (specMsrp != null && specMsrp > 0) {
                listing.setMsrp(specMsrp);
                priceReadService.annotate(listing);
            }
        }
        return new ListingDetail(listing, specs);
    }

    private static Double readNumber(Object v) {
        if (v == null) return null;
        if (v instanceof Number n) return n.doubleValue();
        if (v instanceof String s && !s.isBlank()) {
            try { return Double.parseDouble(s); } catch (NumberFormatException ignored) { return null; }
        }
        return null;
    }

    /** NeoVIN spec decode — returns a flat-ish JSON-as-map, or empty on failure. */
    private Map<String, Object> fetchNeoVinSpecs(String vin) {
        if (!isConfigured() || vin == null || vin.isBlank()) return Map.of();
        String url = baseUrl + "/decode/car/neovin/" + vin + "/specs";
        try {
            JsonNode root = fetch(url);
            // NeoVIN error shape: {"message": "..."} with no vehicle fields
            if (root.has("message") && root.size() == 1) {
                log.info("NeoVIN specs unavailable for {}: {}", vin, root.path("message").asText());
                return Map.of();
            }
            return objectMapper.convertValue(root, new TypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            log.error("NeoVIN fetch failed for {}: {}", vin, e.getMessage());
            return Map.of();
        }
    }

    /** Looks up a single active listing by VIN — used by the detail page (/listings/{vin}). */
    public CarListing getListingByVin(String vin) {
        if (!isConfigured() || vin == null || vin.isBlank()) return null;

        UriComponentsBuilder b = UriComponentsBuilder.fromHttpUrl(baseUrl + "/search/car/active")
                .queryParam("vin",  vin)
                .queryParam("rows", 1);

        try {
            JsonNode root = fetch(b.build().toUriString());
            for (JsonNode node : root.path("listings")) {
                CarListing l = carListingMapper.toCarListing(objectMapper.treeToValue(node, MarketCheckListingDto.class));
                normalizeCondition(l);
                priceReadService.annotate(l);
                return l;
            }
            log.info("No active listing found for VIN={}", vin);
            return null;
        } catch (Exception e) {
            log.error("MarketCheck listing-by-VIN failed (vin={}): {}", vin, e.getMessage(), e);
            return null;
        }
    }

    /**
     * Returns the buckets of a single MarketCheck facet over the entire active inventory,
     * optionally narrowed by make/model. Used by the taxonomy endpoints to populate dropdowns.
     *
     * @param facetField "make", "model", or "trim"
     * @param make       optional filter (required for model facet to be useful, for trim facet)
     * @param model      optional filter (required alongside make for trim facet)
     */
    public List<TaxonomyItem> fetchFacet(String facetField, String make, String model) {
        if (!isConfigured()) return List.of();

        UriComponentsBuilder b = UriComponentsBuilder.fromHttpUrl(baseUrl + "/search/car/active")
                .queryParam("rows",   0)
                .queryParam("facets", facetField + "|0|1000");
        if (hasText(make))  b.queryParam("make",  make);
        if (hasText(model)) b.queryParam("model", model);

        try {
            JsonNode root = fetch(b.build().toUriString());
            JsonNode buckets = root.path("facets").path(facetField);
            if (!buckets.isArray()) return List.of();
            List<TaxonomyItem> items = new ArrayList<>(buckets.size());
            for (JsonNode bucket : buckets) {
                String name = bucket.path("item").asText(null);
                int    cnt  = bucket.path("count").asInt(0);
                if (hasText(name)) items.add(new TaxonomyItem(name, cnt));
            }
            return items;
        } catch (Exception e) {
            log.error("MarketCheck facet fetch failed (field={}, make={}, model={}): {}",
                    facetField, make, model, e.getMessage(), e);
            return List.of();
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

    private static boolean hasText(String s) {
        return s != null && !s.isBlank();
    }

    /**
     * Threshold for the new-vs-used override. Demo cars, dealer-swapped units, and
     * loaner returns regularly come back from MarketCheck as "used" with single- or
     * double-digit mileage; below this odometer reading we treat the car as new so
     * the UI doesn't flag a freshly-titled vehicle as a used car.
     */
    private static final int NEW_MILEAGE_CEILING = 200;

    private static void normalizeCondition(CarListing l) {
        if (l.getMileage() != null && l.getMileage() < NEW_MILEAGE_CEILING) {
            l.setCondition("new");
        }
    }

    /**
     * MarketCheck's year filter takes a single year or a comma-separated list (year=2024,2025,2026);
     * year_min/year_max are ignored and hyphen ranges don't work, so enumerate the inclusive range.
     * Returns null when no year bound is given. The span is capped to keep the URL sane.
     */
    private static final int YEAR_SPAN_CAP = 25;

    /**
     * MarketCheck's price filter only respects `price_range=lo-hi`; bare `price_max=`
     * and `price_min=` are silently ignored. Returns null when neither bound is set.
     */
    static String rangeParam(Double min, Double max) {
        if (min == null && max == null) return null;
        int lo = min != null ? min.intValue() : 0;
        int hi = max != null ? max.intValue() : Integer.MAX_VALUE;
        return lo + "-" + hi;
    }

    static String yearParam(Integer minYear, Integer maxYear) {
        if (minYear == null && maxYear == null) return null;
        int lo = minYear != null ? minYear : maxYear;
        int hi = maxYear != null ? maxYear : minYear;
        if (lo > hi) { int t = lo; lo = hi; hi = t; }
        if (hi - lo > YEAR_SPAN_CAP) lo = hi - YEAR_SPAN_CAP;
        return IntStream.rangeClosed(lo, hi).mapToObj(Integer::toString).collect(Collectors.joining(","));
    }
}
