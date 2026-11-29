package com.chulho.restaurant.repository;

import com.chulho.restaurant.entity.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    Optional<Payment> findByIdempotencyKey(String idempotencyKey);

    List<Payment> findByOrderIdOrderByIdAsc(Long orderId);

    // ---- report aggregates: collected money, by payment time ----

    @Query(nativeQuery = true, value =
            "select coalesce(sum(p.amount), 0) from payments p where p.paid_at >= :s and p.paid_at < :e")
    BigDecimal collected(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    @Query(nativeQuery = true, value =
            "select hour(p.paid_at) as bucket, coalesce(sum(p.amount), 0) as revenue from payments p " +
            "where p.paid_at >= :s and p.paid_at < :e group by hour(p.paid_at)")
    List<Points.Revenue> collectedByHour(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    @Query(nativeQuery = true, value =
            "select day(p.paid_at) as bucket, coalesce(sum(p.amount), 0) as revenue from payments p " +
            "where p.paid_at >= :s and p.paid_at < :e group by day(p.paid_at)")
    List<Points.Revenue> collectedByDay(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    @Query(nativeQuery = true, value =
            "select month(p.paid_at) as bucket, coalesce(sum(p.amount), 0) as revenue from payments p " +
            "where p.paid_at >= :s and p.paid_at < :e group by month(p.paid_at)")
    List<Points.Revenue> collectedByMonth(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);
}
