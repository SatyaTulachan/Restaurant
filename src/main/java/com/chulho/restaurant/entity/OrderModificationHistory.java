package com.chulho.restaurant.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "order_modification_history")
@Getter @Setter @NoArgsConstructor
public class OrderModificationHistory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long orderId;

    @Column(nullable = false, length = 40)
    private String action;

    @Column(length = 500)
    private String details;

    private String performedBy;

    @Column(nullable = false)
    private LocalDateTime createdAt;
}
