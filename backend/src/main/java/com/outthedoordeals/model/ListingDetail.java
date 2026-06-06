package com.outthedoordeals.model;

import java.util.Map;

/**
 * Combined detail payload for the /listings/{vin} page:
 * the active inventory listing + optional NeoVIN spec decode.
 *
 * `specs` is a flat-ish key/value map of what NeoVIN returned (msrp, mpg_city,
 * engine, transmission, exterior_color, etc.). When NeoVIN auth fails or the
 * VIN isn't decodable, specs is an empty map and the page still renders the
 * listing fields cleanly.
 */
public record ListingDetail(CarListing listing, Map<String, Object> specs) {}
