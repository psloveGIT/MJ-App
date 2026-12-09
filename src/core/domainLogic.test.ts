import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addCustomerToState,
  addDaysToIsoTimestamp,
  applyStockIn,
  buildCustomerReports,
  buildDeliveryTimestampIso,
  calculateProfitLoss,
  canUserAccessBranchesHub,
  canUserAccessChecksDocs,
  canUserAccessCustomers,
  canUserAccessMarketerCartable,
  canUserAccessOrderEntry,
  canUserAccessWarehouse,
  computePaymentOverdueStatus,
  confirmCheckDocReceipt,
  confirmInvoiceCashCollected,
  confirmReturnItem,
  confirmSaleItemDelivery,
  confirmTransferItem,
  createCheckDoc,
  createCustomerOrder,
  createCustomerReturn,
  createSalesInvoice,
  createTransferVoucher,
  deleteRejectedOrder,
  evaluateExpiryStatus,
  formatExpiryDisplay,
  getAllowedSourceWarehouses,
  getAvailableQty,
  getCartableBadgeCount,
  getCartableSubTabCounts,
  getMarketerCartableBadgeCount,
  getMatrixCellDisplay,
  parseExpiryDateUtc,
  resubmitRejectedOrder,
  reviewCustomerOrder,
} from './domainLogic';
import {
  CENTRAL_WAREHOUSE_ID,
  createInitialSeedState,
  GOLESTAN_WAREHOUSE_ID,
  MASTER_PRODUCT_CATALOG,
  RASHT_WAREHOUSE_ID,
  SARI_WAREHOUSE_ID,
  STATE_VERSION,
} from './seedData';

describe('MJ Trading v6 — Clean Database Reset & Unified 38-Product Catalog', () => {
  it('seeds v6 state with exact 38 canonical products, 0 Central batches, exact branch counts & totals, and zero demo transactions', () => {
    const state = createInitialSeedState();
    assert.equal(state.version, STATE_VERSION);
    assert.equal(STATE_VERSION, 6);
    assert.equal(state.productCatalog.length, 38);
    assert.equal(MASTER_PRODUCT_CATALOG.length, 38);
    assert.equal(new Set(MASTER_PRODUCT_CATALOG).size, 38);

    // Every seeded batch productName must strictly belong to the 38 canonical names
    const catalogSet = new Set(MASTER_PRODUCT_CATALOG);
    for (const batch of state.batches) {
      assert.ok(
        catalogSet.has(batch.productName),
        `Unexpected non-canonical product name in batch: ${batch.productName}`,
      );
    }

    assert.deepEqual(
      state.warehouses.map((w) => w.name),
      ['انبار مرکزی', 'انبار رشت', 'انبار ساری', 'انبار گلستان'],
    );

    const centralBatches = state.batches.filter((b) => b.warehouseId === CENTRAL_WAREHOUSE_ID);
    const sariBatches = state.batches.filter((b) => b.warehouseId === SARI_WAREHOUSE_ID);
    const rashtBatches = state.batches.filter((b) => b.warehouseId === RASHT_WAREHOUSE_ID);
    const golestanBatches = state.batches.filter((b) => b.warehouseId === GOLESTAN_WAREHOUSE_ID);

    assert.equal(centralBatches.length, 0);
    assert.equal(sariBatches.length, 44);
    assert.equal(
      sariBatches.reduce((sum, b) => sum + b.quantity, 0),
      667,
    );
    assert.equal(rashtBatches.length, 19);
    assert.equal(
      rashtBatches.reduce((sum, b) => sum + b.quantity, 0),
      185,
    );
    assert.equal(golestanBatches.length, 40);
    assert.equal(
      golestanBatches.reduce((sum, b) => sum + b.quantity, 0),
      342,
    );

    // Zero demo transactions / customers / checks
    assert.equal(state.customers.length, 0);
    assert.equal(state.stockInRecords.length, 0);
    assert.equal(state.transferVouchers.length, 0);
    assert.equal(state.salesInvoices.length, 0);
    assert.equal(state.customerReturns.length, 0);
    assert.equal(state.customerOrders.length, 0);
    assert.equal(state.checksDocs.length, 0);
  });

  it('safely parses YYYY-MM, YYYY-MM-DD, and empty "" expiry dates without NaN or false alerts', () => {
    const ym = parseExpiryDateUtc('2028-04');
    assert.ok(ym instanceof Date);
    assert.equal(Number.isNaN(ym!.getTime()), false);

    const ymd = parseExpiryDateUtc('2027-07-15');
    assert.ok(ymd instanceof Date);
    assert.equal(Number.isNaN(ymd!.getTime()), false);

    assert.equal(parseExpiryDateUtc(''), null);
    assert.equal(formatExpiryDisplay(''), '—');
    assert.equal(formatExpiryDisplay('2028-04'), '2028-04');

    const emptyEval = evaluateExpiryStatus('', '2026-12-09');
    assert.equal(emptyEval.isAlert, false);
    assert.equal(emptyEval.status, 'NORMAL');

    const nearEval = evaluateExpiryStatus('2027-03', '2026-12-09');
    assert.equal(nearEval.isAlert, true);
    assert.equal(nearEval.status, 'NEAR_EXPIRY');

    const expiredEval = evaluateExpiryStatus('2026-06', '2026-12-09');
    assert.equal(expiredEval.isAlert, true);
    assert.equal(expiredEval.status, 'EXPIRED');
  });
});

describe('MJ Trading v5 — Strict RBAC Access Controls (6 Boxes)', () => {
  it('enforces exact access matrix for ADMIN, BRANCH_USER, and MARKETER', () => {
    const state = createInitialSeedState();
    const admin = state.users.find((u) => u.role === 'ADMIN')!;
    const sariUser = state.users.find((u) => u.username === 'sari_user')!;
    const marketer = state.users.find((u) => u.role === 'MARKETER')!;
    const central = state.warehouses.find((w) => w.isCentral)!;
    const sari = state.warehouses.find((w) => w.id === SARI_WAREHOUSE_ID)!;
    const rasht = state.warehouses.find((w) => w.id === RASHT_WAREHOUSE_ID)!;

    // Central Warehouse
    assert.equal(canUserAccessWarehouse(admin, central), true);
    assert.equal(canUserAccessWarehouse(sariUser, central), false);
    assert.equal(canUserAccessWarehouse(marketer, central), false);

    // Other Warehouses Hub & Branch scoping
    assert.equal(canUserAccessBranchesHub(admin), true);
    assert.equal(canUserAccessBranchesHub(sariUser), true);
    assert.equal(canUserAccessBranchesHub(marketer), false);
    assert.equal(canUserAccessWarehouse(sariUser, sari), true);
    assert.equal(canUserAccessWarehouse(sariUser, rasht), false);
    assert.deepEqual(
      getAllowedSourceWarehouses(sariUser, state.warehouses).map((w) => w.id),
      [SARI_WAREHOUSE_ID],
    );

    // Order Entry (ADMIN & MARKETER only)
    assert.equal(canUserAccessOrderEntry(admin), true);
    assert.equal(canUserAccessOrderEntry(marketer), true);
    assert.equal(canUserAccessOrderEntry(sariUser), false);

    // Customers (ADMIN ONLY)
    assert.equal(canUserAccessCustomers(admin), true);
    assert.equal(canUserAccessCustomers(sariUser), false);
    assert.equal(canUserAccessCustomers(marketer), false);

    // Checks & Docs (ALL roles)
    assert.equal(canUserAccessChecksDocs(admin), true);
    assert.equal(canUserAccessChecksDocs(sariUser), true);
    assert.equal(canUserAccessChecksDocs(marketer), true);

    // Marketer Cartable (MARKETER & ADMIN only)
    assert.equal(canUserAccessMarketerCartable(marketer), true);
    assert.equal(canUserAccessMarketerCartable(admin), true);
    assert.equal(canUserAccessMarketerCartable(sariUser), false);
  });
});

describe('MJ Trading v5 — Customer Directory, Order Entry, Partial Rejection & Resubmit Loop', () => {
  it('creates customer, submits blind order with bonus & price, Admin approves one & rejects one with required reason, and Marketer resubmits', () => {
    let state = createInitialSeedState();
    const admin = state.users.find((u) => u.role === 'ADMIN')!;
    const marketer = state.users.find((u) => u.role === 'MARKETER')!;

    // 1. Add Customer to Directory
    const custRes = addCustomerToState(state, {
      name: 'کلینیک تخصصی سپهر',
      phone: '09111234567',
      address: 'ساری، بلوار طالقانی، ساختمان پزشکان',
    });
    state = custRes.nextState;
    assert.equal(state.customers.length, 1);

    // 2. Marketer submits order with Paid Qty + Bonus Qty + Unit Sale Price + Terms
    const ordRes = createCustomerOrder(state, {
      customerId: custRes.customer.id,
      customerName: custRes.customer.name,
      customerPhone: custRes.customer.phone,
      customerAddress: custRes.customer.address,
      paymentTermDays: 2,
      requestedDeliveryDate: '2026-12-10',
      deliveryTimeWindow: '۱۲ تا ۱۴',
      items: [
        { productName: 'Profhilo', requestedQty: 3, bonusQty: 1, unitSalePrice: 12_000_000 },
        { productName: 'Lanluma', requestedQty: 2, bonusQty: 0, unitSalePrice: 15_000_000 },
      ],
      user: marketer,
    });
    state = ordRes.nextState;

    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).orders, 1);

    // Find Sari Profhilo batch (73 units, expiry 2028-04)
    const sariProfhilo = state.batches.find(
      (b) => b.warehouseId === SARI_WAREHOUSE_ID && b.productName === 'Profhilo',
    )!;
    assert.equal(sariProfhilo.quantity, 73);

    // 3. Reject without reason must throw
    assert.throws(() => {
      reviewCustomerOrder(state, {
        orderId: ordRes.order.id,
        user: admin,
        decisions: [
          {
            orderItemId: ordRes.order.items[0].id,
            decision: 'APPROVE',
            warehouseId: SARI_WAREHOUSE_ID,
            batchId: sariProfhilo.id,
          },
          {
            orderItemId: ordRes.order.items[1].id,
            decision: 'REJECT',
            rejectionReason: '   ',
          },
        ],
      });
    });

    // 4. Approve Profhilo (from Sari) & Reject Lanluma with reason
    const reviewRes = reviewCustomerOrder(state, {
      orderId: ordRes.order.id,
      user: admin,
      reviewDate: '2026-12-09',
      decisions: [
        {
          orderItemId: ordRes.order.items[0].id,
          decision: 'APPROVE',
          warehouseId: SARI_WAREHOUSE_ID,
          batchId: sariProfhilo.id,
        },
        {
          orderItemId: ordRes.order.items[1].id,
          decision: 'REJECT',
          rejectionReason: 'قیمت پایین‌تر از کف مصوب است',
        },
      ],
    });
    state = reviewRes.nextState;

    assert.equal(reviewRes.order.status, 'PARTIALLY_REJECTED');
    assert.equal(reviewRes.generatedInvoices.length, 1);
    const inv = reviewRes.generatedInvoices[0];
    assert.equal(inv.sourceWarehouseId, SARI_WAREHOUSE_ID);
    assert.equal(inv.items[0].quantity, 3);
    assert.equal(inv.items[0].bonusQty, 1);
    assert.equal(inv.items[0].salePrice, 12_000_000);
    assert.equal(inv.paymentTermDays, 2);
    assert.equal(inv.deliveryTimeWindow, '۱۲ تا ۱۴');

    // Available stock reserves paidQty + bonusQty (73 - 4 = 69) while physical qty stays 73 until delivery
    const sariBatchPending = state.batches.find((b) => b.id === sariProfhilo.id)!;
    assert.equal(sariBatchPending.quantity, 73);
    assert.equal(getAvailableQty(sariBatchPending, state.transferVouchers, state.salesInvoices), 69);

    // Marketer Cartable badge is now 1
    assert.equal(getMarketerCartableBadgeCount(state, marketer), 1);

    // 5. Marketer edits & resubmits the rejected item
    const rejectedItem = reviewRes.order.items.find((it) => it.status === 'REJECTED')!;
    const resubRes = resubmitRejectedOrder(state, {
      orderId: reviewRes.order.id,
      paymentTermDays: 5,
      requestedDeliveryDate: '2026-12-12',
      deliveryTimeWindow: '۱۴ تا ۱۶',
      items: [
        {
          itemId: rejectedItem.id,
          requestedQty: 2,
          bonusQty: 0,
          unitSalePrice: 18_500_000,
        },
      ],
      user: marketer,
    });
    state = resubRes.nextState;

    // Marketer badge drops to 0 and Admin Central orders badge goes back to 1
    assert.equal(getMarketerCartableBadgeCount(state, marketer), 0);
    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).orders, 1);
    assert.equal(resubRes.order.items[0].unitSalePrice, 18_500_000);

    // 6. Test deleteRejectedOrder on a fully rejected order
    const rejAllRes = reviewCustomerOrder(state, {
      orderId: resubRes.order.id,
      user: admin,
      decisions: [
        {
          orderItemId: resubRes.order.items[0].id,
          decision: 'REJECT',
          rejectionReason: 'عدم موجودی',
        },
      ],
    });
    state = rejAllRes.nextState;
    assert.equal(getMarketerCartableBadgeCount(state, marketer), 1);

    state = deleteRejectedOrder(state, { orderId: rejAllRes.order.id, user: marketer });
    assert.equal(getMarketerCartableBadgeCount(state, marketer), 0);
  });
});

describe('MJ Trading v5 — Actual Delivery Date/Time, Bonus Stock Deduction, Overdue Alarm, P&L & Customer Reports', () => {
  it('deducts paid+bonus physically, calculates dueAt & overdue days/hours alarm, computes bonus COGS in P&L, and builds Customer Reports', () => {
    let state = createInitialSeedState();
    const admin = state.users.find((u) => u.role === 'ADMIN')!;
    const sariUser = state.users.find((u) => u.username === 'sari_user')!;
    const marketer = state.users.find((u) => u.role === 'MARKETER')!;

    const sariProfhiloInitial = state.batches.find(
      (b) => b.warehouseId === SARI_WAREHOUSE_ID && b.productName === 'Profhilo',
    )!;
    const sinRes = applyStockIn(state, {
      warehouseId: SARI_WAREHOUSE_ID,
      entryDate: '2026-12-01',
      source: 'OTHER_SELLERS',
      supplierName: 'پخش دارویی و زیبایی آریاطب',
      productName: 'Profhilo',
      quantity: 2,
      unit: 'عدد',
      expiryDate: sariProfhiloInitial.expiryDate,
      purchasePrice: 8_000_000,
      user: admin,
    });
    state = sinRes.nextState;
    const sariProfhilo = state.batches.find((b) => b.id === sariProfhiloInitial.id)!;
    assert.equal(sariProfhilo.quantity, sariProfhiloInitial.quantity + 2);
    assert.equal(sariProfhilo.purchasePrice, 8_000_000);

    // Add customer & order (3 paid + 1 bonus @ 12M, paymentTermDays = 2)
    const custRes = addCustomerToState(state, {
      name: 'کلینیک تخصصی سپهر',
      phone: '09111234567',
      address: 'ساری',
    });
    state = custRes.nextState;

    const ordRes = createCustomerOrder(state, {
      customerId: custRes.customer.id,
      customerName: custRes.customer.name,
      customerPhone: custRes.customer.phone,
      customerAddress: custRes.customer.address,
      paymentTermDays: 2,
      requestedDeliveryDate: '2026-12-05',
      deliveryTimeWindow: '۱۰ تا ۱۲',
      items: [
        { productName: 'Profhilo', requestedQty: 3, bonusQty: 1, unitSalePrice: 12_000_000 },
      ],
      user: marketer,
    });
    state = ordRes.nextState;

    const revRes = reviewCustomerOrder(state, {
      orderId: ordRes.order.id,
      user: admin,
      reviewDate: '2026-12-05',
      decisions: [
        {
          orderItemId: ordRes.order.items[0].id,
          decision: 'APPROVE',
          warehouseId: SARI_WAREHOUSE_ID,
          batchId: sariProfhilo.id,
        },
      ],
    });
    state = revRes.nextState;
    const invoice = revRes.generatedInvoices[0];

    // Before delivery: Admin unpaid invoice shows AWAITING_DELIVERY (red) and increments Central invoices badge
    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).invoices, 1);
    assert.equal(computePaymentOverdueStatus(invoice).state, 'AWAITING_DELIVERY');

    // Sari warehousekeeper delivers on 2026-12-05 at 10:00
    const delRes = confirmSaleItemDelivery(state, {
      invoiceId: invoice.id,
      itemId: invoice.items[0].id,
      user: sariUser,
      actualDeliveryDate: '2026-12-05',
      actualDeliveryTime: '10:00',
    });
    state = delRes.nextState;

    // Physical stock deducted by paid + bonus = 4 (75 -> 71)
    const afterBatch = state.batches.find((b) => b.id === sariProfhilo.id)!;
    assert.equal(afterBatch.quantity, 71);
    assert.equal(delRes.invoice.status, 'COMPLETED');
    assert.equal(delRes.invoice.actualDeliveryDate, '2026-12-05');
    assert.equal(delRes.invoice.actualDeliveryTime, '10:00');
    assert.ok(delRes.invoice.deliveredAt);
    assert.ok(delRes.invoice.dueAt);

    // Check dueAt = deliveredAt + 2 days (48h). At +5 days 5 hours after deliveredAt -> 3 days 5 hours overdue!
    const deliveredMs = Date.parse(delRes.invoice.deliveredAt!);
    const checkNowMs = deliveredMs + (5 * 24 + 5) * 60 * 60 * 1000;
    const overdue = computePaymentOverdueStatus(delRes.invoice, checkNowMs);
    assert.equal(overdue.state, 'OVERDUE');
    assert.equal(overdue.isRed, true);
    assert.equal(overdue.overdueDays, 3);
    assert.equal(overdue.overdueHours, 5);
    assert.equal(overdue.label, 'آلارم تاخیر پرداخت: 3 روز و 5 ساعت تاخیر');

    // Verify P&L: Revenue = 3 * 12M = 36M; Cost = (3 + 1) * 8M = 32M; Profit = +4M
    const pnl = calculateProfitLoss(state, '2026-12-01', '2026-12-31');
    assert.equal(pnl.totalRevenue, 36_000_000);
    assert.equal(pnl.totalCost, 32_000_000);
    assert.equal(pnl.netProfit, 4_000_000);

    // Customer report BEFORE cash collection -> DEBTOR 36M, Profit +4M
    let reports = buildCustomerReports(state);
    assert.equal(reports.length, 1);
    assert.equal(reports[0].accountStatus, 'DEBTOR');
    assert.equal(reports[0].netDebtBalance, 36_000_000);
    assert.equal(reports[0].totalNetProfit, 4_000_000);

    // Admin confirms Cash Collection -> badge drops to 0, status SETTLED
    const cashRes = confirmInvoiceCashCollected(state, {
      invoiceId: invoice.id,
      user: admin,
    });
    state = cashRes.nextState;
    assert.equal(cashRes.invoice.cashCollected, true);
    assert.equal(computePaymentOverdueStatus(cashRes.invoice, checkNowMs).state, 'COLLECTED');
    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).invoices, 0);

    reports = buildCustomerReports(state);
    assert.equal(reports[0].accountStatus, 'SETTLED');
    assert.equal(reports[0].netDebtBalance, 0);

    // Customer returns 1 paid unit -> becomes CREDITOR (-12M) after Sari confirms return
    const retCreate = createCustomerReturn(state, {
      receivingWarehouseId: SARI_WAREHOUSE_ID,
      originalInvoiceId: invoice.id,
      date: '2026-12-08',
      reason: 'انصراف از خرید',
      items: [{ originalInvoiceItemId: invoice.items[0].id, quantity: 1 }],
      user: sariUser,
    });
    state = retCreate.nextState;
    assert.equal(getCartableSubTabCounts(state, SARI_WAREHOUSE_ID).returns, 1);

    const retConf = confirmReturnItem(state, {
      returnDocId: retCreate.returnDoc.id,
      itemId: retCreate.returnDoc.items[0].id,
      user: sariUser,
      confirmedDate: '2026-12-08',
    });
    state = retConf.nextState;

    // Stock restored by 1 (71 -> 72), customer now CREDITOR by 12M, P&L profit = 0 (24M rev - 24M cost)
    assert.equal(state.batches.find((b) => b.id === sariProfhilo.id)!.quantity, 72);
    reports = buildCustomerReports(state);
    assert.equal(reports[0].accountStatus, 'CREDITOR');
    assert.equal(reports[0].netDebtBalance, -12_000_000);
    assert.equal(reports[0].totalNetProfit, 0);

    // Sanity check timestamp helper
    const iso = buildDeliveryTimestampIso('2026-12-05', '17:15');
    const due = addDaysToIsoTimestamp(iso, 3);
    assert.equal(Date.parse(due) - Date.parse(iso), 3 * 24 * 60 * 60 * 1000);
  });
});

describe('MJ Trading v5 — Checks & Documents Workflow + Transfers + Matrix Highlighting', () => {
  it('routes submitted checks/docs to Admin Central Cartable and confirms receipt', () => {
    let state = createInitialSeedState();
    const admin = state.users.find((u) => u.role === 'ADMIN')!;
    const marketer = state.users.find((u) => u.role === 'MARKETER')!;
    const sariUser = state.users.find((u) => u.username === 'sari_user')!;

    const docRes = createCheckDoc(state, {
      type: 'CHECK',
      description: 'چک صیادی کلینیک سپهر بابت فاکتور آذر',
      documentNumber: 'SAYAD-984512',
      docDate: '2027-01-15',
      amount: 36_000_000,
      destinationWarehouseId: CENTRAL_WAREHOUSE_ID,
      sentDate: '2026-12-09',
      user: marketer,
    });
    state = docRes.nextState;

    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).checks, 1);
    assert.equal(getCartableBadgeCount(state, CENTRAL_WAREHOUSE_ID), 1);

    // Branch user cannot confirm receipt
    assert.throws(() => {
      confirmCheckDocReceipt(state, { docId: docRes.doc.id, user: sariUser });
    });

    // Admin confirms receipt
    const confRes = confirmCheckDocReceipt(state, {
      docId: docRes.doc.id,
      user: admin,
      receivedAt: '2026-12-09',
    });
    state = confRes.nextState;
    assert.equal(confRes.doc.status, 'RECEIVED');
    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).checks, 0);
  });

  it('handles inter-warehouse transfer and clean matrix highlighting', () => {
    let state = createInitialSeedState();
    const admin = state.users.find((u) => u.role === 'ADMIN')!;
    const rashtUser = state.users.find((u) => u.username === 'rasht_user')!;
    const sariProfhilo = state.batches.find(
      (b) => b.warehouseId === SARI_WAREHOUSE_ID && b.productName === 'Profhilo',
    )!;

    const trfRes = createTransferVoucher(state, {
      sourceWarehouseId: SARI_WAREHOUSE_ID,
      destinationWarehouseId: RASHT_WAREHOUSE_ID,
      date: '2026-12-09',
      items: [{ sourceBatchId: sariProfhilo.id, quantity: 5 }],
      user: admin,
    });
    state = trfRes.nextState;
    assert.equal(getCartableSubTabCounts(state, RASHT_WAREHOUSE_ID).transfers, 1);

    const confTrf = confirmTransferItem(state, {
      voucherId: trfRes.voucher.id,
      itemId: trfRes.voucher.items[0].id,
      user: rashtUser,
    });
    state = confTrf.nextState;
    assert.equal(getCartableSubTabCounts(state, RASHT_WAREHOUSE_ID).transfers, 0);
    assert.equal(state.batches.find((b) => b.id === sariProfhilo.id)!.quantity, 68);

    // Verify matrix clean display
    const neverHeld = getMatrixCellDisplay({
      batch: undefined,
      isActiveWarehouse: false,
      rowTotalStock: 68,
    });
    assert.equal(neverHeld.tone, 'NEVER_HELD');
    assert.equal(neverHeld.text, '—');

    // Direct branch sale saves null price
    const rashtBatch = state.batches.find(
      (b) => b.warehouseId === RASHT_WAREHOUSE_ID && b.productName === 'Profhilo',
    )!;
    const saleRes = createSalesInvoice(state, {
      sourceWarehouseId: RASHT_WAREHOUSE_ID,
      customerName: 'مطب دکتر راد',
      date: '2026-12-09',
      items: [{ sourceBatchId: rashtBatch.id, quantity: 1, salePrice: 999 }],
      user: rashtUser,
    });
    assert.equal(saleRes.invoice.items[0].salePrice, null);
  });
});
