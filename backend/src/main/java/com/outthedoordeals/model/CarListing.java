package com.outthedoordeals.model;

import lombok.Data;

/**
 * A car listing from MarketCheck inventory (or private party in Phase 4).
 * Used by CarDiscoveryService and DiscoveryController.
 */
@Data
public class CarListing {

    private String  vin;
    private Integer year;
    private String  make;
    private String  model;
    private String  trim;
    private String  condition;       // "new" | "used" | "cpo"
    private Double  price;
    private Integer mileage;
    private String  exteriorColor;

    // Dealer info (from MarketCheck)
    private String dealerId;
    private String dealerName;
    private String dealerPhone;
    private String dealerWebsite;
    private String dealerEmail;
    private String dealerAddress;
    private Double dealerDistance;  // miles from search zip code

    // Listing metadata
    private String  listingUrl;
    private String  imageUrl;
    private Integer daysOnMarket;
    private String  source;          // "marketcheck" | "private"
}
