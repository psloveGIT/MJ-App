import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addReturnReasonToState,
  addSupplierToState,
  applyStockIn,
  buildInventoryMatrixRows,
  calculateProfitLoss,
  canUserAccessBranchesHub,
  canUserAccessOrderEntry,
  canUserAccessWarehouse,
  confirmReturnItem,
  confirmSaleItemDelivery,
  confirmTransferItem,
  createCustomerOrder,
  createCustomerReturn,
  createSalesInvoice,
  createTransferVoucher,
  evaluateExpiryStatus,
  getAllowedSourceWarehouses,
  getAvailableQty,
  getCartableBadgeCount,
  getMatrixCellDisplay,
  getRemainingReturnableQty,
  reviewCustomerOrder,
  updateSaleItemPrice,
} from './domainLogic';
import {
  canGoBack,
  createInitialNavStack,
  getCurrentRoute,
  goBackRoute,
  goHomeRoute,
  pushRoute,
} from './navigation';
import {
  CENTRAL_WAREHOUSE_ID,
  createInitialSeedState,
  GOLESTAN_WAREHOUSE_ID,
  MASTER_PRODUCT_CATALOG,
  RASHT_WAREHOUSE_ID,
  SARI_WAREHOUSE_ID,
} from './seedData';

const BANNED_INVENTED_BRANDS = [
  'Dysport',
  'Juvederm',
  'Restylane',
  'Stylage',
  'Jalupro',
  'Belotero',
  'Nucleofill',
  'Radiesse',
  'Sunekos',
  'Teosyal',
  'Sculptra',
  'Karisma',
  'Masport',
];

test('seed data v4 contains exact 4 warehouses, 5 demo users (incl. marketer_user), 37 real products, 32 Sari batches, 2 delivered invoices, and 1 pending marketer order', () => {
  const state = createInitialSeedState();
  assert.equal(state.version, 4);
  assert.deepEqual(
    state.warehouses.map((w) => w.name),
    ['انبار مرکزی', 'انبار رشت', 'انبار ساری', 'انبار گلستان'],
  );
  assert.deepEqual(
    state.users.map((u) => u.username),
    ['admin', 'sari_user', 'rasht_user', 'golestan_user', 'marketer_user'],
  );
  const marketer = state.users.find((u) => u.username === 'marketer_user')!;
  assert.equal(marketer.role, 'MARKETER');
  assert.deepEqual(marketer.assignedWarehouseIds, []);
  assert.equal(marketer.mustChangePassword, true);

  assert.equal(MASTER_PRODUCT_CATALOG.length, 37);
  assert.equal(MASTER_PRODUCT_CATALOG[0], 'Profhilo');
  assert.equal(MASTER_PRODUCT_CATALOG[36], 'Densift');

  const catalogSet = new Set(MASTER_PRODUCT_CATALOG);
  for (const banned of BANNED_INVENTED_BRANDS) {
    assert.equal(
      MASTER_PRODUCT_CATALOG.some((p) => p.toLowerCase().includes(banned.toLowerCase())),
      false,
      `Invented brand ${banned} must not exist in catalog`,
    );
  }
  for (const batch of state.batches) {
    assert.ok(
      catalogSet.has(batch.productName),
      `Batch product ${batch.productName} must be in the 37-item catalog`,
    );
  }

  const sariBatches = state.batches.filter((b) => b.warehouseId === SARI_WAREHOUSE_ID);
  assert.equal(sariBatches.length, 32);
  const sariProfhilo = sariBatches.find((b) => b.productName === 'Profhilo');
  assert.equal(sariProfhilo?.quantity, 73);
  assert.equal(sariProfhilo?.expiryDate, '2028-02-01');
  assert.equal(sariProfhilo?.unit, 'عدد');

  const sariDensift = sariBatches.find((b) => b.productName === 'Densift');
  assert.equal(sariDensift?.quantity, 31);
  assert.equal(sariDensift?.expiryDate, '2029-02-01');

  const centralBatches = state.batches.filter((b) => b.warehouseId === CENTRAL_WAREHOUSE_ID);
  assert.equal(centralBatches.length, 10);
  const rashtBatches = state.batches.filter((b) => b.warehouseId === RASHT_WAREHOUSE_ID);
  assert.ok(rashtBatches.length >= 3);
  const golestanBatches = state.batches.filter((b) => b.warehouseId === GOLESTAN_WAREHOUSE_ID);
  assert.ok(golestanBatches.length >= 3);

  const nearExpiryCentral = centralBatches.filter(
    (b) => evaluateExpiryStatus(b.expiryDate, '2026-12-08').isAlert,
  );
  assert.ok(nearExpiryCentral.length >= 2);

  // At least 2 delivered sales invoices seeded for immediate return testing
  assert.ok(state.salesInvoices.length >= 2);
  assert.ok(state.salesInvoices.some((i) => i.documentNumber === 'FA-1405-2001'));
  assert.ok(state.salesInvoices.some((i) => i.documentNumber === 'FA-1405-2002'));

  // Pending transfer voucher to Sari gives badge count 1
  assert.equal(getCartableBadgeCount(state, SARI_WAREHOUSE_ID), 1);

  // Seeded pending marketer order ORD-1405-1001 gives Central Cartable badge count 1
  assert.equal(state.customerOrders.length, 1);
  assert.equal(state.customerOrders[0].orderNumber, 'ORD-1405-1001');
  assert.equal(state.customerOrders[0].status, 'PENDING_REVIEW');
  assert.equal(getCartableBadgeCount(state, CENTRAL_WAREHOUSE_ID), 1);
});

test('Navigation history stack supports push, back, home, and deduplication', () => {
  let stack = createInitialNavStack();
  assert.equal(getCurrentRoute(stack).view, 'HOME');
  assert.equal(canGoBack(stack), false);

  stack = pushRoute(stack, { view: 'BRANCH_LIST' });
  assert.equal(canGoBack(stack), true);
  assert.equal(getCurrentRoute(stack).view, 'BRANCH_LIST');

  stack = pushRoute(stack, { view: 'BRANCH_LIST' });
  assert.equal(stack.length, 2);

  stack = pushRoute(stack, { view: 'WAREHOUSE_HUB', warehouseId: SARI_WAREHOUSE_ID });
  stack = pushRoute(stack, {
    view: 'MODULE',
    warehouseId: SARI_WAREHOUSE_ID,
    pluginId: 'inventory-out',
  });
  assert.equal(stack.length, 4);

  stack = goBackRoute(stack);
  assert.deepEqual(getCurrentRoute(stack), {
    view: 'WAREHOUSE_HUB',
    warehouseId: SARI_WAREHOUSE_ID,
  });

  stack = goHomeRoute();
  assert.equal(getCurrentRoute(stack).view, 'HOME');
  assert.equal(canGoBack(stack), false);
});

test('Source Warehouse Guard restricts BRANCH_USER strictly to assigned warehouse on Stock-Out', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const rashtUser = state.users.find((u) => u.username === 'rasht_user')!;

  assert.equal(getAllowedSourceWarehouses(admin, state.warehouses).length, 4);
  assert.deepEqual(
    getAllowedSourceWarehouses(rashtUser, state.warehouses).map((w) => w.id),
    [RASHT_WAREHOUSE_ID],
  );

  assert.throws(() => {
    createTransferVoucher(state, {
      sourceWarehouseId: CENTRAL_WAREHOUSE_ID,
      destinationWarehouseId: GOLESTAN_WAREHOUSE_ID,
      date: '2026-12-08',
      items: [{ sourceBatchId: 'b-cen-01', quantity: 1 }],
      user: rashtUser,
    });
  }, /مجاز به ثبت خروج/);

  assert.throws(() => {
    createSalesInvoice(state, {
      sourceWarehouseId: SARI_WAREHOUSE_ID,
      customerName: 'مشتری تست',
      date: '2026-12-08',
      items: [{ sourceBatchId: 'b-sari-01', quantity: 1, salePrice: null }],
      user: rashtUser,
    });
  }, /مجاز به ثبت فروش/);
});

test('Stock-In Case A: adds new supplier, persists it, merges existing batch and creates new batch', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const prevBatch = state.batches.find((b) => b.id === 'b-cen-01')!;

  const { nextState: withSupplier, supplier } = addSupplierToState(
    state,
    'تامین‌کننده جدید آزمایشی',
  );
  assert.equal(supplier, 'تامین‌کننده جدید آزمایشی');
  assert.ok(withSupplier.suppliers.includes('تامین‌کننده جدید آزمایشی'));

  const { nextState: s1, batch: merged, record } = applyStockIn(withSupplier, {
    warehouseId: CENTRAL_WAREHOUSE_ID,
    entryDate: '2026-12-08',
    source: 'OTHER_SELLERS',
    supplierName: supplier,
    productName: 'Profhilo',
    quantity: 8,
    unit: 'عدد',
    expiryDate: prevBatch.expiryDate,
    purchasePrice: 9900000,
    user: admin,
  });

  assert.equal(merged.quantity, prevBatch.quantity + 8);
  assert.equal(merged.purchasePrice, 9900000);
  assert.equal(record.supplierName, 'تامین‌کننده جدید آزمایشی');

  const { nextState: s2, batch: created } = applyStockIn(s1, {
    warehouseId: CENTRAL_WAREHOUSE_ID,
    entryDate: '2026-12-08',
    source: 'OTHER_SELLERS',
    supplierName: 'فروشنده دوم خودکار',
    productName: 'Algeness DF',
    quantity: 10,
    unit: 'عدد',
    expiryDate: '2028-09-01',
    purchasePrice: 8900000,
    user: admin,
  });

  assert.equal(created.quantity, 10);
  assert.ok(s2.suppliers.includes('فروشنده دوم خودکار'));
  assert.ok(s2.productCatalog.includes('Algeness DF'));
});

test('Stock-In Case B: branch user requests incoming transfer from another warehouse into Cartable without moving stock until confirmed', () => {
  const state = createInitialSeedState();
  const rashtUser = state.users.find((u) => u.username === 'rasht_user')!;
  const srcBatch = state.batches.find((b) => b.id === 'b-cen-03')!; // P.Volume in Central, qty 40, cost 7,900,000
  const destBefore = state.batches.find(
    (b) =>
      b.warehouseId === RASHT_WAREHOUSE_ID &&
      b.productName === 'P.Volume' &&
      b.expiryDate === '2028-02-01',
  )!;

  assert.equal(getCartableBadgeCount(state, RASHT_WAREHOUSE_ID), 0);

  const { nextState: afterReq, voucher } = createTransferVoucher(state, {
    sourceWarehouseId: CENTRAL_WAREHOUSE_ID,
    destinationWarehouseId: RASHT_WAREHOUSE_ID,
    date: '2026-12-08',
    items: [{ sourceBatchId: srcBatch.id, quantity: 5 }],
    user: rashtUser,
    initiatedFromStockIn: true,
  });

  // Physical stock untouched until Cartable confirmation
  assert.equal(afterReq.batches.find((b) => b.id === srcBatch.id)!.quantity, 40);
  assert.equal(afterReq.batches.find((b) => b.id === destBefore.id)!.quantity, destBefore.quantity);
  assert.equal(
    getAvailableQty(
      afterReq.batches.find((b) => b.id === srcBatch.id)!,
      afterReq.transferVouchers,
      afterReq.salesInvoices,
    ),
    35,
  );
  assert.equal(voucher.items[0].unitPurchasePrice, srcBatch.purchasePrice);
  assert.equal(getCartableBadgeCount(afterReq, RASHT_WAREHOUSE_ID), 1);

  const { nextState: afterConfirm, voucher: doneVoucher } = confirmTransferItem(afterReq, {
    voucherId: voucher.id,
    itemId: voucher.items[0].id,
    user: rashtUser,
    confirmedDate: '2026-12-08',
  });

  assert.equal(doneVoucher.status, 'COMPLETED');
  assert.equal(afterConfirm.batches.find((b) => b.id === srcBatch.id)!.quantity, 35);
  assert.equal(
    afterConfirm.batches.find((b) => b.id === destBefore.id)!.quantity,
    destBefore.quantity + 5,
  );
  assert.equal(getCartableBadgeCount(afterConfirm, RASHT_WAREHOUSE_ID), 0);
});

test('Stock-In Case C + Cartable + Batch Notes + P&L automatic return reversal for priced & unpriced invoices', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const sariUser = state.users.find((u) => u.username === 'sari_user')!;

  // --- Part 1: Priced Invoice FA-1405-2001 (6 Profhilo @ 12.1M, cost 9.8M; 8 P.Volume @ 9.65M, cost 7.9M) ---
  const inv1 = state.salesInvoices.find((i) => i.documentNumber === 'FA-1405-2001')!;
  const profhiloInvItem = inv1.items.find((it) => it.productName === 'Profhilo')!;
  const centralProfhiloBefore = state.batches.find((b) => b.id === 'b-cen-01')!.quantity;

  const pnlBefore = calculateProfitLoss(state, '2026-12-01', '2026-12-31');
  assert.equal(pnlBefore.totalRevenue, 6 * 12100000 + 8 * 9650000);
  assert.equal(pnlBefore.totalCost, 6 * 9800000 + 8 * 7900000);
  assert.equal(pnlBefore.netProfit, pnlBefore.totalRevenue - pnlBefore.totalCost);

  // Add custom reason and create pending Customer Return for 2 Profhilo
  const { nextState: withReason } = addReturnReasonToState(state, 'آسیب بسته‌بندی در حمل');
  assert.ok(withReason.returnReasons.includes('آسیب بسته‌بندی در حمل'));

  const { nextState: afterReturnCreate, returnDoc } = createCustomerReturn(withReason, {
    receivingWarehouseId: CENTRAL_WAREHOUSE_ID,
    originalInvoiceId: inv1.id,
    date: '2026-12-08',
    reason: 'آسیب بسته‌بندی در حمل',
    items: [{ originalInvoiceItemId: profhiloInvItem.id, quantity: 2 }],
    user: admin,
  });

  // Pending return increments Cartable badge (1 seeded marketer order + 1 pending return = 2), does NOT alter stock or P&L yet
  assert.equal(getCartableBadgeCount(afterReturnCreate, CENTRAL_WAREHOUSE_ID), 2);
  assert.equal(
    afterReturnCreate.batches.find((b) => b.id === 'b-cen-01')!.quantity,
    centralProfhiloBefore,
  );
  assert.equal(
    calculateProfitLoss(afterReturnCreate, '2026-12-01', '2026-12-31').netProfit,
    pnlBefore.netProfit,
  );

  // Cannot create another return exceeding remaining returnable (6 - 2 pending = 4 max)
  assert.throws(() => {
    createCustomerReturn(afterReturnCreate, {
      receivingWarehouseId: CENTRAL_WAREHOUSE_ID,
      originalInvoiceId: inv1.id,
      date: '2026-12-08',
      reason: 'انصراف از خرید',
      items: [{ originalInvoiceItemId: profhiloInvItem.id, quantity: 5 }],
      user: admin,
    });
  }, /حداکثر تعداد قابل عودت/);

  // Confirm return item in Cartable
  const { nextState: afterReturnConfirm, returnDoc: doneReturn } = confirmReturnItem(
    afterReturnCreate,
    {
      returnDocId: returnDoc.id,
      itemId: returnDoc.items[0].id,
      user: admin,
      confirmedDate: '2026-12-08',
    },
  );

  assert.equal(doneReturn.status, 'COMPLETED');
  // 1 seeded pending marketer order remains in Central Cartable
  assert.equal(getCartableBadgeCount(afterReturnConfirm, CENTRAL_WAREHOUSE_ID), 1);

  // Stock restored into exact batch + structured returnHistory recorded
  const restoredBatch = afterReturnConfirm.batches.find((b) => b.id === 'b-cen-01')!;
  assert.equal(restoredBatch.quantity, centralProfhiloBefore + 2);
  assert.equal(restoredBatch.purchasePrice, 9800000);
  assert.equal(restoredBatch.returnHistory?.length, 1);
  assert.equal(restoredBatch.returnHistory?.[0].reason, 'آسیب بسته‌بندی در حمل');
  assert.equal(restoredBatch.returnHistory?.[0].invoiceNumber, 'FA-1405-2001');

  // Inventory matrix row surfaces the batch return note
  const matrixRows = buildInventoryMatrixRows(afterReturnConfirm, CENTRAL_WAREHOUSE_ID);
  const profhiloRow = matrixRows.find(
    (r) => r.productName === 'Profhilo' && r.expiryDate === '2028-02-01',
  )!;
  assert.equal(profhiloRow.returnNotes.length, 1);
  assert.equal(profhiloRow.returnNotes[0].reason, 'آسیب بسته‌بندی در حمل');

  // Original invoice item tracks returnedQty = 2 (remaining returnable = 4)
  const updatedInv1 = afterReturnConfirm.salesInvoices.find((i) => i.id === inv1.id)!;
  const updatedItem1 = updatedInv1.items.find((it) => it.id === profhiloInvItem.id)!;
  assert.equal(updatedItem1.returnedQty, 2);
  assert.equal(
    getRemainingReturnableQty(updatedInv1.id, updatedItem1, afterReturnConfirm.customerReturns),
    4,
  );

  // P&L deducts the 2 returned Profhilo cleanly
  const pnlAfterReturn = calculateProfitLoss(afterReturnConfirm, '2026-12-01', '2026-12-31');
  assert.equal(pnlAfterReturn.confirmedReturnCount, 1);
  assert.equal(pnlAfterReturn.totalRevenue, pnlBefore.totalRevenue - 2 * 12100000);
  assert.equal(pnlAfterReturn.totalCost, pnlBefore.totalCost - 2 * 9800000);
  assert.equal(
    pnlAfterReturn.netProfit,
    pnlBefore.netProfit - 2 * (12100000 - 9800000),
  );
  const returnRow = pnlAfterReturn.rows.find((r) => r.rowType === 'RETURN')!;
  assert.equal(returnRow.returnDocumentNumber, returnDoc.documentNumber);
  assert.equal(returnRow.quantity, -2);
  assert.equal(returnRow.netProfit, -2 * (12100000 - 9800000));

  // --- Part 2: Edge Case — Return against null-priced branch sale FA-1405-2002 does NOT create fake loss ---
  const inv2 = afterReturnConfirm.salesInvoices.find((i) => i.documentNumber === 'FA-1405-2002')!;
  const stracturaItem = inv2.items[0]; // qty 3, salePrice: null
  assert.equal(stracturaItem.salePrice, null);

  const { nextState: ret2Pending, returnDoc: ret2Doc } = createCustomerReturn(afterReturnConfirm, {
    receivingWarehouseId: SARI_WAREHOUSE_ID,
    originalInvoiceId: inv2.id,
    date: '2026-12-08',
    reason: 'انصراف از خرید',
    items: [{ originalInvoiceItemId: stracturaItem.id, quantity: 1 }],
    user: sariUser,
  });

  const { nextState: ret2Done } = confirmReturnItem(ret2Pending, {
    returnDocId: ret2Doc.id,
    itemId: ret2Doc.items[0].id,
    user: sariUser,
    confirmedDate: '2026-12-08',
  });

  const pnlWithNullReturn = calculateProfitLoss(ret2Done, '2026-12-01', '2026-12-31');
  // Totals unchanged (no fake negative loss subtracted for null-priced return)
  assert.equal(pnlWithNullReturn.totalRevenue, pnlAfterReturn.totalRevenue);
  assert.equal(pnlWithNullReturn.totalCost, pnlAfterReturn.totalCost);
  assert.equal(pnlWithNullReturn.netProfit, pnlAfterReturn.netProfit);
  const sale2Row = pnlWithNullReturn.rows.find(
    (r) => r.rowType === 'SALE' && r.documentNumber === 'FA-1405-2002',
  )!;
  assert.equal(sale2Row.netUnpricedQty, 2); // 3 delivered - 1 returned

  // Once Admin enters inline sale price on FA-1405-2002 (e.g., 15,000,000 vs 12,400,000 cost), net profit adds only 2 net units!
  const afterPricingInv2 = updateSaleItemPrice(ret2Done, {
    invoiceId: inv2.id,
    itemId: stracturaItem.id,
    salePrice: 15000000,
    user: admin,
  });
  const pnlFinal = calculateProfitLoss(afterPricingInv2, '2026-12-01', '2026-12-31');
  assert.equal(
    pnlFinal.netProfit,
    pnlAfterReturn.netProfit + 2 * (15000000 - 12400000),
  );
});

test('Branch-initiated sales save salePrice as null, excluded from losses in P&L until Admin prices inline', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const sariUser = state.users.find((u) => u.username === 'sari_user')!;
  const sariBatch = state.batches.find((b) => b.id === 'b-sari-01')!;

  const { nextState: s1, invoice } = createSalesInvoice(state, {
    sourceWarehouseId: SARI_WAREHOUSE_ID,
    customerName: 'کلینیک زیبایی شمال',
    date: '2026-12-08',
    items: [{ sourceBatchId: sariBatch.id, quantity: 2, salePrice: 0 }],
    user: sariUser,
  });
  assert.equal(invoice.items[0].salePrice, null);

  const { nextState: s2 } = confirmSaleItemDelivery(s1, {
    invoiceId: invoice.id,
    itemId: invoice.items[0].id,
    user: sariUser,
    deliveredDate: '2026-12-08',
  });

  const pnlBefore = calculateProfitLoss(s2, '2026-12-08', '2026-12-08');
  assert.equal(pnlBefore.pricedCount, 0);
  assert.equal(pnlBefore.pendingPriceCount, 1);
  assert.equal(pnlBefore.netProfit, 0);

  const s3 = updateSaleItemPrice(s2, {
    invoiceId: invoice.id,
    itemId: invoice.items[0].id,
    salePrice: 12000000,
    user: admin,
  });

  const pnlAfter = calculateProfitLoss(s3, '2026-12-08', '2026-12-08');
  assert.equal(pnlAfter.pricedCount, 1);
  assert.equal(pnlAfter.pendingPriceCount, 0);
  assert.equal(pnlAfter.netProfit, 4400000);
});

test('Matrix cell display rules (1-4 red, 0 red only active or total < 5, unheld branch shows muted dash)', () => {
  const sampleBatch = (qty: number) => ({
    id: 'b1',
    warehouseId: CENTRAL_WAREHOUSE_ID,
    productName: 'GP',
    quantity: qty,
    unit: 'عدد',
    expiryDate: '2028-01-15',
    purchasePrice: 6800000,
    updatedAt: '2026-12-08',
  });

  assert.equal(
    getMatrixCellDisplay({
      batch: sampleBatch(3),
      isActiveWarehouse: false,
      rowTotalStock: 20,
    }).isRed,
    true,
  );

  const unheld = getMatrixCellDisplay({
    batch: undefined,
    isActiveWarehouse: false,
    rowTotalStock: 3,
  });
  assert.equal(unheld.tone, 'NEVER_HELD');
  assert.equal(unheld.text, '—');

  assert.equal(
    getMatrixCellDisplay({
      batch: undefined,
      isActiveWarehouse: true,
      rowTotalStock: 10,
    }).isRed,
    true,
  );
});

test('MARKETER strict blind-inventory RBAC guards and Order-Entry permissions', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const sariUser = state.users.find((u) => u.username === 'sari_user')!;
  const marketer = state.users.find((u) => u.username === 'marketer_user')!;

  // Marketer has zero warehouse access and cannot access Branches Hub
  for (const wh of state.warehouses) {
    assert.equal(canUserAccessWarehouse(marketer, wh), false);
  }
  assert.deepEqual(getAllowedSourceWarehouses(marketer, state.warehouses), []);
  assert.equal(canUserAccessBranchesHub(marketer), false);
  assert.equal(canUserAccessOrderEntry(marketer), true);

  // Branch user can access Branches Hub but NOT Order Entry
  assert.equal(canUserAccessBranchesHub(sariUser), true);
  assert.equal(canUserAccessOrderEntry(sariUser), false);

  // Admin can access all hubs
  assert.equal(canUserAccessBranchesHub(admin), true);
  assert.equal(canUserAccessOrderEntry(admin), true);

  // Branch user blocked from creating customer order
  assert.throws(() => {
    createCustomerOrder(state, {
      customerName: 'کلینیک غیرمجاز',
      items: [{ productName: 'Profhilo', requestedQty: 2 }],
      user: sariUser,
    });
  }, /مجاز به ثبت سفارش نیستید/);
});

test('Marketer creates blind order and Admin approves across split warehouses -> 2 separate PENDING_DELIVERY invoices, stock deducted only on delivery', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const marketer = state.users.find((u) => u.username === 'marketer_user')!;
  const sariUser = state.users.find((u) => u.username === 'sari_user')!;

  const centralBadgeBefore = getCartableBadgeCount(state, CENTRAL_WAREHOUSE_ID); // 1 (seeded order)
  const sariBadgeBefore = getCartableBadgeCount(state, SARI_WAREHOUSE_ID); // 1 (seeded transfer)

  // 1. Marketer submits a new blind order (ORD-1405-1002)
  const { nextState: afterSubmit, order } = createCustomerOrder(state, {
    customerName: 'مطب دکتر رادمان',
    date: '2026-12-09',
    items: [
      { productName: 'Profhilo', requestedQty: 4 },
      { productName: 'Stractura', requestedQty: 3 },
    ],
    user: marketer,
  });

  assert.equal(order.orderNumber, 'ORD-1405-1002');
  assert.equal(order.status, 'PENDING_REVIEW');
  assert.equal(getCartableBadgeCount(afterSubmit, CENTRAL_WAREHOUSE_ID), centralBadgeBefore + 1);

  const centralProfhilo = afterSubmit.batches.find(
    (b) => b.warehouseId === CENTRAL_WAREHOUSE_ID && b.productName === 'Profhilo',
  )!;
  const sariStractura = afterSubmit.batches.find(
    (b) => b.warehouseId === SARI_WAREHOUSE_ID && b.productName === 'Stractura',
  )!;
  const centralQtyBefore = centralProfhilo.quantity;
  const sariQtyBefore = sariStractura.quantity;
  const centralAvailableBefore = getAvailableQty(
    centralProfhilo,
    afterSubmit.transferVouchers,
    afterSubmit.salesInvoices,
  );
  const sariAvailableBefore = getAvailableQty(
    sariStractura,
    afterSubmit.transferVouchers,
    afterSubmit.salesInvoices,
  );

  // Non-Admin cannot review order
  assert.throws(() => {
    reviewCustomerOrder(afterSubmit, {
      orderId: order.id,
      decisions: order.items.map((it) => ({ orderItemId: it.id, decision: 'REJECT' })),
      user: marketer,
    });
  }, /فقط مدیر کل/);

  // 2. Admin approves Profhilo from Central and Stractura from Sari
  const { nextState: afterReview, order: processedOrder, generatedInvoices } = reviewCustomerOrder(
    afterSubmit,
    {
      orderId: order.id,
      reviewDate: '2026-12-09',
      decisions: [
        {
          orderItemId: order.items[0].id,
          decision: 'APPROVE',
          warehouseId: CENTRAL_WAREHOUSE_ID,
          batchId: centralProfhilo.id,
          approvedQty: 4,
          unitSalePrice: 12500000,
        },
        {
          orderItemId: order.items[1].id,
          decision: 'APPROVE',
          warehouseId: SARI_WAREHOUSE_ID,
          batchId: sariStractura.id,
          approvedQty: 3,
          unitSalePrice: 15200000,
        },
      ],
      user: admin,
    },
  );

  assert.equal(processedOrder.status, 'PROCESSED');
  assert.equal(generatedInvoices.length, 2);

  const centralInv = generatedInvoices.find((i) => i.sourceWarehouseId === CENTRAL_WAREHOUSE_ID)!;
  const sariInv = generatedInvoices.find((i) => i.sourceWarehouseId === SARI_WAREHOUSE_ID)!;
  assert.ok(centralInv && sariInv);
  assert.equal(centralInv.status, 'PENDING_DELIVERY');
  assert.equal(sariInv.status, 'PENDING_DELIVERY');
  assert.equal(centralInv.items[0].salePrice, 12500000);
  assert.equal(sariInv.items[0].salePrice, 15200000);

  // Physical stock NOT deducted yet, only reserved!
  const centralAfterReview = afterReview.batches.find((b) => b.id === centralProfhilo.id)!;
  const sariAfterReview = afterReview.batches.find((b) => b.id === sariStractura.id)!;
  assert.equal(centralAfterReview.quantity, centralQtyBefore);
  assert.equal(sariAfterReview.quantity, sariQtyBefore);
  assert.equal(
    getAvailableQty(centralAfterReview, afterReview.transferVouchers, afterReview.salesInvoices),
    centralAvailableBefore - 4,
  );
  assert.equal(
    getAvailableQty(sariAfterReview, afterReview.transferVouchers, afterReview.salesInvoices),
    sariAvailableBefore - 3,
  );

  // Central badge: -1 pending order +1 pending delivery invoice = centralBadgeBefore + 1
  assert.equal(getCartableBadgeCount(afterReview, CENTRAL_WAREHOUSE_ID), centralBadgeBefore + 1);
  // Sari badge: +1 pending delivery invoice
  assert.equal(getCartableBadgeCount(afterReview, SARI_WAREHOUSE_ID), sariBadgeBefore + 1);

  // Not yet in P&L for 2026-12-09 until delivered
  const pnlBeforeDelivery = calculateProfitLoss(afterReview, '2026-12-09', '2026-12-09');
  assert.equal(pnlBeforeDelivery.pricedCount, 0);

  // 3. Sari branch user confirms delivery -> deducts physical stock & enters P&L
  const { nextState: afterSariDelivery } = confirmSaleItemDelivery(afterReview, {
    invoiceId: sariInv.id,
    itemId: sariInv.items[0].id,
    user: sariUser,
    deliveredDate: '2026-12-09',
  });
  assert.equal(
    afterSariDelivery.batches.find((b) => b.id === sariStractura.id)!.quantity,
    sariQtyBefore - 3,
  );
  assert.equal(getCartableBadgeCount(afterSariDelivery, SARI_WAREHOUSE_ID), sariBadgeBefore);

  const pnlAfterDelivery = calculateProfitLoss(afterSariDelivery, '2026-12-09', '2026-12-09');
  assert.equal(pnlAfterDelivery.pricedCount, 1);
  assert.equal(pnlAfterDelivery.totalRevenue, 3 * 15200000);
  assert.equal(pnlAfterDelivery.totalCost, 3 * sariStractura.purchasePrice);
});

test('reviewCustomerOrder handles partial approval, full rejection, and over-allocation guard', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const seededOrder = state.customerOrders.find((o) => o.orderNumber === 'ORD-1405-1001')!;
  const centralProfhilo = state.batches.find(
    (b) => b.warehouseId === CENTRAL_WAREHOUSE_ID && b.productName === 'Profhilo',
  )!;

  // Over-allocation guard rejects qty > available
  assert.throws(() => {
    reviewCustomerOrder(state, {
      orderId: seededOrder.id,
      decisions: [
        {
          orderItemId: seededOrder.items[0].id,
          decision: 'APPROVE',
          warehouseId: CENTRAL_WAREHOUSE_ID,
          batchId: centralProfhilo.id,
          approvedQty: centralProfhilo.quantity + 5,
          unitSalePrice: 12000000,
        },
        {
          orderItemId: seededOrder.items[1].id,
          decision: 'REJECT',
        },
      ],
      user: admin,
    });
  }, /موجودی قابل خروج/);

  // Partial approval: approve item 0, reject item 1 -> 1 invoice with 1 item
  const { nextState: partialState, order: partialOrder, generatedInvoices: partialInvs } =
    reviewCustomerOrder(state, {
      orderId: seededOrder.id,
      reviewDate: '2026-12-09',
      decisions: [
        {
          orderItemId: seededOrder.items[0].id,
          decision: 'APPROVE',
          warehouseId: CENTRAL_WAREHOUSE_ID,
          batchId: centralProfhilo.id,
          approvedQty: 2,
          unitSalePrice: 12300000,
        },
        {
          orderItemId: seededOrder.items[1].id,
          decision: 'REJECT',
        },
      ],
      user: admin,
    });

  assert.equal(partialOrder.status, 'PROCESSED');
  assert.equal(partialOrder.items[0].status, 'APPROVED');
  assert.equal(partialOrder.items[1].status, 'REJECTED');
  assert.equal(partialInvs.length, 1);
  assert.equal(partialInvs[0].items.length, 1);
  assert.equal(partialInvs[0].items[0].quantity, 2);

  // Full rejection on a fresh state decrements Central Cartable badge to 0 and creates 0 invoices
  const { nextState: rejectedState, order: rejectedOrder, generatedInvoices: rejectedInvs } =
    reviewCustomerOrder(state, {
      orderId: seededOrder.id,
      reviewDate: '2026-12-09',
      decisions: seededOrder.items.map((it) => ({
        orderItemId: it.id,
        decision: 'REJECT',
      })),
      user: admin,
    });

  assert.equal(rejectedOrder.status, 'REJECTED');
  assert.equal(rejectedInvs.length, 0);
  assert.equal(getCartableBadgeCount(rejectedState, CENTRAL_WAREHOUSE_ID), 0);
  assert.equal(partialState.customerOrders.find((o) => o.id === seededOrder.id)?.status, 'PROCESSED');
});

