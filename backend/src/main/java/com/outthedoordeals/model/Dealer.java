package com.outthedoordeals.model;

import lombok.Data;

/**
 * A franchised car dealership near the customer's zip code.
 * Populated by MarketCheckService.
 */
@Data
public class Dealer {

    private String  dealerId;        // MarketCheck dealer ID
    private String  name;
    private String  address;
    private String  phone;
    private String  website;
    private String  email;           // internet sales email (if provided by MarketCheck)
    private String  emailSource;     // "marketcheck" | "not_found"
    private Double  distanceMiles;
    private Double  rating;
    private Integer userRatingsTotal;
}
