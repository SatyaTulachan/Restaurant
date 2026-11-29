package com.chulho.restaurant.config;

import com.chulho.restaurant.entity.AppUser;
import com.chulho.restaurant.entity.Role;
import com.chulho.restaurant.repository.UserRepository;
import com.chulho.restaurant.util.Time;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Runs once per start, safely and repeatably:
 *  1. upgrades a database created by the old version of the app (no data is deleted),
 *  2. adds report indexes,
 *  3. creates the first admin account when there are no users.
 */
@Component
@Order(1)
public class StartupDataSetup implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(StartupDataSetup.class);

    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final String adminUsername;
    private final String adminPassword;

    public StartupDataSetup(JdbcTemplate jdbc, UserRepository users, PasswordEncoder encoder,
                            @Value("${app.admin.username}") String adminUsername,
                            @Value("${app.admin.password}") String adminPassword) {
        this.jdbc = jdbc;
        this.users = users;
        this.encoder = encoder;
        this.adminUsername = adminUsername;
        this.adminPassword = adminPassword;
    }

    @Override
    public void run(ApplicationArguments args) {
        relaxLegacyEnumColumns("orders", "status");
        relaxLegacyEnumColumns("restaurant_tables", "status");
        backfillLegacyOrders();
        ensureIndex("orders", "idx_orders_created_at", "created_at");
        ensureIndex("orders", "idx_orders_paid_at", "paid_at");
        ensureIndex("orders", "idx_orders_status_payment", "status, payment_status");
        ensureIndex("payments", "idx_payments_paid_at", "paid_at");
        seedAdmin();
    }

    /**
     * The old schema may have MySQL ENUM columns or CHECK constraints that only allow the old values
     * (e.g. no READY / CANCELLED / AWAITING_PAYMENT). Turn them into plain varchar.
     */
    private void relaxLegacyEnumColumns(String table, String column) {
        try {
            List<String> types = jdbc.queryForList(
                    "select data_type from information_schema.columns where table_schema = database() " +
                    "and table_name = ? and column_name = ?", String.class, table, column);
            if (types.isEmpty()) return;

            List<String> checks = jdbc.queryForList(
                    "select constraint_name from information_schema.table_constraints where table_schema = database() " +
                    "and table_name = ? and constraint_type = 'CHECK'", String.class, table);
            for (String check : checks) {
                jdbc.execute("alter table " + table + " drop check `" + check + "`");
                log.info("Dropped legacy check constraint {} on {}", check, table);
            }
            if ("enum".equalsIgnoreCase(types.get(0))) {
                jdbc.execute("alter table " + table + " modify " + column + " varchar(20) not null");
                log.info("Converted {}.{} from ENUM to VARCHAR", table, column);
            }
        } catch (Exception e) {
            log.warn("Could not relax legacy column {}.{}: {}", table, column, e.getMessage());
        }
    }

    /** Old model: status PAID. New model: status SERVED + payment_status PAID + a payment row. */
    private void backfillLegacyOrders() {
        run("legacy paid orders", "update orders set payment_status = 'PAID', amount_paid = total_amount, " +
                "paid_at = coalesce(paid_at, created_at), status = 'SERVED' where status = 'PAID'");
        run("item name snapshots", "update order_items oi join menu_items m on m.id = oi.menu_item_id " +
                "set oi.item_name = m.name where oi.item_name is null");
        run("legacy payments", "insert into payments (order_id, amount, method, paid_at, received_by, idempotency_key) " +
                "select o.id, o.total_amount, 'CASH', o.paid_at, 'legacy', concat('legacy-', o.id) from orders o " +
                "where o.payment_status = 'PAID' and o.paid_at is not null " +
                "and not exists (select 1 from payments p where p.order_id = o.id)");
    }

    private void run(String what, String sql) {
        try {
            int n = jdbc.update(sql);
            if (n > 0) log.info("Migration '{}' updated {} row(s)", what, n);
        } catch (Exception e) {
            log.warn("Migration '{}' skipped: {}", what, e.getMessage());
        }
    }

    private void ensureIndex(String table, String name, String columns) {
        try {
            Integer exists = jdbc.queryForObject(
                    "select count(*) from information_schema.statistics where table_schema = database() " +
                    "and table_name = ? and index_name = ?", Integer.class, table, name);
            if (exists != null && exists == 0) {
                jdbc.execute("create index " + name + " on " + table + " (" + columns + ")");
            }
        } catch (Exception e) {
            log.warn("Could not create index {}: {}", name, e.getMessage());
        }
    }

    private void seedAdmin() {
        if (users.count() > 0) return;
        AppUser admin = new AppUser();
        admin.setUsername(adminUsername);
        admin.setPasswordHash(encoder.encode(adminPassword));
        admin.setFullName("Owner");
        admin.setRole(Role.ADMIN);
        admin.setActive(true);
        admin.setCreatedAt(Time.now());
        users.save(admin);
        log.warn("Created first admin account '{}'. Change its password after signing in (set ADMIN_PASSWORD to choose it up front).",
                adminUsername);
    }
}
