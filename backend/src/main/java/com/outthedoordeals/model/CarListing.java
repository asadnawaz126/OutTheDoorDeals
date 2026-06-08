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
    private Double  msrp;             // sticker price when available — used for the "price read"
    private Integer mileage;
    private String  exteriorColor;

    // "Price read" — quick classification of price vs. MSRP for the UI chip.
    // Computed by PriceReadService.
    private String  priceReadLabel;   // human-readable: "$2,433 over MSRP" / "Fair price" / "$520 below market"
    private String  priceReadTone;    // "over" | "fair" | "under" — drives chip color on the frontend
    private Double  priceReadDelta;   // signed: positive = above MSRP, negative = below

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
