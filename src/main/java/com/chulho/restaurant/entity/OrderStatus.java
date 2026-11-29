package com.chulho.restaurant.entity;

/** Kitchen / service lifecycle. Payment is tracked separately in {@link PaymentStatus}. */
public enum OrderStatus {
    PENDING,
    PREPARING,
    READY,
    SERVED,
    CANCELLED
}
