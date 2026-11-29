package com.chulho.restaurant.service;

import com.chulho.restaurant.dto.Dtos.ActiveOrderSummary;
import com.chulho.restaurant.dto.Dtos.TableResponse;
import com.chulho.restaurant.entity.*;
import com.chulho.restaurant.exception.BusinessException;
import com.chulho.restaurant.exception.ResourceNotFoundException;
import com.chulho.restaurant.repository.OrderRepository;
import com.chulho.restaurant.repository.RestaurantTableRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class RestaurantTableService {

    private final RestaurantTableRepository tableRepository;
    private final OrderRepository orderRepository;

    @Transactional(readOnly = true)
    public List<TableResponse> getAll() {
        return tableRepository.findAllByOrderByTableNumberAsc().stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public TableResponse getResponse(Long id) {
        return toResponse(getById(id));
    }

    public RestaurantTable getById(Long id) {
        return tableRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Table not found: " + id));
    }

    public RestaurantTable getByIdForUpdate(Long id) {
        return tableRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Table not found: " + id));
    }

    public Optional<Order> findOpenOrder(Long tableId) {
        return orderRepository.findFirstByTable_IdAndStatusNotAndPaymentStatusNotOrderByIdDesc(
                tableId, OrderStatus.CANCELLED, PaymentStatus.PAID);
    }

    private TableResponse toResponse(RestaurantTable t) {
        ActiveOrderSummary summary = findOpenOrder(t.getId())
                .map(o -> new ActiveOrderSummary(o.getId(), o.getStatus(), o.getPaymentStatus(),
                        o.getTotalAmount(), o.getAmountPaid(), o.getCreatedAt(),
                        o.getItems().stream().mapToInt(OrderItem::getQuantity).sum()))
                .orElse(null);
        return new TableResponse(t.getId(), t.getTableNumber(), t.getCapacity(), t.getStatus(), summary);
    }

    /**
     * Single source of truth for table status, derived from the table's open order:
     * none -> AVAILABLE, served but unpaid -> AWAITING_PAYMENT, otherwise OCCUPIED.
     */
    public void sync(RestaurantTable table) {
        TableStatus status = findOpenOrder(table.getId())
                .map(o -> o.getStatus() == OrderStatus.SERVED ? TableStatus.AWAITING_PAYMENT : TableStatus.OCCUPIED)
                .orElse(TableStatus.AVAILABLE);
        if (table.getStatus() != status) {
            table.setStatus(status);
            tableRepository.save(table);
        }
    }

    @Transactional
    public RestaurantTable create(RestaurantTable table) {
        table.setId(null);
        table.setStatus(TableStatus.AVAILABLE);
        assertNumberFree(table.getTableNumber(), null);
        return tableRepository.save(table);
    }

    @Transactional
    public RestaurantTable update(Long id, RestaurantTable updated) {
        RestaurantTable existing = getById(id);
        assertNumberFree(updated.getTableNumber(), id);
        existing.setTableNumber(updated.getTableNumber());
        existing.setCapacity(updated.getCapacity());
        return tableRepository.save(existing);
    }

    /** Manual release for a table with no open order (e.g. cleaned up after walk-outs). */
    @Transactional
    public TableResponse release(Long id) {
        RestaurantTable table = getByIdForUpdate(id);
        if (findOpenOrder(id).isPresent()) {
            throw BusinessException.conflict("Table " + table.getTableNumber()
                    + " still has an unpaid order. Pay or cancel it first.");
        }
        table.setStatus(TableStatus.AVAILABLE);
        tableRepository.save(table);
        return toResponse(table);
    }

    @Transactional
    public void delete(Long id) {
        RestaurantTable table = getById(id);
        if (orderRepository.existsByTable_Id(id)) {
            throw BusinessException.conflict("Table " + table.getTableNumber()
                    + " has order history and can't be deleted.");
        }
        tableRepository.delete(table);
    }

    private void assertNumberFree(Integer number, Long ignoreId) {
        boolean taken = tableRepository.findAll().stream()
                .anyMatch(t -> t.getTableNumber().equals(number) && !t.getId().equals(ignoreId));
        if (taken) {
            throw BusinessException.conflict("Table " + number + " already exists");
        }
    }
}
