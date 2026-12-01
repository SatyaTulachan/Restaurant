package com.chulho.restaurant.repository;

import com.chulho.restaurant.entity.RestaurantTable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface RestaurantTableRepository extends JpaRepository<RestaurantTable, Long> {
    List<RestaurantTable> findAllByOrderByTableNumberAsc();

    /**
     * Serialises concurrent "create order" requests for the same table.
     * Native "for update" because Hibernate's "for update of <alias>" is rejected by TiDB.
     */
    @Query(value = "select * from restaurant_tables where id = :id for update", nativeQuery = true)
    Optional<RestaurantTable> findByIdForUpdate(@Param("id") Long id);
}
