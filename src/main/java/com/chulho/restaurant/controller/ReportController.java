package com.chulho.restaurant.controller;

import com.chulho.restaurant.dto.Dtos.*;
import com.chulho.restaurant.service.ReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

/** Sales analytics. ADMIN only (enforced in SecurityConfig). Dates are Asia/Kathmandu calendar dates. */
@RestController
@RequestMapping("/api/reports")
@RequiredArgsConstructor
public class ReportController {

    private final ReportService reportService;

    /** Inclusive range. Use from == to for a single day. */
    @GetMapping("/summary")
    public SalesSummary summary(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return reportService.summary(from, to);
    }

    @GetMapping("/hourly")
    public List<SalesPoint> hourly(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return reportService.hourly(date);
    }

    @GetMapping("/daily")
    public List<SalesPoint> daily(@RequestParam int year, @RequestParam int month) {
        return reportService.daily(year, month);
    }

    @GetMapping("/monthly")
    public List<SalesPoint> monthly(@RequestParam int year) {
        return reportService.monthly(year);
    }

    @GetMapping("/items")
    public List<ItemSalesRow> items(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                    @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                    @RequestParam(defaultValue = "50") int limit) {
        return reportService.topItems(from, to, limit);
    }
}
