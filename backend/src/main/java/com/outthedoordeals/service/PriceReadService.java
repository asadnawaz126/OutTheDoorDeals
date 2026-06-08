package com.outthedoordeals.service;

import com.outthedoordeals.model.CarListing;
import org.springframework.stereotype.Service;

import java.text.NumberFormat;
import java.util.Locale;

/**
 * Computes the "price read" — the small chip on every listing card and the
 * banner on the detail page that turns price vs. MSRP into a one-line judgment.
 *
 * Reads:
 *   - "over"   →  listed > MSRP by more than $200
 *   - "fair"   →  within ±$200 of MSRP
 *   - "under"  →  listed < MSRP by more than $200
 *
 * When MSRP isn't known, returns no read (the chip is hidden). The threshold
 * is intentionally small — dealers can sit "over" by a couple hundred dollars
 * with no real negotiating gap and we don't want to flag that as leverage.
 */
@Service
public class PriceReadService {

    private static final double THRESHOLD = 200.0;
    private static final NumberFormat USD = NumberFormat.getCurrencyInstance(Locale.US);
    static { USD.setMaximumFractionDigits(0); }

    public void annotate(CarListing l) {
        if (l == null || l.getPrice() == null || l.getMsrp() == null || l.getMsrp() <= 0) return;
        double delta = l.getPrice() - l.getMsrp();
        l.setPriceReadDelta(delta);
        if (delta > THRESHOLD) {
            l.setPriceReadTone("over");
            l.setPriceReadLabel(USD.format(delta) + " over MSRP");
        } else if (delta < -THRESHOLD) {
            l.setPriceReadTone("under");
            l.setPriceReadLabel(USD.format(-delta) + " below market");
        } else {
            l.setPriceReadTone("fair");
            l.setPriceReadLabel("Fair price");
        }
    }
}
