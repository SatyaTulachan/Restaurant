package com.chulho.restaurant.service;

import com.chulho.restaurant.dto.Dtos.OrderResponse;
import com.chulho.restaurant.dto.Dtos.PaymentRequest;
import com.chulho.restaurant.entity.*;
import com.chulho.restaurant.exception.BusinessException;
import com.chulho.restaurant.repository.OrderModificationHistoryRepository;
import com.chulho.restaurant.repository.OrderRepository;
import com.chulho.restaurant.repository.PaymentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Unit tests for the money rules in OrderService: partial payments, retry safety and cancellation.
 * The repositories are mocked, so these run in milliseconds and need no database.
 * (The row lock and the unique idempotency-key constraint are enforced by MySQL; here we test the
 * service logic that sits on top of them.)
 */
@ExtendWith(MockitoExtension.class)
class OrderServicePaymentTest {

    private static final long ORDER_ID = 1L;

    @Mock OrderRepository orderRepository;
    @Mock PaymentRepository paymentRepository;
    @Mock OrderModificationHistoryRepository historyRepository;
    @Mock RestaurantTableService tableService;
    @Mock MenuItemService menuItemService;
    @InjectMocks OrderService service;

    private Order order;

    @BeforeEach
    void setUp() {
        RestaurantTable table = new RestaurantTable();
        table.setId(10L);
        table.setTableNumber(5);

        order = new Order();
        order.setId(ORDER_ID);
        order.setTable(table);
        order.setTotalAmount(new BigDecimal("100.00"));

        when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    }

    private static PaymentRequest pay(String amount, String key) {
        return new PaymentRequest(new BigDecimal(amount), PaymentMethod.CASH, key);
    }

    @Test
    @DisplayName("A partial payment marks the order PARTIALLY_PAID and keeps the balance")
    void partialPayment() {
        OrderResponse result = service.recordPayment(ORDER_ID, pay("40.00", "k1"));

        assertThat(result.paymentStatus()).isEqualTo(PaymentStatus.PARTIALLY_PAID);
        assertThat(result.amountPaid()).isEqualByComparingTo("40.00");
        assertThat(result.balance()).isEqualByComparingTo("60.00");
        assertThat(order.getPaidAt()).isNull();
        verify(paymentRepository).save(any(Payment.class));
    }

    @Test
    @DisplayName("Paying the remaining balance marks the order PAID and stamps paidAt")
    void finalPaymentSettlesOrder() {
        service.recordPayment(ORDER_ID, pay("40.00", "k1"));
        OrderResponse result = service.recordPayment(ORDER_ID, pay("60.00", "k2"));

        assertThat(result.paymentStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(result.balance()).isEqualByComparingTo("0.00");
        assertThat(order.getPaidAt()).isNotNull();
    }

    @Test
    @DisplayName("A payment larger than the balance is rejected and nothing is saved")
    void overpaymentRejected() {
        assertThatThrownBy(() -> service.recordPayment(ORDER_ID, pay("100.01", "k1")))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST))
                .hasMessageContaining("more than the remaining balance");

        verify(paymentRepository, never()).save(any());
        assertThat(order.getAmountPaid()).isEqualByComparingTo("0");
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
    }

    @Test
    @DisplayName("Retrying the same idempotency key does not charge twice")
    void duplicateKeyIsHarmless() {
        Payment existing = new Payment();
        existing.setOrder(order);
        when(paymentRepository.findByIdempotencyKey("k1")).thenReturn(Optional.of(existing));

        OrderResponse result = service.recordPayment(ORDER_ID, pay("40.00", "k1"));

        verify(paymentRepository, never()).save(any());
        assertThat(result.amountPaid()).isEqualByComparingTo("0.00");
    }

    @Test
    @DisplayName("An idempotency key already used on a different order is a conflict")
    void keyReusedOnAnotherOrder() {
        Order other = new Order();
        other.setId(99L);
        Payment existing = new Payment();
        existing.setOrder(other);
        when(paymentRepository.findByIdempotencyKey("k1")).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> service.recordPayment(ORDER_ID, pay("10.00", "k1")))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT));
        verify(paymentRepository, never()).save(any());
    }

    @Test
    @DisplayName("A cancelled order cannot take payments")
    void cannotPayCancelledOrder() {
        order.setStatus(OrderStatus.CANCELLED);

        assertThatThrownBy(() -> service.recordPayment(ORDER_ID, pay("10.00", "k1")))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT))
                .hasMessageContaining("cancelled");
        verify(paymentRepository, never()).save(any());
    }

    @Test
    @DisplayName("Cancelling an unpaid order keeps the row, records who/why and writes history")
    void cancelUnpaidOrder() {
        OrderResponse result = service.cancel(ORDER_ID, "  Customer left  ");

        assertThat(result.status()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(order.getCancelReason()).isEqualTo("Customer left");
        assertThat(order.getCancelledAt()).isNotNull();
        verify(orderRepository).save(order);       // saved, not deleted: history is kept
        verify(orderRepository, never()).delete(any());

        ArgumentCaptor<OrderModificationHistory> history = ArgumentCaptor.forClass(OrderModificationHistory.class);
        verify(historyRepository).save(history.capture());
        assertThat(history.getValue().getAction()).isEqualTo("CANCELLED");
        assertThat(history.getValue().getDetails()).isEqualTo("Customer left");
        verify(tableService).sync(order.getTable());   // table is released
    }

    @Test
    @DisplayName("An order with any payment recorded can't be cancelled (refund process instead)")
    void cannotCancelOnceMoneyTaken() {
        order.setPaymentStatus(PaymentStatus.PARTIALLY_PAID);
        order.setAmountPaid(new BigDecimal("40.00"));

        assertThatThrownBy(() -> service.cancel(ORDER_ID, "oops"))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT))
                .hasMessageContaining("refund");

        assertThat(order.getStatus()).isNotEqualTo(OrderStatus.CANCELLED);
        verify(orderRepository, never()).save(any());
    }
}