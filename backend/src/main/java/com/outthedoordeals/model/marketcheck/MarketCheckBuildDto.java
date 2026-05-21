package com.outthedoordeals.model.marketcheck;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class MarketCheckBuildDto {
    private Integer year;
    private String  make;
    private String  model;
    private String  trim;

    @JsonProperty("ext_color_generic")
    private String extColorGeneric;
}
