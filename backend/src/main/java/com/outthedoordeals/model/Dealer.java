package com.outthedoordeals.model;

import lombok.Data;

/**
 * A franchised car dealership near the customer's zip code.
 * Populated by DealerLookupService via Google Places API + contact page scraping.
 */
@Data
public class Dealer {

    private String placeId;         // Google Places ID (unique)
    private String name;            // e.g. "Cherry Hill Toyota"
    private String address;         // formatted address
    private String phone;           // formatted phone number
    private String website;         // dealer website URL
    private String email;           // internet sales email (if found)
    private String emailSource;     // "scraped" | "pattern" | "not_found"
    private Double distanceMiles;   // approximate distance from customer zip
    private Double rating;          // Google rating (0-5)
    private Integer userRatingsTotal;
}
