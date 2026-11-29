package com.chulho.restaurant.dto;

import com.chulho.restaurant.entity.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Request / response shapes for the API. */
public final class Dtos {
    private Dtos() {}

    // ---------- requests ----------

    public record LoginRequest(@NotBlank String username, @NotBlank String password) {}

    public record ChangePasswordRequest(@NotBlank String currentPassword,
                                        @NotBlank @Size(min = 6, max = 100) String newPassword) {}

    public record CreateUserRequest(
            @NotBlank @Size(min = 3, max = 60) @Pattern(regexp = "[A-Za-z0-9._-]+", message = "Username may only contain letters, digits, . _ -") String username,
            @NotBlank @Size(min = 6, max = 100) String password,
            @NotBlank @Size(max = 120) String fullName,
            @NotNull Role role) {}

    public record UpdateUserRequest(
            @NotBlank @Size(max = 120) String fullName,
            @NotNull Role role,
            @NotNull Boolean active,
            @Size(min = 6, max = 100) String newPassword) {}

    public record PaymentRequest(
            @NotNull @DecimalMin(value = "0.01", message = "Amount must be greater than zero") @Digits(integer = 10, fraction = 2) BigDecimal amount,
            @NotNull PaymentMethod method,
            @NotBlank @Size(max = 64) String idempotencyKey) {}

    public record CancelRequest(@Size(max = 300) String reason) {}

    public record QuantityRequest(@NotNull @Min(1) @Max(99) Integer quantity) {}

    public record AddItemsRequest(@NotEmpty @Valid List<OrderItemRequest> items) {}

    // ---------- responses ----------

    public record UserResponse(Long id, String username, String fullName, Role role, boolean active) {
        public static UserResponse of(AppUser u) {
            return new UserResponse(u.getId(), u.getUsername(), u.getFullName(), u.getRole(), Boolean.TRUE.equals(u.getActive()));
        }
    }

    public record OrderItemResponse(Long id, Long menuItemId, String name, int quantity,
                                    BigDecimal unitPrice, BigDecimal lineTotal) {
        public static OrderItemResponse of(OrderItem i) {
            String name = i.getItemName() != null ? i.getItemName() : i.getMenuItem().getName();
            return new OrderItemResponse(i.getId(), i.getMenuItem().getId(), name, i.getQuantity(),
                    i.getUnitPrice(), i.getLineTotal());
        }
    }

    public record OrderResponse(Long id, Long tableId, Integer tableNumber, OrderStatus status,
                                PaymentStatus paymentStatus, BigDecimal totalAmount, BigDecimal amountPaid,
                                BigDecimal balance, String notes, LocalDateTime createdAt, String createdBy,
                                LocalDateTime paidAt, LocalDateTime cancelledAt, String cancelledBy,
                                String cancelReason, int itemCount, List<OrderItemResponse> items) {
        public static OrderResponse of(Order o) {
            List<OrderItemResponse> items = o.getItems().stream().map(OrderItemResponse::of).toList();
            int count = o.getItems().stream().mapToInt(OrderItem::getQuantity).sum();
            return new OrderResponse(o.getId(), o.getTable().getId(), o.getTable().getTableNumber(),
                    o.getStatus(), o.getPaymentStatus(), o.getTotalAmount(), o.getAmountPaid(), o.getBalance(),
                    o.getNotes(), o.getCreatedAt(), o.getCreatedBy(), o.getPaidAt(), o.getCancelledAt(),
                    o.getCancelledBy(), o.getCancelReason(), count, items);
        }
    }

    public record OrderPage(List<OrderResponse> items, long total, int page, int size) {}

    public record PaymentResponse(Long id, Long orderId, BigDecimal amount, PaymentMethod method,
                                  LocalDateTime paidAt, String receivedBy) {
        public static PaymentResponse of(Payment p) {
            return new PaymentResponse(p.getId(), p.getOrder().getId(), p.getAmount(), p.getMethod(),
                    p.getPaidAt(), p.getReceivedBy());
        }
    }

    public record HistoryResponse(Long id, String action, String details, String performedBy, LocalDateTime createdAt) {
        public static HistoryResponse of(OrderModificationHistory h) {
            return new HistoryResponse(h.getId(), h.getAction(), h.getDetails(), h.getPerformedBy(), h.getCreatedAt());
        }
    }

    public record ActiveOrderSummary(Long id, OrderStatus status, PaymentStatus paymentStatus,
                                     BigDecimal totalAmount, BigDecimal amountPaid, LocalDateTime createdAt,
                                     int itemCount) {}

    public record TableResponse(Long id, Integer tableNumber, Integer capacity, TableStatus status,
                                ActiveOrderSummary activeOrder) {}

    // ---------- reports ----------

    public record SalesSummary(BigDecimal collectedRevenue, long totalOrders, long paidOrders,
                               long itemsSold, BigDecimal pendingAmount, long cancelledOrders,
                               BigDecimal averageOrderValue) {}

    public record SalesPoint(int bucket, String label, BigDecimal revenue, long orders) {}

    public record ItemSalesRow(int rank, String name, long quantity, BigDecimal revenue) {}
}
