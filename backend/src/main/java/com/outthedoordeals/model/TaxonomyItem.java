package com.outthedoordeals.model;

import lombok.AllArgsConstructor;
import lombok.Data;

/** One bucket in a MarketCheck taxonomy facet response (a make, model, or trim with its listing count). */
@Data
@AllArgsConstructor
public class TaxonomyItem {
    private String name;
    private int    count;
}
