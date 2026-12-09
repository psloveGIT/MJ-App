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
  MASTER_PRODUCT_CATALOG,
  SARI_WAREHOUSE_ID,
  TEHRAN_WAREHOUSE_ID,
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

test('seed data contains exact 37 real products, exact 32 Sari batches, and zero invented brands', () => {
  const state = createInitialSeedState();
  assert.equal(state.version, 2);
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

  const nearExpiryCentral = centralBatches.filter(
    (b) => evaluateExpiryStatus(b.expiryDate, '2026-12-08').isAlert,
  );
  assert.ok(nearExpiryCentral.length >= 2);

  const lowStockCentral = centralBatches.filter((b) => b.quantity < 5);
  assert.ok(lowStockCentral.length >= 2);

  // Pending transfer voucher to Sari gives badge count 1
  assert.equal(getCartableBadgeCount(state, SARI_WAREHOUSE_ID), 1);
});

test('Navigation history stack supports push, back, home, and deduplication', () => {
  let stack = createInitialNavStack();
  assert.equal(getCurrentRoute(stack).view, 'HOME');
  assert.equal(canGoBack(stack), false);

  stack = pushRoute(stack, { view: 'BRANCH_LIST' });
  assert.equal(canGoBack(stack), true);
  assert.equal(getCurrentRoute(stack).view, 'BRANCH_LIST');

  // Pushing duplicate route does not grow stack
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
    unit: 'عدد',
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
    productName: 'Algeness DF',
    quantity: 10,
    unit: 'عدد',
    expiryDate: '2028-09-01',
    purchasePrice: 8900000,
    user: admin,
  });

  assert.equal(created.quantity, 10);
  assert.ok(s2.productCatalog.includes('Algeness DF'));
});

test('Two-step inter-warehouse transfer does not alter physical stock until destination Cartable confirms', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const sariUser = state.users.find((u) => u.username === 'sari_user')!;

  const srcBefore = state.batches.find((b) => b.id === 'b-cen-03')!; // P.Volume qty 40
  const destBefore = state.batches.find(
    (b) =>
      b.warehouseId === SARI_WAREHOUSE_ID &&
      b.productName === 'P.Volume' &&
      b.expiryDate === '2028-02-01',
  )!;

  const { nextState: afterCreate, voucher } = createTransferVoucher(state, {
    sourceWarehouseId: CENTRAL_WAREHOUSE_ID,
    destinationWarehouseId: SARI_WAREHOUSE_ID,
    date: '2026-12-08',
    items: [{ sourceBatchId: srcBefore.id, quantity: 10 }],
    user: admin,
  });

  const srcAfterCreate = afterCreate.batches.find((b) => b.id === srcBefore.id)!;
  assert.equal(srcAfterCreate.quantity, 40);
  assert.equal(
    getAvailableQty(srcAfterCreate, afterCreate.transferVouchers, afterCreate.salesInvoices),
    30,
  );
  assert.equal(getCartableBadgeCount(afterCreate, SARI_WAREHOUSE_ID), 2);

  assert.throws(() => {
    createTransferVoucher(afterCreate, {
      sourceWarehouseId: CENTRAL_WAREHOUSE_ID,
      destinationWarehouseId: TEHRAN_WAREHOUSE_ID,
      date: '2026-12-08',
      items: [{ sourceBatchId: srcBefore.id, quantity: 31 }],
      user: admin,
    });
  }, /موجودی قابل خروج/);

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
  assert.equal(afterConfirm.batches.find((b) => b.id === srcBefore.id)!.quantity, 30);
  assert.equal(
    afterConfirm.batches.find((b) => b.id === destBefore.id)!.quantity,
    destBefore.quantity + 10,
  );
  assert.equal(getCartableBadgeCount(afterConfirm, SARI_WAREHOUSE_ID), 1);
});

test('Refinement #2: Branch-initiated sales save salePrice as null, excluded from losses in P&L until Admin prices inline', () => {
  const state = createInitialSeedState();
  const admin = state.users.find((u) => u.username === 'admin')!;
  const sariUser = state.users.find((u) => u.username === 'sari_user')!;

  const sariBatch = state.batches.find((b) => b.id === 'b-sari-01')!; // Profhilo, cost 9,800,000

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
  assert.equal(
    s2.batches.find((b) => b.id === sariBatch.id)!.quantity,
    sariBatch.quantity - 2,
  );

  const pnlBefore = calculateProfitLoss(s2, '2026-12-08', '2026-12-08');
  assert.equal(pnlBefore.pricedCount, 0);
  assert.equal(pnlBefore.pendingPriceCount, 1);
  assert.equal(pnlBefore.totalRevenue, 0);
  assert.equal(pnlBefore.totalCost, 0);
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
  assert.equal(pnlAfter.totalRevenue, 24000000);
  assert.equal(pnlAfter.totalCost, 19600000);
  assert.equal(pnlAfter.netProfit, 4400000);
});

test('Refinement #3: Matrix cell display rules (1-4 red, 0 red only active or total < 5, unheld branch shows muted dash)', () => {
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

  const lowCell = getMatrixCellDisplay({
    batch: sampleBatch(3),
    isActiveWarehouse: false,
    rowTotalStock: 20,
  });
  assert.equal(lowCell.isRed, true);
  assert.equal(lowCell.text, '3');

  const unheldOtherLowTotal = getMatrixCellDisplay({
    batch: undefined,
    isActiveWarehouse: false,
    rowTotalStock: 3,
  });
  assert.equal(unheldOtherLowTotal.tone, 'NEVER_HELD');
  assert.equal(unheldOtherLowTotal.text, '—');
  assert.equal(unheldOtherLowTotal.isRed, false);

  const activeZero = getMatrixCellDisplay({
    batch: undefined,
    isActiveWarehouse: true,
    rowTotalStock: 10,
  });
  assert.equal(activeZero.tone, 'ZERO_ALERT');
  assert.equal(activeZero.text, '0');
  assert.equal(activeZero.isRed, true);

  const nonActiveZeroHealthyTotal = getMatrixCellDisplay({
    batch: sampleBatch(0),
    isActiveWarehouse: false,
    rowTotalStock: 12,
  });
  assert.equal(nonActiveZeroHealthyTotal.tone, 'MUTED_ZERO');
  assert.equal(nonActiveZeroHealthyTotal.isRed, false);

  const nonActiveZeroLowTotal = getMatrixCellDisplay({
    batch: sampleBatch(0),
    isActiveWarehouse: false,
    rowTotalStock: 2,
  });
  assert.equal(nonActiveZeroLowTotal.tone, 'ZERO_ALERT');
  assert.equal(nonActiveZeroLowTotal.isRed, true);
});
