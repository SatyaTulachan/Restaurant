package com.chulho.restaurant.service;

import com.chulho.restaurant.dto.CreateOrderRequest;
import com.chulho.restaurant.dto.Dtos.*;
import com.chulho.restaurant.dto.OrderItemRequest;
import com.chulho.restaurant.entity.*;
import com.chulho.restaurant.exception.BusinessException;
import com.chulho.restaurant.exception.ResourceNotFoundException;
import com.chulho.restaurant.repository.OrderModificationHistoryRepository;
import com.chulho.restaurant.repository.OrderRepository;
import com.chulho.restaurant.repository.PaymentRepository;
import com.chulho.restaurant.util.CurrentUser;
import com.chulho.restaurant.util.Time;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class OrderService {

    private static final LocalDate MIN_DATE = LocalDate.of(2000, 1, 1);
    private static final LocalDate MAX_DATE = LocalDate.of(2100, 1, 1);

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final OrderModificationHistoryRepository historyRepository;
    private final RestaurantTableService tableService;
    private final MenuItemService menuItemService;

    // ------------------------------------------------------------------ queries

    @Transactional(readOnly = true)
    public OrderPage search(Long orderId, Long tableId, OrderStatus status, PaymentStatus paymentStatus,
                            LocalDate from, LocalDate to, int page, int size) {
        int pageSize = Math.max(1, Math.min(size, 100));
        int pageIndex = Math.max(0, page);
        LocalDate f = from != null ? from : MIN_DATE;
        LocalDate t = to != null ? to : MAX_DATE;
        if (t.isBefore(f)) {
            throw BusinessException.badRequest("The end date is before the start date");
        }
        long id = orderId != null ? orderId : 0;
        long tid = tableId != null ? tableId : 0;
        String st = status != null ? status.name() : "";
        String ps = paymentStatus != null ? paymentStatus.name() : "";
        var s = f.atStartOfDay();
        var e = t.plusDays(1).atStartOfDay();

        List<OrderResponse> items = orderRepository
                .search(id, tid, st, ps, s, e, pageSize, pageIndex * pageSize)
                .stream().map(OrderResponse::of).toList();
        long total = orderRepository.searchCount(id, tid, st, ps, s, e);
        return new OrderPage(items, total, pageIndex, pageSize);
    }

    @Transactional(readOnly = true)
    public OrderResponse get(Long id) {
        return OrderResponse.of(find(id));
    }

    /** Active kitchen queue: oldest first, never includes cancelled orders. */
    @Transactional(readOnly = true)
    public List<OrderResponse> kitchen() {
        return orderRepository.findByStatusInOrderByCreatedAtAsc(
                List.of(OrderStatus.PENDING, OrderStatus.PREPARING, OrderStatus.READY))
                .stream().map(OrderResponse::of).toList();
    }

    /** Orders that still owe money. */
    @Transactional(readOnly = true)
    public List<OrderResponse> billing() {
        return orderRepository.findByStatusNotAndPaymentStatusInOrderByCreatedAtAsc(
                OrderStatus.CANCELLED, List.of(PaymentStatus.UNPAID, PaymentStatus.PARTIALLY_PAID))
                .stream().map(OrderResponse::of).toList();
    }

    @Transactional(readOnly = true)
    public List<PaymentResponse> payments(Long orderId) {
        find(orderId);
        return paymentRepository.findByOrderIdOrderByIdAsc(orderId).stream().map(PaymentResponse::of).toList();
    }

    @Transactional(readOnly = true)
    public List<HistoryResponse> history(Long orderId) {
        find(orderId);
        return historyRepository.findByOrderIdOrderByIdAsc(orderId).stream().map(HistoryResponse::of).toList();
    }

    // ------------------------------------------------------------------ create / edit

    @Transactional
    public OrderResponse create(CreateOrderRequest req) {
        RestaurantTable table = tableService.getByIdForUpdate(req.getTableId());
        if (tableService.findOpenOrder(table.getId()).isPresent()) {
            throw BusinessException.conflict("Table " + table.getTableNumber()
                    + " already has an open order. Add items to it instead.");
        }
        Order order = new Order();
        order.setTable(table);
        order.setCreatedBy(CurrentUser.name());
        order.setNotes(blankToNull(req.getNotes()));
        for (OrderItemRequest line : req.getItems()) {
            addLine(order, line.getMenuItemId(), line.getQuantity());
        }
        recalculate(order);
        Order saved = orderRepository.save(order);
        audit(saved.getId(), "CREATED", "Order created with " + describe(saved));
        tableService.sync(table);
        return OrderResponse.of(saved);
    }

    @Transactional
    public OrderResponse addItems(Long orderId, List<OrderItemRequest> lines) {
        Order order = lock(orderId);
        assertEditable(order);
        StringBuilder details = new StringBuilder();
        for (OrderItemRequest line : lines) {
            OrderItem item = addLine(order, line.getMenuItemId(), line.getQuantity());
            if (details.length() > 0) details.append(", ");
            details.append(line.getQuantity()).append(" x ").append(item.getItemName());
        }
        reopenForKitchen(order);
        return finishEdit(order, "ITEMS_ADDED", "Added " + details);
    }

    @Transactional
    public OrderResponse updateQuantity(Long orderId, Long itemId, int quantity) {
        Order order = lock(orderId);
        assertEditable(order);
        OrderItem item = findItem(order, itemId);
        int old = item.getQuantity();
        if (old == quantity) {
            return OrderResponse.of(order);
        }
        item.setQuantity(quantity);
        if (quantity > old) {
            reopenForKitchen(order);
        }
        return finishEdit(order, "QUANTITY_CHANGED",
                item.getItemName() + ": " + old + " -> " + quantity);
    }

    @Transactional
    public OrderResponse removeItem(Long orderId, Long itemId) {
        Order order = lock(orderId);
        assertEditable(order);
        OrderItem item = findItem(order, itemId);
        if (order.getItems().size() == 1) {
            throw BusinessException.badRequest("This is the last item. Cancel the order instead of removing it.");
        }
        order.getItems().remove(item);
        return finishEdit(order, "ITEM_REMOVED", "Removed " + item.getQuantity() + " x " + item.getItemName());
    }

    // ------------------------------------------------------------------ kitchen status

    /** Moves an order forward through PENDING -> PREPARING -> READY -> SERVED. */
    @Transactional
    public OrderResponse updateStatus(Long orderId, OrderStatus target) {
        Order order = lock(orderId);
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw BusinessException.conflict("This order was cancelled");
        }
        if (target == OrderStatus.CANCELLED) {
            throw BusinessException.badRequest("Use the cancel action to cancel an order");
        }
        if (target.ordinal() <= order.getStatus().ordinal()) {
            throw BusinessException.badRequest("Order is already " + order.getStatus()
                    + "; it can only move forward");
        }
        OrderStatus old = order.getStatus();
        order.setStatus(target);
        orderRepository.save(order);
        audit(orderId, "STATUS", old + " -> " + target);
        tableService.sync(order.getTable());
        return OrderResponse.of(order);
    }

    // ------------------------------------------------------------------ cancel

    @Transactional
    public OrderResponse cancel(Long orderId, String reason) {
        Order order = lock(orderId);
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw BusinessException.conflict("This order is already cancelled");
        }
        if (order.getPaymentStatus() != PaymentStatus.UNPAID) {
            throw BusinessException.conflict(
                    "Orders with payments recorded can't be cancelled here. Use the refund process instead.");
        }
        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelledAt(Time.now());
        order.setCancelledBy(CurrentUser.name());
        order.setCancelReason(blankToNull(reason));
        orderRepository.save(order);
        audit(orderId, "CANCELLED", reason == null || reason.isBlank() ? "No reason given" : reason.trim());
        tableService.sync(order.getTable());
        return OrderResponse.of(order);
    }

    // ------------------------------------------------------------------ payments

    @Transactional
    public OrderResponse recordPayment(Long orderId, PaymentRequest req) {
        // Lock first: a double-click's second request waits here, then finds the key already used.
        Order order = lock(orderId);

        Optional<Payment> duplicate = paymentRepository.findByIdempotencyKey(req.idempotencyKey());
        if (duplicate.isPresent()) {
            if (!duplicate.get().getOrder().getId().equals(orderId)) {
                throw BusinessException.conflict("That payment reference was already used for another order");
            }
            return OrderResponse.of(order);
        }
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw BusinessException.conflict("This order was cancelled");
        }
        if (order.getPaymentStatus() == PaymentStatus.PAID) {
            throw BusinessException.conflict("This order is already fully paid");
        }
        BigDecimal amount = req.amount().setScale(2, RoundingMode.HALF_UP);
        if (amount.compareTo(order.getBalance()) > 0) {
            throw BusinessException.badRequest("Payment is more than the remaining balance of "
                    + order.getBalance().toPlainString());
        }

        Payment payment = new Payment();
        payment.setOrder(order);
        payment.setAmount(amount);
        payment.setMethod(req.method());
        payment.setPaidAt(Time.now());
        payment.setReceivedBy(CurrentUser.name());
        payment.setIdempotencyKey(req.idempotencyKey());
        paymentRepository.save(payment);

        order.setAmountPaid(order.getAmountPaid().add(amount));
        if (order.getBalance().signum() == 0) {
            order.setPaymentStatus(PaymentStatus.PAID);
            order.setPaidAt(payment.getPaidAt());
        } else {
            order.setPaymentStatus(PaymentStatus.PARTIALLY_PAID);
        }
        orderRepository.save(order);
        audit(orderId, "PAYMENT", amount.toPlainString() + " by " + req.method()
                + (order.getPaymentStatus() == PaymentStatus.PAID ? " (fully paid)" : ""));
        tableService.sync(order.getTable());
        return OrderResponse.of(order);
    }

    // ------------------------------------------------------------------ helpers

    private Order find(Long id) {
        return orderRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found: " + id));
    }

    private Order lock(Long id) {
        return orderRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found: " + id));
    }

    private OrderItem findItem(Order order, Long itemId) {
        return order.getItems().stream()
                .filter(i -> i.getId().equals(itemId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Item not found on order " + order.getId()));
    }

    private void assertEditable(Order order) {
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw BusinessException.conflict("This order was cancelled and can't be changed");
        }
        if (order.getPaymentStatus() != PaymentStatus.UNPAID) {
            throw BusinessException.conflict("Orders with payments recorded can't be edited");
        }
    }

    /** Adds a line, merging into an existing line of the same dish at the same price. */
    private OrderItem addLine(Order order, Long menuItemId, int quantity) {
        MenuItem menuItem = menuItemService.getById(menuItemId);
        if (!Boolean.TRUE.equals(menuItem.getActive()) || !Boolean.TRUE.equals(menuItem.getAvailable())) {
            throw BusinessException.badRequest(menuItem.getName() + " is not available right now");
        }
        for (OrderItem existing : order.getItems()) {
            if (existing.getMenuItem().getId().equals(menuItemId)
                    && existing.getUnitPrice().compareTo(menuItem.getPrice()) == 0) {
                int merged = existing.getQuantity() + quantity;
                if (merged > 99) {
                    throw BusinessException.badRequest("Quantity for " + menuItem.getName() + " is too large");
                }
                existing.setQuantity(merged);
                return existing;
            }
        }
        OrderItem item = new OrderItem();
        item.setOrder(order);
        item.setMenuItem(menuItem);
        item.setItemName(menuItem.getName());
        item.setQuantity(quantity);
        item.setUnitPrice(menuItem.getPrice());
        order.getItems().add(item);
        return item;
    }

    /** New food on an order that was ready or served goes back to the kitchen. */
    private void reopenForKitchen(Order order) {
        if (order.getStatus() == OrderStatus.READY || order.getStatus() == OrderStatus.SERVED) {
            order.setStatus(OrderStatus.PENDING);
        }
    }

    private OrderResponse finishEdit(Order order, String action, String details) {
        recalculate(order);
        Order saved = orderRepository.saveAndFlush(order); // flush so new items get their ids
        audit(saved.getId(), action, details);
        tableService.sync(saved.getTable());
        return OrderResponse.of(saved);
    }

    private void recalculate(Order order) {
        BigDecimal total = order.getItems().stream()
                .map(OrderItem::getLineTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        order.setTotalAmount(total);
    }

    private String describe(Order order) {
        return order.getItems().stream()
                .map(i -> i.getQuantity() + " x " + i.getItemName())
                .reduce((a, b) -> a + ", " + b).orElse("no items");
    }

    private void audit(Long orderId, String action, String details) {
        OrderModificationHistory h = new OrderModificationHistory();
        h.setOrderId(orderId);
        h.setAction(action);
        h.setDetails(details.length() > 500 ? details.substring(0, 497) + "..." : details);
        h.setPerformedBy(CurrentUser.name());
        h.setCreatedAt(Time.now());
        historyRepository.save(h);
    }

    private String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
