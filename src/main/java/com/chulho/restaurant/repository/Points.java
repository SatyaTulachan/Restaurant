package com.chulho.restaurant.repository;

import java.math.BigDecimal;

/** Projections for native aggregate queries. */
public final class Points {
    private Points() {}

    public interface Revenue {
        Integer getBucket();
        BigDecimal getRevenue();
    }

    public interface Count {
        Integer getBucket();
        Long getTotal();
    }

    public interface ItemSales {
        String getName();
        Long getQuantity();
        BigDecimal getRevenue();
    }
}
