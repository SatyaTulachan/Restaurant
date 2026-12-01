package com.chulho.restaurant.repository;

import com.chulho.restaurant.entity.Order;
import com.chulho.restaurant.entity.OrderStatus;
import com.chulho.restaurant.entity.PaymentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<Order, Long> {

    /**
     * Row lock so concurrent edits / payments on the same order are serialised.
     * Native "for update" (not JPA's PESSIMISTIC_WRITE) because Hibernate emits "for update of <alias>",
     * which MySQL-compatible databases such as TiDB reject.
     */
    @Query(value = "select * from orders where id = :id for update", nativeQuery = true)
    Optional<Order> findByIdForUpdate(@Param("id") Long id);

    /** The table's open order: not cancelled and not fully paid. */
    Optional<Order> findFirstByTable_IdAndStatusNotAndPaymentStatusNotOrderByIdDesc(
            Long tableId, OrderStatus status, PaymentStatus paymentStatus);

    List<Order> findByStatusInOrderByCreatedAtAsc(Collection<OrderStatus> statuses);

    boolean existsByTable_Id(Long tableId);

    /** Billing queue: open (non-cancelled) orders that still owe money. */
    List<Order> findByStatusNotAndPaymentStatusInOrderByCreatedAtAsc(
            OrderStatus status, Collection<PaymentStatus> paymentStatuses);

    // ---- filtered history. All parameters are non-null: '' / 0 / wide dates mean "no filter". ----

    @Query(nativeQuery = true, value =
            "select o.* from orders o where " +
            "(:orderId = 0 or o.id = :orderId) and " +
            "(:tableId = 0 or o.table_id = :tableId) and " +
            "(:status = '' or o.status = :status) and " +
            "(:paymentStatus = '' or o.payment_status = :paymentStatus) and " +
            "o.created_at >= :s and o.created_at < :e " +
            "order by o.created_at desc, o.id desc limit :lim offset :off")
    List<Order> search(@Param("orderId") long orderId, @Param("tableId") long tableId,
                       @Param("status") String status, @Param("paymentStatus") String paymentStatus,
                       @Param("s") LocalDateTime s, @Param("e") LocalDateTime e,
                       @Param("lim") int limit, @Param("off") int offset);

    @Query(nativeQuery = true, value =
            "select count(*) from orders o where " +
            "(:orderId = 0 or o.id = :orderId) and " +
            "(:tableId = 0 or o.table_id = :tableId) and " +
            "(:status = '' or o.status = :status) and " +
            "(:paymentStatus = '' or o.payment_status = :paymentStatus) and " +
            "o.created_at >= :s and o.created_at < :e")
    long searchCount(@Param("orderId") long orderId, @Param("tableId") long tableId,
                     @Param("status") String status, @Param("paymentStatus") String paymentStatus,
                     @Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    // ---- report aggregates ----

    @Query(nativeQuery = true, value =
            "select count(*) from orders where created_at >= :s and created_at < :e and status <> 'CANCELLED'")
    long countCreated(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    @Query(nativeQuery = true, value =
            "select count(*) from orders where payment_status = 'PAID' and status <> 'CANCELLED' " +
            "and paid_at >= :s and paid_at < :e")
    long countPaid(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    @Query(nativeQuery = true, value =
            "select count(*) from orders where status = 'CANCELLED' and cancelled_at >= :s and cancelled_at < :e")
    long countCancelled(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    @Query(nativeQuery = true, value =
            "select coalesce(sum(total_amount - amount_paid), 0) from orders where created_at >= :s " +
            "and created_at < :e and status <> 'CANCELLED' and payment_status <> 'PAID'")
    BigDecimal pendingAmount(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    @Query(nativeQuery = true, value =
            "select coalesce(sum(total_amount), 0) from orders where payment_status = 'PAID' " +
            "and status <> 'CANCELLED' and paid_at >= :s and paid_at < :e")
    BigDecimal paidOrdersValue(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    @Query(nativeQuery = true, value =
            "select hour(created_at) as bucket, count(*) as total from orders " +
            "where created_at >= :s and created_at < :e and status <> 'CANCELLED' group by hour(created_at)")
    List<Points.Count> createdByHour(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    @Query(nativeQuery = true, value =
            "select day(created_at) as bucket, count(*) as total from orders " +
            "where created_at >= :s and created_at < :e and status <> 'CANCELLED' group by day(created_at)")
    List<Points.Count> createdByDay(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    @Query(nativeQuery = true, value =
            "select month(created_at) as bucket, count(*) as total from orders " +
            "where created_at >= :s and created_at < :e and status <> 'CANCELLED' group by month(created_at)")
    List<Points.Count> createdByMonth(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);
}
