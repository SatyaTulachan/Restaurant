package com.chulho.restaurant.service;

import com.chulho.restaurant.dto.Dtos.ItemSalesRow;
import com.chulho.restaurant.dto.Dtos.SalesPoint;
import com.chulho.restaurant.dto.Dtos.SalesSummary;
import com.chulho.restaurant.exception.BusinessException;
import com.chulho.restaurant.repository.OrderItemRepository;
import com.chulho.restaurant.repository.OrderRepository;
import com.chulho.restaurant.repository.PaymentRepository;
import com.chulho.restaurant.repository.Points;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Month;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.IntStream;

/**
 * All figures come from SQL aggregates.
 * Revenue = money actually collected (payments, by payment time).
 * Item sales = items on fully paid orders (by the time the order was settled), at their snapshot prices.
 * Cancelled orders never count.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReportService {

    private final PaymentRepository paymentRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;

    /** Inclusive date range, e.g. from == to for a single day. */
    public SalesSummary summary(LocalDate from, LocalDate to) {
        validate(from, to);
        LocalDateTime s = from.atStartOfDay();
        LocalDateTime e = to.plusDays(1).atStartOfDay();

        BigDecimal collected = paymentRepository.collected(s, e);
        long paidOrders = orderRepository.countPaid(s, e);
        BigDecimal paidValue = orderRepository.paidOrdersValue(s, e);
        BigDecimal avg = paidOrders > 0
                ? paidValue.divide(BigDecimal.valueOf(paidOrders), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        Long items = orderItemRepository.itemsSold(s, e);

        return new SalesSummary(collected, orderRepository.countCreated(s, e), paidOrders,
                items == null ? 0 : items, orderRepository.pendingAmount(s, e),
                orderRepository.countCancelled(s, e), avg);
    }

    public List<SalesPoint> hourly(LocalDate date) {
        LocalDateTime s = date.atStartOfDay();
        LocalDateTime e = s.plusDays(1);
        return merge(paymentRepository.collectedByHour(s, e), orderRepository.createdByHour(s, e),
                IntStream.rangeClosed(0, 23).boxed().toList(), b -> String.format("%02d:00", b));
    }

    public List<SalesPoint> daily(int year, int month) {
        YearMonth ym = YearMonth.of(year, month);
        LocalDateTime s = ym.atDay(1).atStartOfDay();
        LocalDateTime e = ym.plusMonths(1).atDay(1).atStartOfDay();
        return merge(paymentRepository.collectedByDay(s, e), orderRepository.createdByDay(s, e),
                IntStream.rangeClosed(1, ym.lengthOfMonth()).boxed().toList(), String::valueOf);
    }

    public List<SalesPoint> monthly(int year) {
        LocalDateTime s = LocalDate.of(year, 1, 1).atStartOfDay();
        LocalDateTime e = LocalDate.of(year + 1, 1, 1).atStartOfDay();
        return merge(paymentRepository.collectedByMonth(s, e), orderRepository.createdByMonth(s, e),
                IntStream.rangeClosed(1, 12).boxed().toList(),
                b -> Month.of(b).getDisplayName(TextStyle.SHORT, Locale.ENGLISH));
    }

    public List<ItemSalesRow> topItems(LocalDate from, LocalDate to, int limit) {
        validate(from, to);
        List<Points.ItemSales> rows = orderItemRepository.itemSales(from.atStartOfDay(), to.plusDays(1).atStartOfDay());
        List<ItemSalesRow> result = new ArrayList<>();
        int rank = 1;
        for (Points.ItemSales r : rows) {
            if (rank > Math.max(1, limit)) break;
            result.add(new ItemSalesRow(rank++, r.getName(), r.getQuantity() == null ? 0 : r.getQuantity(),
                    r.getRevenue() == null ? BigDecimal.ZERO : r.getRevenue()));
        }
        return result;
    }

    // ---- helpers ----

    private List<SalesPoint> merge(List<Points.Revenue> revenue, List<Points.Count> orders,
                                   List<Integer> buckets, java.util.function.Function<Integer, String> label) {
        Map<Integer, BigDecimal> rev = new HashMap<>();
        revenue.forEach(r -> rev.put(r.getBucket(), r.getRevenue()));
        Map<Integer, Long> cnt = new HashMap<>();
        orders.forEach(o -> cnt.put(o.getBucket(), o.getTotal()));
        return buckets.stream()
                .map(b -> new SalesPoint(b, label.apply(b), rev.getOrDefault(b, BigDecimal.ZERO), cnt.getOrDefault(b, 0L)))
                .toList();
    }

    private void validate(LocalDate from, LocalDate to) {
        if (from == null || to == null) {
            throw BusinessException.badRequest("Both from and to dates are required");
        }
        if (to.isBefore(from)) {
            throw BusinessException.badRequest("The end date is before the start date");
        }
    }
}
