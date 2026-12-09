import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStockIn,
  calculateProfitLoss,
  confirmSaleItemDelivery,
  confirmTransferItem,
  createSalesInvoice,
  createTransferVoucher,
  evaluateExpiryStatus,
  getAllowedSourceWarehouses,
  getAvailableQty,
  getCartableBadgeCount,
  getMatrixCellDisplay,
  updateSaleItemPrice,
} from './domainLogic';
import {
  CENTRAL_WAREHOUSE_ID,
  createInitialSeedState,
  MASTER_PRODUCT_CATALOG,
  SARI_WAREHOUSE_ID,
  TEHRAN_WAREHOUSE_ID,
} from './seedData';

test('seed data contains exact required counts', () => {
  const state = createInitialSeedState();
  assert.equal(MASTER_PRODUCT_CATALOG.length, 37);
  assert.equal(MASTER_PRODUCT_CATALOG[0], 'Profhilo');
  assert.equal(MASTER_PRODUCT_CATALOG[36], 'Densift');

  const sariBatches = state.batches.filter((b) => b.warehouseId === SARI_WAREHOUSE_ID);
  assert.equal(sariBatches.length, 32);

  const centralBatches = state.batches.filter((b) => b.warehouseId === CENTRAL_WAREHOUSE_ID);
  assert.equal(centralBatches.length, 10);

  const nearExpiryCentral = centralBatches.filter(
    (b) => evaluateExpiryStatus(b.expiryDate, '2026-12-08').isAlert,
  );
  assert.ok(nearExpiryCentral.length >= 2);

  const lowStockCentral = centralBatches.filter((b) => b.quantity < 5);
  assert.ok(lowStockCentral.length >= 2);

  // Pending transfer voucher to Sari gives badge count 1
  assert.equal(getCartableBadgeCount(state, SARI_WAREHOUSE_ID), 1);
});

test('Refinement #1: Source Warehouse Guard restricts BRANCH_USER strictly to assigned warehouse', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const sariUser = state.users.find((u) => u.username === 'sari_user')!;

  const adminSources = getAllowedSourceWarehouses(admin, state.warehouses);
  assert.equal(adminSources.length, 4);

  const sariSources = getAllowedSourceWarehouses(sariUser, state.warehouses);
  assert.deepEqual(
    sariSources.map((w) => w.id),
    [SARI_WAREHOUSE_ID],
  );

  // Attempting to create a transfer or sale from Central as sari_user must throw
  assert.throws(() => {
    createTransferVoucher(state, {
      sourceWarehouseId: CENTRAL_WAREHOUSE_ID,
      destinationWarehouseId: TEHRAN_WAREHOUSE_ID,
      date: '2026-12-08',
      items: [{ sourceBatchId: 'b-cen-01', quantity: 1 }],
      user: sariUser,
    });
  }, /مجاز به ثبت خروج/);

  assert.throws(() => {
    createSalesInvoice(state, {
      sourceWarehouseId: TEHRAN_WAREHOUSE_ID,
      customerName: 'مشتری تست',
      date: '2026-12-08',
      items: [{ sourceBatchId: 'b-teh-01', quantity: 1, salePrice: null }],
      user: sariUser,
    });
  }, /مجاز به ثبت فروش/);
});

test('Stock-In merges existing batch and creates new batch + updates catalog', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const prevBatch = state.batches.find((b) => b.id === 'b-cen-01')!;

  const { nextState: s1, batch: merged } = applyStockIn(state, {
    warehouseId: CENTRAL_WAREHOUSE_ID,
    entryDate: '2026-12-08',
    source: 'OTHER_SELLERS',
    productName: 'Profhilo',
    quantity: 8,
    unit: 'سرنگ',
    expiryDate: prevBatch.expiryDate,
    purchasePrice: 9900000,
    user: admin,
  });

  assert.equal(merged.quantity, prevBatch.quantity + 8);
  assert.equal(merged.purchasePrice, 9900000);

  const { nextState: s2, batch: created } = applyStockIn(s1, {
    warehouseId: CENTRAL_WAREHOUSE_ID,
    entryDate: '2026-12-08',
    source: 'OTHER_SELLERS',
    productName: 'Custom Filler X',
    quantity: 10,
    unit: 'بسته',
    expiryDate: '2028-09-01',
    purchasePrice: 7500000,
    user: admin,
  });

  assert.equal(created.quantity, 10);
  assert.ok(s2.productCatalog.includes('Custom Filler X'));
});

test('Two-step inter-warehouse transfer does not alter physical stock until destination Cartable confirms', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const sariUser = state.users.find((u) => u.username === 'sari_user')!;

  const srcBefore = state.batches.find((b) => b.id === 'b-cen-03')!; // Stylage M qty 50
  const destBefore = state.batches.find(
    (b) => b.warehouseId === SARI_WAREHOUSE_ID && b.productName === 'Stylage M',
  )!;

  // Create transfer of 10 units
  const { nextState: afterCreate, voucher } = createTransferVoucher(state, {
    sourceWarehouseId: CENTRAL_WAREHOUSE_ID,
    destinationWarehouseId: SARI_WAREHOUSE_ID,
    date: '2026-12-08',
    items: [{ sourceBatchId: srcBefore.id, quantity: 10 }],
    user: admin,
  });

  // Physical stock unchanged, available stock reduced by 10, Sari badge incremented to 2
  const srcAfterCreate = afterCreate.batches.find((b) => b.id === srcBefore.id)!;
  assert.equal(srcAfterCreate.quantity, 50);
  assert.equal(
    getAvailableQty(srcAfterCreate, afterCreate.transferVouchers, afterCreate.salesInvoices),
    40,
  );
  assert.equal(getCartableBadgeCount(afterCreate, SARI_WAREHOUSE_ID), 2);

  // Over-allocation must be rejected
  assert.throws(() => {
    createTransferVoucher(afterCreate, {
      sourceWarehouseId: CENTRAL_WAREHOUSE_ID,
      destinationWarehouseId: TEHRAN_WAREHOUSE_ID,
      date: '2026-12-08',
      items: [{ sourceBatchId: srcBefore.id, quantity: 41 }],
      user: admin,
    });
  }, /موجودی قابل خروج/);

  // Confirm receipt in Sari Cartable
  const { nextState: afterConfirm, voucher: confirmedVoucher } = confirmTransferItem(
    afterCreate,
    {
      voucherId: voucher.id,
      itemId: voucher.items[0].id,
      user: sariUser,
      confirmedDate: '2026-12-08',
    },
  );

  assert.equal(confirmedVoucher.status, 'COMPLETED');
  assert.equal(afterConfirm.batches.find((b) => b.id === srcBefore.id)!.quantity, 40);
  assert.equal(
    afterConfirm.batches.find((b) => b.id === destBefore.id)!.quantity,
    destBefore.quantity + 10,
  );
  // Badge decrements back to 1 (the seeded voucher)
  assert.equal(getCartableBadgeCount(afterConfirm, SARI_WAREHOUSE_ID), 1);
});

test('Refinement #2: Branch-initiated sales save salePrice as null, excluded from losses in P&L until Admin prices inline', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const sariUser = state.users.find((u) => u.username === 'sari_user')!;

  const sariBatch = state.batches.find((b) => b.id === 'b-sari-01')!; // Profhilo, cost 9,800,000

  // Branch user creates a customer sale — even if caller passed 0, domain logic forces null
  const { nextState: s1, invoice } = createSalesInvoice(state, {
    sourceWarehouseId: SARI_WAREHOUSE_ID,
    customerName: 'کلینیک زیبایی شمال',
    date: '2026-12-08',
    items: [{ sourceBatchId: sariBatch.id, quantity: 2, salePrice: 0 }],
    user: sariUser,
  });
  assert.equal(invoice.items[0].salePrice, null);

  // Deliver in Sari Cartable
  const { nextState: s2 } = confirmSaleItemDelivery(s1, {
    invoiceId: invoice.id,
    itemId: invoice.items[0].id,
    user: sariUser,
    deliveredDate: '2026-12-08',
  });
  assert.equal(
    s2.batches.find((b) => b.id === sariBatch.id)!.quantity,
    sariBatch.quantity - 2,
  );

  // P&L before Admin enters price: must NOT count null item as loss
  const pnlBefore = calculateProfitLoss(s2, '2026-12-08', '2026-12-08');
  assert.equal(pnlBefore.pricedCount, 0);
  assert.equal(pnlBefore.pendingPriceCount, 1);
  assert.equal(pnlBefore.totalRevenue, 0);
  assert.equal(pnlBefore.totalCost, 0);
  assert.equal(pnlBefore.netProfit, 0);
  assert.equal(pnlBefore.rows[0].isPendingPrice, true);

  // Admin enters inline sale price = 12,000,000 per unit
  const s3 = updateSaleItemPrice(s2, {
    invoiceId: invoice.id,
    itemId: invoice.items[0].id,
    salePrice: 12000000,
    user: admin,
  });

  const pnlAfter = calculateProfitLoss(s3, '2026-12-08', '2026-12-08');
  assert.equal(pnlAfter.pricedCount, 1);
  assert.equal(pnlAfter.pendingPriceCount, 0);
  assert.equal(pnlAfter.totalRevenue, 24000000);
  assert.equal(pnlAfter.totalCost, 19600000);
  assert.equal(pnlAfter.netProfit, 4400000);
});

test('Refinement #3: Matrix cell display rules (1-4 red, 0 red only active or total < 5, unheld branch shows muted dash)', () => {
  const sampleBatch = (qty: number) => ({
    id: 'b1',
    warehouseId: CENTRAL_WAREHOUSE_ID,
    productName: 'Sculptra',
    quantity: qty,
    unit: 'ویال',
    expiryDate: '2028-01-25',
    purchasePrice: 15000000,
    updatedAt: '2026-12-08',
  });

  // 1..4 always red
  const lowCell = getMatrixCellDisplay({
    batch: sampleBatch(3),
    isActiveWarehouse: false,
    rowTotalStock: 20,
  });
  assert.equal(lowCell.isRed, true);
  assert.equal(lowCell.text, '3');

  // Unheld branch column displays muted dash even when total < 5
  const unheldOtherLowTotal = getMatrixCellDisplay({
    batch: undefined,
    isActiveWarehouse: false,
    rowTotalStock: 3,
  });
  assert.equal(unheldOtherLowTotal.tone, 'NEVER_HELD');
  assert.equal(unheldOtherLowTotal.text, '—');
  assert.equal(unheldOtherLowTotal.isRed, false);

  // Active warehouse with 0 is highlighted red
  const activeZero = getMatrixCellDisplay({
    batch: undefined,
    isActiveWarehouse: true,
    rowTotalStock: 10,
  });
  assert.equal(activeZero.tone, 'ZERO_ALERT');
  assert.equal(activeZero.text, '0');
  assert.equal(activeZero.isRed, true);

  // Non-active warehouse that previously held batch (qty 0) with total >= 5 is NOT red
  const nonActiveZeroHealthyTotal = getMatrixCellDisplay({
    batch: sampleBatch(0),
    isActiveWarehouse: false,
    rowTotalStock: 12,
  });
  assert.equal(nonActiveZeroHealthyTotal.tone, 'MUTED_ZERO');
  assert.equal(nonActiveZeroHealthyTotal.isRed, false);

  // Non-active warehouse that previously held batch (qty 0) with total < 5 IS red
  const nonActiveZeroLowTotal = getMatrixCellDisplay({
    batch: sampleBatch(0),
    isActiveWarehouse: false,
    rowTotalStock: 2,
  });
  assert.equal(nonActiveZeroLowTotal.tone, 'ZERO_ALERT');
  assert.equal(nonActiveZeroLowTotal.isRed, true);
});
