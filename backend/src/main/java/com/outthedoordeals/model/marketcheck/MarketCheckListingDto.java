package com.outthedoordeals.model.marketcheck;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class MarketCheckListingDto {
    private String                  vin;
    private MarketCheckBuildDto     build;

    @JsonProperty("car_type")
    private String carType;

    private Double                  price;
    private Double                  msrp;          // sticker price, when MarketCheck has it
    private Integer                 miles;
    private Integer                 dom;
    private MarketCheckDealerInfoDto dealer;
    private MarketCheckMediaDto     media;

    // Deep link to the vehicle detail page on the dealer's own site.
    @JsonProperty("vdp_url")
    private String vdpUrl;
}
