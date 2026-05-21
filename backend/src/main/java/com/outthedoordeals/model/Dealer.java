package com.outthedoordeals.model;

import lombok.Data;

/**
 * A franchised car dealership from the MarketCheck /v2/dealerships/car response.
 */
@Data
public class Dealer {

    private String dealerId;
    private String name;
    private String address;
    private String phone;
    private String website;
    private String email;
    private String emailSource;  // "marketcheck" | "not_found"
}
