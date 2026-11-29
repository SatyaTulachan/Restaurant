package com.chulho.restaurant.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter @Setter
public class CreateOrderRequest {
    @NotNull(message = "Table is required")
    private Long tableId;

    @Size(max = 500, message = "Notes are too long")
    private String notes;

    @NotEmpty(message = "An order needs at least one item")
    @Valid
    private List<OrderItemRequest> items;
}
