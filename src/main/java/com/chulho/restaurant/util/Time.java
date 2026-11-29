package com.chulho.restaurant.util;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;

/** The restaurant's business clock. Everything is stored as Asia/Kathmandu wall-clock time. */
public final class Time {
    public static final ZoneId ZONE = ZoneId.of("Asia/Kathmandu");

    private Time() {}

    public static LocalDateTime now() {
        return LocalDateTime.now(ZONE);
    }

    public static LocalDate today() {
        return LocalDate.now(ZONE);
    }
}
