package com.chulho.restaurant.repository;

import com.chulho.restaurant.entity.OrderModificationHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OrderModificationHistoryRepository extends JpaRepository<OrderModificationHistory, Long> {
    List<OrderModificationHistory> findByOrderIdOrderByIdAsc(Long orderId);
}
