package com.chulho.restaurant;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import java.util.TimeZone;

@SpringBootApplication
public class RestaurantApplication {

    public static void main(String[] args) {
        // The restaurant's business timezone; timestamps are stored as Kathmandu wall-clock time.
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kathmandu"));
        SpringApplication.run(RestaurantApplication.class, args);
    }
}
