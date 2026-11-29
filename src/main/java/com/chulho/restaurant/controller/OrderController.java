package com.chulho.restaurant.controller;

import com.chulho.restaurant.dto.CreateOrderRequest;
import com.chulho.restaurant.dto.Dtos.*;
import com.chulho.restaurant.entity.OrderStatus;
import com.chulho.restaurant.entity.PaymentStatus;
import com.chulho.restaurant.service.OrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/orders")
@RequiredArgsConstructor
public class OrderController {

    private final OrderService orderService;

    /** Filtered, paged order history. Newest first. */
    @GetMapping
    public OrderPage search(@RequestParam(required = false) Long orderId,
                            @RequestParam(required = false) Long tableId,
                            @RequestParam(required = false) OrderStatus status,
                            @RequestParam(required = false) PaymentStatus paymentStatus,
                            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                            @RequestParam(defaultValue = "0") int page,
                            @RequestParam(defaultValue = "25") int size) {
        return orderService.search(orderId, tableId, status, paymentStatus, from, to, page, size);
    }

    @GetMapping("/kitchen")
    public List<OrderResponse> kitchen() {
        return orderService.kitchen();
    }

    @GetMapping("/billing")
    public List<OrderResponse> billing() {
        return orderService.billing();
    }

    @GetMapping("/{id}")
    public OrderResponse getById(@PathVariable Long id) {
        return orderService.get(id);
    }

    @GetMapping("/{id}/payments")
    public List<PaymentResponse> payments(@PathVariable Long id) {
        return orderService.payments(id);
    }

    @GetMapping("/{id}/history")
    public List<HistoryResponse> history(@PathVariable Long id) {
        return orderService.history(id);
    }

    @PostMapping
    public ResponseEntity<OrderResponse> create(@Valid @RequestBody CreateOrderRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(orderService.create(request));
    }

    @PostMapping("/{id}/items")
    public OrderResponse addItems(@PathVariable Long id, @Valid @RequestBody AddItemsRequest request) {
        return orderService.addItems(id, request.items());
    }

    @PatchMapping("/{id}/items/{itemId}")
    public OrderResponse updateQuantity(@PathVariable Long id, @PathVariable Long itemId,
                                        @Valid @RequestBody QuantityRequest request) {
        return orderService.updateQuantity(id, itemId, request.quantity());
    }

    @DeleteMapping("/{id}/items/{itemId}")
    public OrderResponse removeItem(@PathVariable Long id, @PathVariable Long itemId) {
        return orderService.removeItem(id, itemId);
    }

    @PatchMapping("/{id}/status")
    public OrderResponse updateStatus(@PathVariable Long id, @RequestParam OrderStatus status) {
        return orderService.updateStatus(id, status);
    }

    @PostMapping("/{id}/cancel")
    public OrderResponse cancel(@PathVariable Long id, @Valid @RequestBody(required = false) CancelRequest request) {
        return orderService.cancel(id, request == null ? null : request.reason());
    }

    @PostMapping("/{id}/payments")
    public OrderResponse pay(@PathVariable Long id, @Valid @RequestBody PaymentRequest request) {
        return orderService.recordPayment(id, request);
    }
}
