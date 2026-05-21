package com.outthedoordeals.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * Converts a US zip code to lat/lon using Nominatim (OpenStreetMap).
 * No API key required. Rate limit: 1 req/sec — acceptable for our usage pattern.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class GeocodingService {

    private static final String NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;

    public record Coordinates(double latitude, double longitude) {}

    public Coordinates toCoordinates(String zipCode) {
        String url = UriComponentsBuilder.fromHttpUrl(NOMINATIM_URL)
                .queryParam("postalcode", zipCode)
                .queryParam("country", "us")
                .queryParam("format", "json")
                .queryParam("limit", 1)
                .build().toUriString();

        try {
            HttpHeaders headers = new HttpHeaders();
            headers.set("User-Agent", "OutTheDoorDeals/1.0 (nawaz.asad126@gmail.com)");
            ResponseEntity<String> res = restTemplate.exchange(
                    url, HttpMethod.GET, new HttpEntity<>(headers), String.class);

            JsonNode results = objectMapper.readTree(res.getBody());
            if (results.isArray() && !results.isEmpty()) {
                double lat = results.get(0).path("lat").asDouble();
                double lon = results.get(0).path("lon").asDouble();
                log.debug("Geocoded zip={} → lat={}, lon={}", zipCode, lat, lon);
                return new Coordinates(lat, lon);
            }
        } catch (Exception e) {
            log.warn("Geocoding failed for zip={}: {}", zipCode, e.getMessage());
        }

        return null;
    }
}
