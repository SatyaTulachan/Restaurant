# Sundhara Thakali Chulho: Restaurant Management System

A full-stack restaurant system for taking orders, running the kitchen, collecting payments (including partial payments) and reporting sales. Built with **Java 17, Spring Boot, React and MySQL**, and shipped with Docker Compose, nginx and GitHub Actions CI.

> **Live demo:** About 2-3 minute walkthrough:https://youtu.be/H9zmwd0fLao



| Tables | Kitchen board |
|---|---|
| ![Tables](docs/screenshots/tables.png) | ![Kitchen](docs/screenshots/kitchen.png) |

| Billing and partial payments | Sales dashboard (owner only) |
|---|---|
| ![Billing](docs/screenshots/billing.png) | ![Dashboard](docs/screenshots/dashboard.png) |

## What it does

- **Floor and orders:** open an order on a table, add or remove items, and the table status updates itself (available, occupied, awaiting payment).
- **Kitchen board:** orders move forward through Pending → Preparing → Ready → Served. Adding food to an order that is already Ready or Served sends it back to the kitchen.
- **Billing:** take cash, card or online payments, including **partial payments**. An order is Paid only when the balance reaches zero.
- **Cancellation with history:** cancelling keeps the order, who cancelled it and why. Cancelled orders never count towards sales.
- **Audit trail:** every change to an order (created, items changed, status, payment, cancel) is recorded with who did it and when.
- **Reports (owner only):** revenue by hour, day and month, top-selling items, pending amounts and cancellations, all computed with SQL aggregates.
- **Roles:** `ADMIN` (owner) and `STAFF` (waiters, kitchen, cashier). Permissions are enforced on the server.
- **Menu management:** categories, items, availability toggle and image upload. Items that were ever ordered are retired, not deleted, so history stays intact.

## Business rules worth knowing

| Rule | Why |
|---|---|
| Sales = money actually collected (payments, by payment time) | A bill that is open or half-paid isn't revenue yet. |
| Orders with any payment can't be edited or cancelled | Keeps the books consistent. Refunds are not built yet (see limitations). |
| Order items store a snapshot of name and price | Changing a menu price never rewrites past orders. |
| One open order per table | Prevents two waiters opening the same table twice. |

## Design decisions (and the reasoning)

**Row locking.** Payments, edits and cancellations load the order with `SELECT ... FOR UPDATE` (`findByIdForUpdate`). Two requests for the same order are serialised, so two cashiers can't both pay the last balance and push `amountPaid` past the total. Creating an order locks the table row for the same reason.

**Retry-safe payments.** Every payment request carries a client-generated `idempotencyKey`, stored with a unique constraint. If the cashier double-clicks or the network retries, the second request waits on the order lock, finds the key already used and returns the existing result instead of charging twice. Reusing a key on a different order is a 409.

**Server-side authorisation.** Hiding a menu link in React is cosmetic. `SecurityConfig` decides who can call what: reports and user management are `ADMIN` only; menu, category and table changes are `ADMIN` only; everyone signed in can take orders and payments.

**Session cookies instead of JWT.** The frontend and API are served from one origin through nginx, so an HttpOnly, SameSite=Lax session cookie is simpler and keeps the token out of JavaScript. Passwords are hashed with BCrypt.

**Money as `BigDecimal`.** Amounts are `BigDecimal` with two decimal places and `HALF_UP` rounding, never `double`.

**Reports in SQL.** Totals come from `SUM`/`COUNT`/`GROUP BY` queries, not from loading rows into Java.

## Architecture

```
React (Vite)  ──►  nginx  ──►  Spring Boot API  ──►  MySQL 8
                   (/api, /uploads proxied)
Controller  →  Service (business rules, transactions)  →  Repository  →  Database
```

- **Entities:** `AppUser`, `Category`, `MenuItem`, `RestaurantTable`, `Order`, `OrderItem`, `Payment`, `OrderModificationHistory`
- **Order lifecycle** (kitchen status) and **payment status** (Unpaid → Partially paid → Paid) are tracked separately.
- **Transactions:** every state-changing service method is `@Transactional`, so the order, payment, history entry and table status commit together or not at all.

## Tech stack

| Layer | Tools |
|---|---|
| Backend | Java 17, Spring Boot, Spring Security, Spring Data JPA / Hibernate, Bean Validation, Lombok, Maven |
| Frontend | React, Vite, React Router |
| Database | MySQL 8 |
| Delivery | Docker, Docker Compose, nginx, Kubernetes manifests (minikube), GitHub Actions |
| Testing | JUnit 5, Mockito, AssertJ |

## Run it

### Docker Compose (easiest)

```bash
cp .env.example .env      # set DB_PASSWORD and ADMIN_PASSWORD
docker compose up --build
```

- App: http://localhost:3001
- API: http://localhost:8080/api

On first start with an empty database an admin account is created: username `admin`, password from `ADMIN_PASSWORD`. **Set your own value in `.env`**; the built-in fallback is for local development only. Create staff accounts from the Staff page after signing in.

### Local development

```bash
# 1. Database
docker run --name restaurant-mysql -e MYSQL_ROOT_PASSWORD=yourpassword \
  -e MYSQL_DATABASE=restaurant_db -p 3306:3306 -d mysql:8

# 2. Backend (needs Java 17+)
export DB_PASSWORD=yourpassword
./mvnw spring-boot:run          # http://localhost:8080

# 3. Frontend (needs Node 20+)
cd frontend && npm install && npm run dev   # http://localhost:5173
```

### Kubernetes (minikube)

```bash
minikube start --driver=docker
docker build -t restaurant-backend:local .
docker build -t restaurant-frontend:local ./frontend
minikube image load restaurant-backend:local
minikube image load restaurant-frontend:local
kubectl create secret generic db-secret --from-env-file=.env
kubectl apply -f k8s/
kubectl port-forward svc/backend 8080:8080     # terminal 1
kubectl port-forward svc/frontend 3000:80      # terminal 2
```

## Tests

```bash
./mvnw test -Dtest=OrderServicePaymentTest
```

`OrderServicePaymentTest` covers the money rules with mocked repositories (no database needed):

- partial payment → `PARTIALLY_PAID`, correct balance
- final payment → `PAID` with a timestamp
- overpayment rejected, nothing saved
- repeated idempotency key doesn't charge twice
- idempotency key reused on another order → 409
- cancelled orders can't be paid
- cancelling an unpaid order keeps the record, reason and history, and frees the table
- orders with payments can't be cancelled

`./mvnw verify` also runs the Spring context test, which needs MySQL. CI provides one as a service container.

## API overview

All endpoints except `POST /api/auth/login` require a signed-in session.

| Area | Endpoints | Access |
|---|---|---|
| Auth | `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`, `PUT /api/auth/password` | public login, then any user |
| Orders | `GET /api/orders` (filters + paging), `GET /api/orders/{id}`, `POST /api/orders`, `POST /api/orders/{id}/items`, `PATCH`/`DELETE /api/orders/{id}/items/{itemId}` | any user |
| Kitchen and billing | `GET /api/orders/kitchen`, `GET /api/orders/billing`, `PATCH /api/orders/{id}/status` | any user |
| Payments and cancel | `POST /api/orders/{id}/payments`, `GET /api/orders/{id}/payments`, `POST /api/orders/{id}/cancel`, `GET /api/orders/{id}/history` | any user |
| Tables | `GET /api/tables`, `POST /api/tables/{id}/release` | any user |
| Tables (manage) | `POST`, `PUT`, `DELETE /api/tables` | admin |
| Menu and categories | `GET /api/menu-items`, `GET /api/categories` | any user |
| Menu and categories (manage) | `POST`, `PUT`, `PATCH /{id}/availability`, `POST /{id}/image`, `DELETE` | admin |
| Reports | `GET /api/reports/summary`, `/hourly`, `/daily`, `/monthly`, `/items` | admin |
| Users | `GET`, `POST`, `PUT /api/users` | admin |

**Example: record a partial payment**

```http
POST /api/orders/12/payments
{ "amount": 400.00, "method": "CASH", "idempotencyKey": "6f1c2c1e-7b0f-4d6e-9a53-1d2f3a4b5c6d" }
```

Errors are consistent JSON: `400` for invalid input or rule violations, `404` for missing records, `409` for conflicting state (for example paying a cancelled order).

## CI

GitHub Actions runs on every push and pull request: backend build and tests against a MySQL service container, frontend build, and Docker image builds for both. See [RUNBOOK.md](RUNBOOK.md) for operating and troubleshooting notes.

## Known limitations

- **No HTTPS** in the provided setup. Put it behind a TLS-terminating proxy or platform before real use.
- **No refund flow.** Orders with payments can't be cancelled; a refund process is the intended next step.
- **Default admin password** is a development fallback. Always set `ADMIN_PASSWORD`.
- **Schema managed by Hibernate `ddl-auto=update`** rather than migrations (Flyway/Liquibase would be the next step).
- **CSRF protection is off.** It relies on SameSite=Lax cookies and a JSON-only API. Fine for a single-origin app, worth revisiting before wider use.
- **Test coverage** targets the payment and cancellation rules. Reports, auth and the HTTP layer have no automated tests yet.
- **Kitchen and billing screens poll** the API instead of using WebSockets.

## Roadmap

- Refunds and partial-refund history
- Integration tests with Testcontainers (real row locking and concurrent payments)
- Flyway migrations
- Printable receipts
- HTTPS and rate limiting on login