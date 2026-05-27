package com.outthedoordeals.model.marketcheck;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.Data;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class MarketCheckDealerInfoDto {
    private String id;
    private String name;
    private String phone;
    private String website;
    private String email;
    private String street;
    private String city;
    private String state;
    private String zip;
}
