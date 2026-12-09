# MJ Trading Holding — Inventory, Transfer & Sales Management Plan

A Persian (`dir="rtl"`) inventory, inter-warehouse transfer, and sales management web application for **هولدینگ بازرگانی MJ**, built around a strict modular plugin architecture (`moduleRegistry`, `dataAdapter`, `eventBus`) and a refined Swiss Clinical Luxury visual system.

## User Review & Critical Decisions

> [!IMPORTANT]
> **Ready for Approval**: All functional requirements, role-based isolation rules, visual design tokens, and seed datasets are captured below. Reply with **"Proceed to build"** (or request revisions) to begin implementation.

- **Client-Side Persistence via Adapter**: Data is persisted through a clean `StorageAdapter` interface backed by `localStorage` under versioned keys, allowing a drop-in swap to a remote backend later without changing any feature module.
- **Zero Unsolicited Features**: Strictly scoped to the five requested modules (Stock-In, Inventory Matrix & Stock-Out, Cartable, Users, Profit & Loss) and printable A4 Transfer Vouchers / Sales Invoices.

---

## 1. Overview & Core Concept

- **What It Does**: Manages product batches across Central and branch warehouses, tracks pending inter-warehouse transfers and customer deliveries through an inbox-style Cartable with unread counts, controls user access and password resets, and calculates profit/loss from delivered sales.
- **Target Audience**: Central Warehouse administrators (full visibility including purchase/sale prices, user administration, and P&L) and Branch Warehouse staff (stock intake, transfers, customer deliveries, and A4 voucher/invoice printing with zero price exposure).
- **Key Value**: Enforces two-step physical custody verification (transfers and deliveries remain pending until ticked item-by-item in the target Cartable) while keeping each capability isolated as an independent plugin.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Minimalist Login & First-Login Password Gate**: Centered login card with the geometric `MJ` SVG monogram, exact title **هولدینگ بازرگانی MJ**, username/password inputs, **فراموشی رمز عبور** modal (submits reset requests to Admin), and an unobtrusive bottom-corner `?` button revealing demo credentials. Accounts with `mustChangePassword: true` (such as `sari_user` and `tehran_user`) are routed to a mandatory password-change screen before entering the workspace.
  2. **Top-Level Navigation**: Two primary navigation tabs—**انبار مرکزی** (Admin only) and **سایر انبارها** (warehouse selector grid for **انبار ساری**, **انبار تهران**, **انبار مشهد**, plus Admin ability to add new warehouses).
  3. **Dynamic Plugin Workspace**: Sub-tabs inside the active warehouse are rendered dynamically from `moduleRegistry` filtered by the user's role and warehouse scope (`CENTRAL_ONLY` vs `ALL`).
- **Visual Identity & Theme**:
  - *Aesthetic Direction*: **Swiss Clinical Luxury** — crisp, spacious, high-contrast medical/aesthetic distribution workspace with single-elevation surfaces, zero heavy drop shadows, and zero static pill clutter.
  - *Color Palette & Tokens*:
    - `--bg-canvas`: Warm Alabaster (`#F8F7F4`)
    - `--bg-surface`: Pure White (`#FFFFFF`) with `1px solid #E6E4DD` hairline borders
    - `--primary`: Deep Emerald Teal (`#0F3D3E`), hover (`#0A2B2C`)
    - `--accent`: Muted Champagne Bronze (`#B68D40`) for active tab underlines and subtle dividers
    - `--text-primary` / `--text-muted`: Charcoal (`#18181B`) and Warm Gray (`#64645F`)
    - Semantic Alerts (always paired with clear Persian labels): Low Stock (`< 5`) & Near Expiry (`< 6 months` or expired) in Soft Rose (`#FEF2F2` bg, `#DC2626` text, `#FECACA` border); Pending Receipt (**در انتظار وصول**) in Warm Amber (`#FFFBEB` bg, `#B45309` text); Confirmed in Soft Sage (`#ECFDF5` bg, `#047857` text).
  - *Typography & Direction*: Google Font **Vazirmatn** loaded globally with `dir="rtl"`, `font-variant-numeric: tabular-nums` on all quantities, prices, and `YYYY-MM-DD` dates, and `dir="ltr"` spans for Latin product names so mixed Persian/Latin rows align cleanly.
  - *A4 Print Templates*: Dedicated `@media print` RTL layouts featuring the MJ monogram header, document number, date, itemized table (prices omitted for branch users), and **امضای تحویل‌دهنده** / **امضای تحویل‌گیرنده** signature blocks.

---

## 3. Modular Plugin Architecture & Key Decisions

- **Plugin-Ready Module Registry**:
  - *Chosen Approach*: Every warehouse tab is registered as a self-contained `AppModulePlugin` (`id`, `label`, `order`, `allowedRoles`, `warehouseScope`, optional `getBadgeCount`, and `component`) inside a central registry. The warehouse shell queries the registry and mounts active plugins without hardcoded tab JSX.
  - *Why*: New modules can be added or reordered by registering a new plugin entry without touching existing feature screens.
- **Storage Adapter & Event Bus Decoupling**:
  - *Chosen Approach*: All reads/writes pass through `dataAdapter` (currently wrapping `localStorage` with deterministic initialization), while mutations publish typed lifecycle events (`STOCK_IN_CREATED`, `TRANSFER_CREATED`, `TRANSFER_ITEM_CONFIRMED`, `SALE_CREATED`, `SALE_ITEM_DELIVERED`) via `eventBus`.
  - *Why*: Decouples business rules and UI components from storage implementation and enables future plugins to subscribe to stock/sales events cleanly.
- **Strict Role-Based Access Control (RBAC)**:
  - Central Warehouse (**انبار مرکزی**), User Management (**مدیریت کاربران**), and Profit & Loss (**گزارش سود و زیان**) are restricted to `ADMIN` at both navigation and action-guard levels.
  - Branch Users (`BRANCH_USER`) can only enter their assigned warehouses and never see purchase prices or sale prices in Stock-In, Inventory/Stock-Out, Cartable, or A4 Printouts—price fields are omitted from the DOM and state projections when the active role is not `ADMIN`.

---

## 4. Technical Architecture, State Flows & Seed Strategy

### Architecture & Plugin Relationship Diagram

```text
┌───────────────────────────────────────────────────────────────────────────┐
│                         Application Shell & Auth Gate                     │
│  Login -> Password-Change Gate -> Top Nav (انبار مرکزی | سایر انبارها)  │
└─────────────────────────────────────┬─────────────────────────────────────┘
                                      │ reads filtered plugins
                                      ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                            Central Plugin Core                            │
│  ┌────────────────┐   ┌───────────────────────┐   ┌────────────────────┐  │
│  │ moduleRegistry │   │  AppContext Services   │   │     eventBus       │  │
│  │ (tabs & badges)│◄──┤  & Domain Rules        ├──►│ (typed lifecycle)  │  │
│  └────────────────┘   └──────────┬────────────┘   └────────────────────┘  │
│                                  │ persists via                           │
│                       ┌──────────▼────────────┐                           │
│                       │     dataAdapter       │                           │
│                       │ (localStorage engine) │                           │
│                       └───────────────────────┘                           │
└─────────────────────────────────────┬─────────────────────────────────────┘
                                      │ renders active plugin
         ┌──────────────────┬─────────┴─────────┬──────────────────┐
         ▼                  ▼                   ▼                  ▼
┌─────────────────┐ ┌───────────────┐ ┌──────────────────┐ ┌───────────────┐
│ inventory-out   │ │   stock-in    │ │     cartable     │ │  Admin-Only   │
│ Matrix + Out +  │ │ 7-Step Intake │ │ Unread Badge +   │ │  Plugins:     │
│ A4 Print Modals │ │ Form          │ │ Item Check-Off   │ │ • users       │
└─────────────────┘ └───────────────┘ └──────────────────┘ │ • profit-loss │
                                                           └───────────────┘
```

### Core State & Data Flows

1. **Stock-In (`stock-in`)**:
   - Captures sequential fields: Entry Date, Source (**سایر فروشنده‌ها** / **سایر انبارها** / **عودت از خریدار**), Searchable Product (37 catalog items + custom add), Quantity, Unit, Expiry Date (`YYYY-MM-DD`), and Purchase Price (`ADMIN` only).
   - Increments an existing `(warehouseId, productName, expiryDate)` batch or creates a new batch, then emits `STOCK_IN_CREATED`.

2. **Inter-Warehouse Transfer (`inventory-out` → `cartable`)**:
   - Stock-Out validates requested quantity against `batch.qty - pendingOutgoingQty` (covering pending outgoing transfers and pending customer deliveries for that batch).
   - Selecting **ارسال به سایر انبارها** creates a `PENDING` Transfer Voucher (**حواله بین انبارها**) without altering either warehouse's physical stock yet; the quantity appears under **در انتظار وصول** in the Inventory Matrix and routes to the **destination warehouse's Cartable** (incrementing its red unread badge), with immediate A4 Voucher printing.
   - Checking off an item (**تایید وصول**) in the destination Cartable deducts stock from the source batch, adds/increments the matching `(destinationWarehouse, product, expiryDate)` batch (preserving unit & cost), updates pending status, and emits `TRANSFER_ITEM_CONFIRMED`. Once all items are confirmed, the voucher is completed and the badge decrements.

3. **Sales Invoice & P&L (`inventory-out` → `cartable` → `profit-loss`)**:
   - Selecting **فروش به مشتری** records Customer Name and Sale Price (`ADMIN` only), creating a `PENDING_DELIVERY` Sales Invoice (**فاکتور فروش**) routed to the **source warehouse's Cartable** without deducting stock yet, with immediate A4 Invoice printing.
   - Checking off an item (**تایید تحویل به مشتری**) in the source Cartable deducts stock from the source batch, snapshots the delivered item's revenue (`salePrice * qty`) and cost (`batch.purchasePrice * qty`) for P&L, and emits `SALE_ITEM_DELIVERED`.
   - The **گزارش سود و زیان** plugin filters delivered invoice items by **تاریخ شروع** and **تاریخ پایان**, computing Total Revenue, Total Cost, and Net Profit/Loss with itemized rows and an A4 Print Report action.

### Seed Data Confirmation

- **Master Product Catalog**: All **37 specified products** (`Profhilo` through `Densift`) are seeded on initial boot into the catalog store.
- **Sari Warehouse (`انبار ساری`)**: All **32 specified active batches** with exact product names, quantities, and `YYYY-MM-DD` expiry dates (plus realistic Admin-only Toman purchase prices).
- **Central Warehouse (`انبار مرکزی`) & Other Branches**: **10 sample product batches** in Central Warehouse—explicitly including 2 batches expiring within 4 months of today (`2026-12-07`) and 2 batches with quantity `< 5` so both crimson alert rules are immediately visible—along with **انبار تهران** and **انبار مشهد** definitions, the 3 demo users (`admin`, `sari_user`, `tehran_user`), and **1 pending Transfer Voucher** from Central Warehouse to **انبار ساری** so the red Cartable badge and item-by-item confirmation work immediately.
