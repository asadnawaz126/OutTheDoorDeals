package com.outthedoordeals.model.marketcheck;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class MarketCheckDealerDto {
    @JsonProperty("mc_dealer_id")
    private String mcDealerId;

    @JsonProperty("seller_name")
    private String sellerName;

    private String street;
    private String city;
    private String state;
    private String zip;

    @JsonProperty("seller_phone")
    private String sellerPhone;

    @JsonProperty("inventory_url")
    private String inventoryUrl;

    @JsonProperty("seller_email")
    private String sellerEmail;
}
