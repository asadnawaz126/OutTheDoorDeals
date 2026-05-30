package com.outthedoordeals.model;

import lombok.Data;

/**
 * Structured parameters for a MarketCheck inventory search.
 * Populated either by the filter form (direct) or by CarDiscoveryService NLP parsing.
 */
@Data
public class InventorySearchParams {

    private String  make;
    private String  model;
    private String  trim;           // optional — exact MarketCheck trim string (e.g., "M340i")
    private String  bodyType;       // suv | sedan | truck | minivan | coupe | hatchback | convertible
    private String  condition;      // new | used | cpo
    private Integer minYear;
    private Integer maxYear;
    private Double  minPrice;
    private Double  maxPrice;
    private Integer maxMileage;
    private String  zipCode;
    private Integer radiusMiles;    // 25 | 50 | 100 (free tier cap: 100 miles)
    private Integer rows;           // results per request (default 20, MarketCheck cap: 50)
}
