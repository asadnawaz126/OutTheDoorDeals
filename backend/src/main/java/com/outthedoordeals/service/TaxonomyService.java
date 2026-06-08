package com.outthedoordeals.service;

import com.outthedoordeals.model.TaxonomyItem;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Caches MarketCheck make/model/trim facets so the dropdown UI doesn't burn API quota.
 *
 * Cache key examples:
 *   "makes"
 *   "models:BMW"
 *   "trims:BMW|3 Series"
 *
 * Entries expire after 24h. Misses are fetched lazily and shared across all callers
 * (a stampede on cold cache is acceptable — empirically a few requests per make/model).
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class TaxonomyService {

    private static final Duration TTL = Duration.ofHours(24);

    private final MarketCheckService marketCheckService;
    private final Map<String, Entry> cache = new ConcurrentHashMap<>();

    public List<TaxonomyItem> getMakes() {
        return load("makes", () -> marketCheckService.fetchFacet("make", null, null));
    }

    public List<TaxonomyItem> getModels(String make) {
        if (make == null || make.isBlank()) return List.of();
        return load("models:" + make, () -> marketCheckService.fetchFacet("model", make, null));
    }

    public List<TaxonomyItem> getTrims(String make, String model) {
        if (make == null || make.isBlank() || model == null || model.isBlank()) return List.of();
        return load("trims:" + make + "|" + model,
                () -> marketCheckService.fetchFacet("trim", make, model));
    }

    /** Year facet — optionally narrowed by make and/or model. Used to bound the /discover year dropdowns. */
    public List<TaxonomyItem> getYears(String make, String model) {
        String key = "years:" + (make == null ? "" : make) + "|" + (model == null ? "" : model);
        return load(key, () -> marketCheckService.fetchFacet("year", make, model));
    }

    private List<TaxonomyItem> load(String key, java.util.function.Supplier<List<TaxonomyItem>> fetch) {
        Entry cached = cache.get(key);
        if (cached != null && Instant.now().isBefore(cached.expiresAt)) {
            return cached.items;
        }
        List<TaxonomyItem> items = fetch.get();
        if (!items.isEmpty()) {
            cache.put(key, new Entry(items, Instant.now().plus(TTL)));
        }
        log.info("Taxonomy {}: {} items (cache {})", key, items.size(),
                cached == null ? "miss" : "stale");
        return items;
    }

    private record Entry(List<TaxonomyItem> items, Instant expiresAt) {}
}
