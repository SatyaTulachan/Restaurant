package com.chulho.restaurant.repository;

import com.chulho.restaurant.entity.OrderItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {

    boolean existsByMenuItemId(Long menuItemId);

    /** Item sales only count fully paid, non-cancelled orders, by the time the order was settled. */
    @Query(nativeQuery = true, value =
            "select coalesce(sum(oi.quantity), 0) from order_items oi join orders o on o.id = oi.order_id " +
            "where o.payment_status = 'PAID' and o.status <> 'CANCELLED' and o.paid_at >= :s and o.paid_at < :e")
    Long itemsSold(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);

    @Query(nativeQuery = true, value =
            "select coalesce(oi.item_name, 'Unknown') as name, sum(oi.quantity) as quantity, " +
            "sum(oi.quantity * oi.unit_price) as revenue " +
            "from order_items oi join orders o on o.id = oi.order_id " +
            "where o.payment_status = 'PAID' and o.status <> 'CANCELLED' and o.paid_at >= :s and o.paid_at < :e " +
            "group by coalesce(oi.item_name, 'Unknown') order by quantity desc, revenue desc")
    List<Points.ItemSales> itemSales(@Param("s") LocalDateTime s, @Param("e") LocalDateTime e);
}
