import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  acknowledgeCustomerReturn,
  addCustomerToState,
  addDaysToIsoTimestamp,
  addProductToCatalog,
  addReturnReasonToState,
  addSupplierToState,
  addUnitToState,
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
  confirmSaleItemDelivery,
  confirmTransferItem,
  createCheckDoc,
  createCustomerOrder,
  createCustomerReturn,
  createSalesInvoice,
  createTransferVoucher,
  deleteCustomerFromState,
  deleteProductFromState,
  deleteRejectedOrder,
  deleteReturnReasonFromState,
  deleteSupplierFromState,
  deleteUnitFromState,
  evaluateExpiryStatus,
  formatExpiryDisplay,
  getAllowedSourceWarehouses,
  getAvailableQty,
  getCartableBadgeCount,
  getCartableSubTabCounts,
  getMarketerCartableBadgeCount,
  getMatrixCellDisplay,
  parseExpiryDateUtc,
  renameProductInState,
  renameReturnReasonInState,
  renameSupplierInState,
  renameUnitInState,
  resubmitRejectedOrder,
  reviewCustomerOrder,
  updateCustomerInState,
} from './domainLogic';
import {
  CENTRAL_WAREHOUSE_ID,
  createInitialSeedState,
  DEFAULT_UNITS,
  GOLESTAN_WAREHOUSE_ID,
  MASTER_PRODUCT_CATALOG,
  RASHT_WAREHOUSE_ID,
  SARI_WAREHOUSE_ID,
  STATE_VERSION,
} from './seedData';
import {
  gregorianIsoToShamsi,
  gregorianToJalali,
  isJalaliLeapYear,
  jalaliToGregorian,
  shamsiAndTimeToIsoTimestamp,
  shamsiToGregorianIso,
} from '../utils/jalali';

describe('MJ Trading v7 — Jalali (Shamsi) Calendar Engine', () => {
  it('converts Gregorian <-> Jalali accurately including leap years and timestamps', () => {
    // 2026-12-09 <-> 1405/09/18
    assert.deepEqual(gregorianToJalali(2026, 12, 9), { jy: 1405, jm: 9, jd: 18 });
    assert.deepEqual(jalaliToGregorian(1405, 9, 18), { gy: 2026, gm: 12, gd: 9 });
    assert.equal(gregorianIsoToShamsi('2026-12-09'), '1405/09/18');
    assert.equal(shamsiToGregorianIso('1405/09/18'), '2026-12-09');

    // Nowruz 1405 <-> 2026-03-21
    assert.equal(shamsiToGregorianIso('1405/01/01'), '2026-03-21');
    assert.equal(gregorianIsoToShamsi('2026-03-21'), '1405/01/01');

    // Leap year check: 1403 is leap (30 Esfand = 2025-03-20), 1404 & 1405 are not
    assert.equal(isJalaliLeapYear(1403), true);
    assert.equal(isJalaliLeapYear(1404), false);
    assert.equal(isJalaliLeapYear(1405), false);
    assert.equal(shamsiToGregorianIso('1403/12/30'), '2025-03-20');

    // Shamsi date + HH:mm -> exact ISO timestamp
    const iso = shamsiAndTimeToIsoTimestamp('1405/09/14', '10:00');
    const gDate = new Date(iso);
    assert.equal(gDate.getFullYear(), 2026);
    assert.equal(gDate.getMonth(), 11); // December (0-indexed)
    assert.equal(gDate.getDate(), 5);
    assert.equal(gDate.getHours(), 10);
    assert.equal(gDate.getMinutes(), 0);
  });
});

describe('MJ Trading v7 — Seed Integrity, Warehouse Codes, & Opening Batch Accounting', () => {
  it('seeds v7 state with 38 canonical products, warehouse codes, opening history, and exact stock totals', () => {
    const state = createInitialSeedState();
    assert.equal(state.version, STATE_VERSION);
    assert.equal(STATE_VERSION, 7);
    assert.equal(state.productCatalog.length, 38);
    assert.equal(MASTER_PRODUCT_CATALOG.length, 38);
    assert.equal(new Set(MASTER_PRODUCT_CATALOG).size, 38);
    assert.deepEqual(state.units, DEFAULT_UNITS);

    const catalogSet = new Set(MASTER_PRODUCT_CATALOG);
    for (const batch of state.batches) {
      assert.ok(catalogSet.has(batch.productName));
      assert.equal(batch.totalIn, batch.quantity);
      assert.equal(batch.totalOut, 0);
      assert.equal(batch.history.length, 1);
      assert.equal(batch.history[0].eventType, 'OPENING');
      assert.equal(batch.history[0].inQty, batch.quantity);
      assert.equal(batch.history[0].balanceAfter, batch.quantity);
    }

    assert.deepEqual(
      state.warehouses.map((w) => ({ name: w.name, code: w.code })),
      [
        { name: 'انبار مرکزی (نوشهر)', code: 'MJ' },
        { name: 'انبار ساری', code: 'SA' },
        { name: 'انبار رشت', code: 'RA' },
        { name: 'انبار گلستان (علی‌آباد)', code: 'AL' },
      ],
    );

    const centralBatches = state.batches.filter(
      (b) => b.warehouseId === CENTRAL_WAREHOUSE_ID,
    );
    const sariBatches = state.batches.filter(
      (b) => b.warehouseId === SARI_WAREHOUSE_ID,
    );
    const rashtBatches = state.batches.filter(
      (b) => b.warehouseId === RASHT_WAREHOUSE_ID,
    );
    const golestanBatches = state.batches.filter(
      (b) => b.warehouseId === GOLESTAN_WAREHOUSE_ID,
    );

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

    // Zero demo transactions
    assert.equal(state.customers.length, 0);
    assert.equal(state.stockInRecords.length, 0);
    assert.equal(state.transferVouchers.length, 0);
    assert.equal(state.salesInvoices.length, 0);
    assert.equal(state.customerReturns.length, 0);
    assert.equal(state.customerOrders.length, 0);
    assert.equal(state.checksDocs.length, 0);
  });

  it('safely parses Gregorian medicine expiry dates without NaN or false alerts', () => {
    const ym = parseExpiryDateUtc('2028-04');
    assert.ok(ym instanceof Date);
    assert.equal(Number.isNaN(ym!.getTime()), false);
    assert.equal(parseExpiryDateUtc(''), null);
    assert.equal(formatExpiryDisplay(''), '—');
    assert.equal(formatExpiryDisplay('2028-04'), '2028-04');
    assert.equal(evaluateExpiryStatus('', '2026-12-09').isAlert, false);
    assert.equal(evaluateExpiryStatus('2027-03', '2026-12-09').status, 'NEAR_EXPIRY');
    assert.equal(evaluateExpiryStatus('2026-06', '2026-12-09').status, 'EXPIRED');
  });
});

describe('MJ Trading v7 — Strict RBAC Access Controls', () => {
  it('enforces exact access matrix for ADMIN, BRANCH_USER, and MARKETER', () => {
    const state = createInitialSeedState();
    const admin = state.users.find((u) => u.role === 'ADMIN')!;
    const sariUser = state.users.find((u) => u.username === 'sari_user')!;
    const marketer = state.users.find((u) => u.role === 'MARKETER')!;
    const central = state.warehouses.find((w) => w.isCentral)!;
    const sari = state.warehouses.find((w) => w.id === SARI_WAREHOUSE_ID)!;
    const rasht = state.warehouses.find((w) => w.id === RASHT_WAREHOUSE_ID)!;

    assert.equal(canUserAccessWarehouse(admin, central), true);
    assert.equal(canUserAccessWarehouse(sariUser, central), false);
    assert.equal(canUserAccessWarehouse(marketer, central), false);

    assert.equal(canUserAccessBranchesHub(admin), true);
    assert.equal(canUserAccessBranchesHub(sariUser), true);
    assert.equal(canUserAccessBranchesHub(marketer), false);
    assert.equal(canUserAccessWarehouse(sariUser, sari), true);
    assert.equal(canUserAccessWarehouse(sariUser, rasht), false);
    assert.deepEqual(
      getAllowedSourceWarehouses(sariUser, state.warehouses).map((w) => w.id),
      [SARI_WAREHOUSE_ID],
    );

    assert.equal(canUserAccessOrderEntry(admin), true);
    assert.equal(canUserAccessOrderEntry(marketer), true);
    assert.equal(canUserAccessOrderEntry(sariUser), false);

    assert.equal(canUserAccessCustomers(admin), true);
    assert.equal(canUserAccessCustomers(sariUser), false);
    assert.equal(canUserAccessCustomers(marketer), false);

    assert.equal(canUserAccessChecksDocs(admin), true);
    assert.equal(canUserAccessChecksDocs(sariUser), true);
    assert.equal(canUserAccessChecksDocs(marketer), true);

    assert.equal(canUserAccessMarketerCartable(marketer), true);
    assert.equal(canUserAccessMarketerCartable(admin), true);
    assert.equal(canUserAccessMarketerCartable(sariUser), false);
  });
});

describe('MJ Trading v7 — Prefixed Doc Numbering, Guaranteed Inventory Accounting, Immediate Returns & Admin Alert', () => {
  it('runs complete Order -> AR-1405-0001 Invoice -> Delivery Deduction & History -> Overdue Alarm -> Immediate Return & Admin Alert -> P&L & Reports', () => {
    let state = createInitialSeedState();
    const admin = state.users.find((u) => u.role === 'ADMIN')!;
    const sariUser = state.users.find((u) => u.username === 'sari_user')!;
    const marketer = state.users.find((u) => u.role === 'MARKETER')!;

    // 1. Stock-In +2 Profhilo to Sari (73 -> 75, totalIn=75, totalOut=0, purchasePrice=8M)
    const sariProfhiloInitial = state.batches.find(
      (b) => b.warehouseId === SARI_WAREHOUSE_ID && b.productName === 'Profhilo',
    )!;
    assert.equal(sariProfhiloInitial.quantity, 73);

    const sinRes = applyStockIn(state, {
      warehouseId: SARI_WAREHOUSE_ID,
      entryDate: '1405/09/10',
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
    assert.equal(sariProfhilo.totalIn, 75);
    assert.equal(sariProfhilo.totalOut, 0);
    assert.equal(sariProfhilo.quantity, 75);
    assert.equal(sariProfhilo.history.length, 2);
    assert.equal(sariProfhilo.history[1].eventType, 'STOCK_IN');
    assert.equal(sariProfhilo.history[1].inQty, 2);
    assert.equal(sariProfhilo.history[1].balanceAfter, 75);

    // 2. Add Customer with required Latin shortCode "AR"
    const custRes = addCustomerToState(state, {
      name: 'کلینیک تخصصی آرا',
      shortCode: 'ar',
      phone: '09111234567',
      address: 'ساری، بلوار طالقانی',
    });
    state = custRes.nextState;
    assert.equal(custRes.customer.shortCode, 'AR');

    // 3. Marketer submits blind order with Shamsi delivery date
    const ordRes = createCustomerOrder(state, {
      customerId: custRes.customer.id,
      customerName: custRes.customer.name,
      customerPhone: custRes.customer.phone,
      customerAddress: custRes.customer.address,
      paymentTermDays: 2,
      requestedDeliveryDate: '1405/09/14',
      deliveryTimeWindow: '۱۰ تا ۱۲',
      items: [
        {
          productName: 'Profhilo',
          requestedQty: 3,
          bonusQty: 1,
          unitSalePrice: 12_000_000,
        },
        {
          productName: 'Lanluma',
          requestedQty: 2,
          bonusQty: 0,
          unitSalePrice: 15_000_000,
        },
      ],
      user: marketer,
    });
    state = ordRes.nextState;
    assert.match(ordRes.order.orderNumber, /^ORD-1405-0001$/);
    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).orders, 1);

    // 4. Admin approves Profhilo from Sari & rejects Lanluma with reason
    const revRes = reviewCustomerOrder(state, {
      orderId: ordRes.order.id,
      user: admin,
      reviewDate: '1405/09/14',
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
    state = revRes.nextState;
    assert.equal(revRes.order.status, 'PARTIALLY_REJECTED');
    assert.equal(revRes.generatedInvoices.length, 1);

    // Custom prefixed Invoice number: AR-1405-0001
    const invoice = revRes.generatedInvoices[0];
    assert.equal(invoice.documentNumber, 'AR-1405-0001');
    assert.equal(invoice.sourceWarehouseId, SARI_WAREHOUSE_ID);

    // Physical stock still 75 until delivery, available = 75 - 4 = 71
    const pendingBatch = state.batches.find((b) => b.id === sariProfhilo.id)!;
    assert.equal(pendingBatch.quantity, 75);
    assert.equal(
      getAvailableQty(pendingBatch, state.transferVouchers, state.salesInvoices),
      71,
    );

    // Marketer cartable badge is 1; test resubmit & delete flow
    assert.equal(getMarketerCartableBadgeCount(state, marketer), 1);
    const rejectedItem = revRes.order.items.find((it) => it.status === 'REJECTED')!;
    const resubRes = resubmitRejectedOrder(state, {
      orderId: revRes.order.id,
      paymentTermDays: 5,
      requestedDeliveryDate: '1405/09/20',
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
    assert.equal(getMarketerCartableBadgeCount(state, marketer), 0);

    // Reject again and delete
    const rej2 = reviewCustomerOrder(state, {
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
    state = deleteRejectedOrder(rej2.nextState, {
      orderId: rej2.order.id,
      user: marketer,
    });
    assert.equal(getMarketerCartableBadgeCount(state, marketer), 0);

    // 5. Sari user confirms delivery of AR-1405-0001 on Shamsi 1405/09/14 at 10:00
    const delRes = confirmSaleItemDelivery(state, {
      invoiceId: invoice.id,
      itemId: invoice.items[0].id,
      user: sariUser,
      actualDeliveryDate: '1405/09/14',
      actualDeliveryTime: '10:00',
    });
    state = delRes.nextState;

    // Guaranteed inventory accounting: totalIn=75, totalOut=4, quantity=71, history entry recorded
    const afterDeliveryBatch = state.batches.find((b) => b.id === sariProfhilo.id)!;
    assert.equal(afterDeliveryBatch.totalIn, 75);
    assert.equal(afterDeliveryBatch.totalOut, 4);
    assert.equal(afterDeliveryBatch.quantity, 71);
    assert.equal(afterDeliveryBatch.history.length, 3);
    assert.equal(afterDeliveryBatch.history[2].eventType, 'SALE_DELIVERY');
    assert.equal(afterDeliveryBatch.history[2].outQty, 4);
    assert.equal(afterDeliveryBatch.history[2].documentNumber, 'AR-1405-0001');
    assert.equal(afterDeliveryBatch.history[2].balanceAfter, 71);

    // Overdue alarm: 5 days 5 hours after delivery with 2-day term -> 3 days 5 hours overdue
    const deliveredMs = Date.parse(delRes.invoice.deliveredAt!);
    const checkNowMs = deliveredMs + (5 * 24 + 5) * 60 * 60 * 1000;
    const overdue = computePaymentOverdueStatus(delRes.invoice, checkNowMs);
    assert.equal(overdue.state, 'OVERDUE');
    assert.equal(overdue.overdueDays, 3);
    assert.equal(overdue.overdueHours, 5);
    assert.equal(overdue.label, 'آلارم تاخیر پرداخت: 3 روز و 5 ساعت تاخیر');

    // Verify P&L with Shamsi date range: Rev 36M - Cost 32M = +4M
    const pnl = calculateProfitLoss(state, '1405/09/01', '1405/09/30');
    assert.equal(pnl.totalRevenue, 36_000_000);
    assert.equal(pnl.totalCost, 32_000_000);
    assert.equal(pnl.netProfit, 4_000_000);

    // Cash collection
    const cashRes = confirmInvoiceCashCollected(state, {
      invoiceId: invoice.id,
      user: admin,
    });
    state = cashRes.nextState;
    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).invoices, 0);

    // 6. Upgraded Customer Return: IMMEDIATELY updates batch stock + amends invoice + alerts Admin Cartable!
    const retCreate = createCustomerReturn(state, {
      receivingWarehouseId: SARI_WAREHOUSE_ID,
      originalInvoiceId: invoice.id,
      date: '1405/09/17',
      reason: 'انصراف از خرید',
      items: [{ originalInvoiceItemId: invoice.items[0].id, quantity: 1 }],
      user: sariUser,
    });
    state = retCreate.nextState;
    assert.equal(retCreate.returnDoc.documentNumber, 'RET-1405-0001');
    assert.equal(retCreate.returnDoc.status, 'COMPLETED');
    assert.equal(retCreate.returnDoc.adminAcknowledged, false);

    // Batch IMMEDIATELY updated: totalIn=76, totalOut=4, quantity=72, history has CUSTOMER_RETURN
    const afterReturnBatch = state.batches.find((b) => b.id === sariProfhilo.id)!;
    assert.equal(afterReturnBatch.totalIn, 76);
    assert.equal(afterReturnBatch.totalOut, 4);
    assert.equal(afterReturnBatch.quantity, 72);
    assert.equal(afterReturnBatch.history[3].eventType, 'CUSTOMER_RETURN');
    assert.equal(afterReturnBatch.history[3].inQty, 1);
    assert.equal(afterReturnBatch.history[3].documentNumber, 'RET-1405-0001');
    assert.equal(afterReturnBatch.history[3].balanceAfter, 72);

    // Original invoice item immediately tracks returnedQty = 1
    const amendedInv = state.salesInvoices.find((i) => i.id === invoice.id)!;
    assert.equal(amendedInv.items[0].returnedQty, 1);

    // Central Admin Cartable immediately shows 1 red return alert!
    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).returns, 1);

    // Admin acknowledges the return alert -> badge drops to 0
    const ackRes = acknowledgeCustomerReturn(state, {
      returnDocId: retCreate.returnDoc.id,
      user: admin,
      acknowledgedDate: '1405/09/18',
    });
    state = ackRes.nextState;
    assert.equal(ackRes.returnDoc.adminAcknowledged, true);
    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).returns, 0);

    // Customer report now shows CREDITOR by 12M & Net Profit 0 (24M rev - 24M cost)
    const reports = buildCustomerReports(state);
    assert.equal(reports[0].accountStatus, 'CREDITOR');
    assert.equal(reports[0].netDebtBalance, -12_000_000);
    assert.equal(reports[0].totalNetProfit, 0);

    // Timestamp sanity helper with Shamsi date
    const iso = buildDeliveryTimestampIso('1405/09/14', '17:15');
    const due = addDaysToIsoTimestamp(iso, 3);
    assert.equal(Date.parse(due) - Date.parse(iso), 3 * 24 * 60 * 60 * 1000);
  });

  it('guarantees stock deduction via fallback batch match even if sourceBatchId is stale', () => {
    let state = createInitialSeedState();
    const admin = state.users.find((u) => u.role === 'ADMIN')!;
    const sariUser = state.users.find((u) => u.username === 'sari_user')!;
    const sariProfhilo = state.batches.find(
      (b) => b.warehouseId === SARI_WAREHOUSE_ID && b.productName === 'Profhilo',
    )!;

    const saleRes = createSalesInvoice(state, {
      sourceWarehouseId: SARI_WAREHOUSE_ID,
      customerName: 'مطب تست',
      date: '1405/09/18',
      items: [{ sourceBatchId: sariProfhilo.id, quantity: 3, salePrice: 10_000_000 }],
      user: admin,
    });
    // Fallback invoice doc prefix is CU when customer has no shortCode
    assert.equal(saleRes.invoice.documentNumber, 'CU-1405-0001');

    // Simulate stale sourceBatchId
    const mutatedState = {
      ...saleRes.nextState,
      salesInvoices: saleRes.nextState.salesInvoices.map((inv) =>
        inv.id === saleRes.invoice.id
          ? {
              ...inv,
              items: inv.items.map((it) => ({
                ...it,
                sourceBatchId: 'stale-nonexistent-batch-id',
              })),
            }
          : inv,
      ),
    };

    const delRes = confirmSaleItemDelivery(mutatedState, {
      invoiceId: saleRes.invoice.id,
      itemId: saleRes.invoice.items[0].id,
      user: sariUser,
      actualDeliveryDate: '1405/09/18',
      actualDeliveryTime: '11:00',
    });

    const updatedBatch = delRes.nextState.batches.find(
      (b) => b.id === sariProfhilo.id,
    )!;
    assert.equal(updatedBatch.totalOut, 3);
    assert.equal(updatedBatch.quantity, 70);
  });
});

describe('MJ Trading v7 — Transfers Prefixed Numbering, Checks/Docs, & Master-List CRUD Guards', () => {
  it('generates SA-1405-0001 for Sari transfer, updates source totalOut & dest totalIn + histories', () => {
    let state = createInitialSeedState();
    const admin = state.users.find((u) => u.role === 'ADMIN')!;
    const rashtUser = state.users.find((u) => u.username === 'rasht_user')!;
    const sariProfhilo = state.batches.find(
      (b) => b.warehouseId === SARI_WAREHOUSE_ID && b.productName === 'Profhilo',
    )!;

    const trfRes = createTransferVoucher(state, {
      sourceWarehouseId: SARI_WAREHOUSE_ID,
      destinationWarehouseId: RASHT_WAREHOUSE_ID,
      date: '1405/09/18',
      items: [{ sourceBatchId: sariProfhilo.id, quantity: 5 }],
      user: admin,
    });
    state = trfRes.nextState;
    assert.equal(trfRes.voucher.documentNumber, 'SA-1405-0001');
    assert.equal(getCartableSubTabCounts(state, RASHT_WAREHOUSE_ID).transfers, 1);

    const confTrf = confirmTransferItem(state, {
      voucherId: trfRes.voucher.id,
      itemId: trfRes.voucher.items[0].id,
      user: rashtUser,
      confirmedDate: '1405/09/18',
    });
    state = confTrf.nextState;

    const updatedSari = state.batches.find((b) => b.id === sariProfhilo.id)!;
    assert.equal(updatedSari.totalIn, 73);
    assert.equal(updatedSari.totalOut, 5);
    assert.equal(updatedSari.quantity, 68);
    assert.equal(updatedSari.history.at(-1)?.eventType, 'TRANSFER_OUT');
    assert.equal(updatedSari.history.at(-1)?.documentNumber, 'SA-1405-0001');

    const destRasht = state.batches.find(
      (b) =>
        b.warehouseId === RASHT_WAREHOUSE_ID &&
        b.productName === 'Profhilo' &&
        b.expiryDate === sariProfhilo.expiryDate,
    )!;
    assert.ok(destRasht);
    assert.equal(destRasht.history.at(-1)?.eventType, 'TRANSFER_IN');
    assert.equal(destRasht.history.at(-1)?.inQty, 5);
    assert.equal(destRasht.history.at(-1)?.documentNumber, 'SA-1405-0001');

    // Matrix clean display
    const neverHeld = getMatrixCellDisplay({
      batch: undefined,
      isActiveWarehouse: false,
      rowTotalStock: 68,
    });
    assert.equal(neverHeld.tone, 'NEVER_HELD');
    assert.equal(neverHeld.text, '—');

    // Branch sale saves null price
    const saleRes = createSalesInvoice(state, {
      sourceWarehouseId: RASHT_WAREHOUSE_ID,
      customerName: 'مطب دکتر راد',
      date: '1405/09/18',
      items: [{ sourceBatchId: destRasht.id, quantity: 1, salePrice: 999 }],
      user: rashtUser,
    });
    assert.equal(saleRes.invoice.items[0].salePrice, null);
  });

  it('enforces Master-List CRUD and safe deletion guards across Products, Customers, Suppliers, Return Reasons, and Units', () => {
    let state = createInitialSeedState();

    // Products: cannot delete product with active stock ("Profhilo"), can add/rename/delete unused
    assert.throws(() => deleteProductFromState(state, 'Profhilo'));
    const pAdd = addProductToCatalog(state, 'TestProductX');
    state = pAdd.nextState;
    assert.ok(state.productCatalog.includes('TestProductX'));
    const pRen = renameProductInState(state, 'TestProductX', 'TestProductY');
    state = pRen.nextState;
    assert.ok(state.productCatalog.includes('TestProductY'));
    state = deleteProductFromState(state, 'TestProductY');
    assert.equal(state.productCatalog.includes('TestProductY'), false);

    // Suppliers: add, rename, delete
    const sAdd = addSupplierToState(state, 'شرکت پخش آزمون');
    state = sAdd.nextState;
    const sRen = renameSupplierInState(state, 'شرکت پخش آزمون', 'شرکت پخش برتر');
    state = sRen.nextState;
    assert.ok(state.suppliers.includes('شرکت پخش برتر'));
    state = deleteSupplierFromState(state, 'شرکت پخش برتر');
    assert.equal(state.suppliers.includes('شرکت پخش برتر'), false);

    // Return Reasons: add, rename, delete
    const rAdd = addReturnReasonToState(state, 'نقص پلمپ');
    state = rAdd.nextState;
    const rRen = renameReturnReasonInState(state, 'نقص پلمپ', 'مخدوش بودن پلمپ');
    state = rRen.nextState;
    assert.ok(state.returnReasons.includes('مخدوش بودن پلمپ'));
    state = deleteReturnReasonFromState(state, 'مخدوش بودن پلمپ');
    assert.equal(state.returnReasons.includes('مخدوش بودن پلمپ'), false);

    // Units: add, rename, delete
    const uAdd = addUnitToState(state, 'کارتن');
    state = uAdd.nextState;
    const uRen = renameUnitInState(state, 'کارتن', 'باکس');
    state = uRen.nextState;
    assert.ok(state.units.includes('باکس'));
    state = deleteUnitFromState(state, 'باکس');
    assert.equal(state.units.includes('باکس'), false);

    // Customers: add, update, delete (unused succeeds; used fails)
    const cAdd = addCustomerToState(state, {
      name: 'مطب نمونه',
      shortCode: 'NM',
      phone: '09120000000',
      address: 'تهران',
    });
    state = cAdd.nextState;
    const cUpd = updateCustomerInState(state, {
      id: cAdd.customer.id,
      name: 'کلینیک نمونه جدید',
      shortCode: 'NM2',
      phone: '09120000001',
      address: 'ساری',
    });
    state = cUpd.nextState;
    assert.equal(cUpd.customer.shortCode, 'NM2');
    state = deleteCustomerFromState(state, cAdd.customer.id);
    assert.equal(state.customers.length, 0);
  });

  it('routes submitted checks/docs with Shamsi dates to Admin Central Cartable and confirms receipt', () => {
    let state = createInitialSeedState();
    const admin = state.users.find((u) => u.role === 'ADMIN')!;
    const marketer = state.users.find((u) => u.role === 'MARKETER')!;
    const sariUser = state.users.find((u) => u.username === 'sari_user')!;

    const docRes = createCheckDoc(state, {
      type: 'CHECK',
      description: 'چک صیادی کلینیک آرا',
      documentNumber: 'SAYAD-984512',
      docDate: '1405/10/25',
      amount: 36_000_000,
      destinationWarehouseId: CENTRAL_WAREHOUSE_ID,
      sentDate: '1405/09/18',
      user: marketer,
    });
    state = docRes.nextState;
    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).checks, 1);
    assert.equal(getCartableBadgeCount(state, CENTRAL_WAREHOUSE_ID), 1);

    assert.throws(() => {
      confirmCheckDocReceipt(state, { docId: docRes.doc.id, user: sariUser });
    });

    const confRes = confirmCheckDocReceipt(state, {
      docId: docRes.doc.id,
      user: admin,
      receivedAt: '1405/09/18',
    });
    state = confRes.nextState;
    assert.equal(confRes.doc.status, 'RECEIVED');
    assert.equal(getCartableSubTabCounts(state, CENTRAL_WAREHOUSE_ID).checks, 0);
  });
});
