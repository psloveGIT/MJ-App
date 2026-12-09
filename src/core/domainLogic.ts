import type {
  AppState,
  ProductBatch,
  SalesInvoice,
  SalesInvoiceItem,
  StockInRecord,
  StockInSource,
  TransferVoucher,
  User,
  Warehouse,
} from './types';

export const LOW_STOCK_THRESHOLD = 5;
export const NEAR_EXPIRY_MONTHS = 6;

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type ExpiryStatus = 'EXPIRED' | 'NEAR_EXPIRY' | 'NORMAL';

export function evaluateExpiryStatus(
  expiryDate: string,
  referenceDate: string = getTodayIsoDate(),
): { status: ExpiryStatus; label: string | null; isAlert: boolean } {
  const exp = new Date(`${expiryDate}T00:00:00Z`);
  const ref = new Date(`${referenceDate}T00:00:00Z`);
  if (Number.isNaN(exp.getTime()) || Number.isNaN(ref.getTime())) {
    return { status: 'NORMAL', label: null, isAlert: false };
  }
  if (exp.getTime() < ref.getTime()) {
    return { status: 'EXPIRED', label: 'منقضی شده', isAlert: true };
  }
  const sixMonthsLater = new Date(ref.getTime());
  sixMonthsLater.setUTCMonth(sixMonthsLater.getUTCMonth() + NEAR_EXPIRY_MONTHS);
  if (exp.getTime() < sixMonthsLater.getTime()) {
    return { status: 'NEAR_EXPIRY', label: 'نزدیک انقضا', isAlert: true };
  }
  return { status: 'NORMAL', label: null, isAlert: false };
}

/**
 * Refinement #1: Source Warehouse Guard for Branch Users.
 * BRANCH_USER can ONLY choose from their assigned branch warehouses
 * (never Central Warehouse, never unassigned branches).
 */
export function getAllowedSourceWarehouses(
  user: User,
  warehouses: Warehouse[],
): Warehouse[] {
  if (user.role === 'ADMIN') {
    return warehouses;
  }
  return warehouses.filter(
    (wh) => !wh.isCentral && user.assignedWarehouseIds.includes(wh.id),
  );
}

export function canUserAccessWarehouse(user: User, warehouse: Warehouse): boolean {
  if (user.role === 'ADMIN') return true;
  if (warehouse.isCentral) return false;
  return user.assignedWarehouseIds.includes(warehouse.id);
}

/**
 * Total quantity committed to pending outgoing transfers + pending customer deliveries for a batch.
 */
export function getPendingOutgoingQty(
  batchId: string,
  transfers: TransferVoucher[],
  sales: SalesInvoice[],
): number {
  let pending = 0;
  for (const trf of transfers) {
    if (trf.status === 'COMPLETED') continue;
    for (const item of trf.items) {
      if (!item.confirmed && item.sourceBatchId === batchId) {
        pending += item.quantity;
      }
    }
  }
  for (const inv of sales) {
    if (inv.status === 'COMPLETED') continue;
    for (const item of inv.items) {
      if (!item.delivered && item.sourceBatchId === batchId) {
        pending += item.quantity;
      }
    }
  }
  return pending;
}

export function getAvailableQty(
  batch: ProductBatch,
  transfers: TransferVoucher[],
  sales: SalesInvoice[],
): number {
  const pending = getPendingOutgoingQty(batch.id, transfers, sales);
  return Math.max(0, batch.quantity - pending);
}

/**
 * Pending in-transit transfer quantities for a (productName, expiryDate) row.
 * Optionally scoped to incoming for a warehouse or total across system.
 */
export function getRowPendingInTransitQty(
  productName: string,
  expiryDate: string,
  transfers: TransferVoucher[],
  destinationWarehouseId?: string,
): number {
  let qty = 0;
  for (const trf of transfers) {
    if (trf.status === 'COMPLETED') continue;
    if (destinationWarehouseId && trf.destinationWarehouseId !== destinationWarehouseId) {
      continue;
    }
    for (const item of trf.items) {
      if (
        !item.confirmed &&
        item.productName === productName &&
        item.expiryDate === expiryDate
      ) {
        qty += item.quantity;
      }
    }
  }
  return qty;
}

/**
 * Refinement #3: Clean Matrix Highlighting for Empty Columns.
 * - Qty 1..4 => red highlight ('LOW_STOCK')
 * - Qty 0 => red highlight ('ZERO_ALERT') ONLY if this column is the currently active warehouse
 *   OR total stock across all warehouses for that row is < 5.
 * - If a non-active warehouse has NEVER held that specific batch (batch === undefined)
 *   and total >= 5 => subtle muted dash ('NEVER_HELD') instead of a red 0.
 * - If a non-active warehouse previously held it (qty === 0) and total >= 5 => muted '0' ('MUTED_ZERO').
 * - Qty >= 5 => normal ('NORMAL').
 */
export type MatrixCellTone =
  | 'LOW_STOCK'
  | 'ZERO_ALERT'
  | 'NEVER_HELD'
  | 'MUTED_ZERO'
  | 'NORMAL';

export interface MatrixCellDisplay {
  tone: MatrixCellTone;
  text: string;
  isRed: boolean;
  quantity: number | null;
}

export function getMatrixCellDisplay(params: {
  batch: ProductBatch | undefined;
  isActiveWarehouse: boolean;
  rowTotalStock: number;
}): MatrixCellDisplay {
  const { batch, isActiveWarehouse, rowTotalStock } = params;

  if (!batch) {
    if (isActiveWarehouse || rowTotalStock < LOW_STOCK_THRESHOLD) {
      // Wait: if non-active warehouse never held it, Refinement #3 specifically says:
      // "highlight quantities 1–4 in red (and highlight 0 in red ONLY for the currently active warehouse
      // or if total stock across all warehouses is < 5). For other branch columns that have never held
      // that specific batch, display a subtle muted — instead of a red 0 to keep the table clean and readable."
      if (!isActiveWarehouse) {
        return {
          tone: 'NEVER_HELD',
          text: '—',
          isRed: false,
          quantity: null,
        };
      }
      return {
        tone: 'ZERO_ALERT',
        text: '0',
        isRed: true,
        quantity: 0,
      };
    }
    return {
      tone: 'NEVER_HELD',
      text: '—',
      isRed: false,
      quantity: null,
    };
  }

  const qty = batch.quantity;
  if (qty >= 1 && qty < LOW_STOCK_THRESHOLD) {
    return {
      tone: 'LOW_STOCK',
      text: String(qty),
      isRed: true,
      quantity: qty,
    };
  }
  if (qty === 0) {
    if (isActiveWarehouse || rowTotalStock < LOW_STOCK_THRESHOLD) {
      return {
        tone: 'ZERO_ALERT',
        text: '0',
        isRed: true,
        quantity: 0,
      };
    }
    return {
      tone: 'MUTED_ZERO',
      text: '0',
      isRed: false,
      quantity: 0,
    };
  }
  return {
    tone: 'NORMAL',
    text: String(qty),
    isRed: false,
    quantity: qty,
  };
}

export interface InventoryMatrixRow {
  key: string;
  productName: string;
  expiryDate: string;
  unit: string;
  purchasePrice: number; // latest known cost (Admin only in UI)
  batchesByWarehouse: Record<string, ProductBatch | undefined>;
  totalStock: number;
  pendingInTransitAll: number;
  pendingIncomingForActive: number;
  pendingOutgoingFromActive: number;
}

export function buildInventoryMatrixRows(
  state: AppState,
  activeWarehouseId: string,
): InventoryMatrixRow[] {
  const map = new Map<string, InventoryMatrixRow>();

  for (const batch of state.batches) {
    const key = `${batch.productName}__${batch.expiryDate}`;
    let row = map.get(key);
    if (!row) {
      row = {
        key,
        productName: batch.productName,
        expiryDate: batch.expiryDate,
        unit: batch.unit,
        purchasePrice: batch.purchasePrice,
        batchesByWarehouse: {},
        totalStock: 0,
        pendingInTransitAll: 0,
        pendingIncomingForActive: 0,
        pendingOutgoingFromActive: 0,
      };
      map.set(key, row);
    }
    row.batchesByWarehouse[batch.warehouseId] = batch;
    row.totalStock += batch.quantity;
    if (batch.purchasePrice > 0) {
      row.purchasePrice = batch.purchasePrice;
    }
  }

  const rows = Array.from(map.values());
  for (const row of rows) {
    row.pendingInTransitAll = getRowPendingInTransitQty(
      row.productName,
      row.expiryDate,
      state.transferVouchers,
    );
    row.pendingIncomingForActive = getRowPendingInTransitQty(
      row.productName,
      row.expiryDate,
      state.transferVouchers,
      activeWarehouseId,
    );
    const activeBatch = row.batchesByWarehouse[activeWarehouseId];
    row.pendingOutgoingFromActive = activeBatch
      ? getPendingOutgoingQty(activeBatch.id, state.transferVouchers, state.salesInvoices)
      : 0;
  }

  // Sort: active warehouse items first, then alphabetically by product name and expiry date
  rows.sort((a, b) => {
    const aHas = a.batchesByWarehouse[activeWarehouseId] ? 0 : 1;
    const bHas = b.batchesByWarehouse[activeWarehouseId] ? 0 : 1;
    if (aHas !== bHas) return aHas - bHas;
    const nameCmp = a.productName.localeCompare(b.productName, 'en');
    if (nameCmp !== 0) return nameCmp;
    return a.expiryDate.localeCompare(b.expiryDate);
  });

  return rows;
}

export interface StockInInput {
  warehouseId: string;
  entryDate: string;
  source: StockInSource;
  sourceNote?: string;
  productName: string;
  quantity: number;
  unit: string;
  expiryDate: string;
  purchasePrice: number | null;
  user: User;
}

export function applyStockIn(
  state: AppState,
  input: StockInInput,
): { nextState: AppState; record: StockInRecord; batch: ProductBatch } {
  const trimmedName = input.productName.trim();
  if (!trimmedName) {
    throw new Error('نام کالا الزامی است.');
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error('تعداد ورود باید بزرگ‌تر از صفر باشد.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expiryDate)) {
    throw new Error('فرمت تاریخ انقضا باید YYYY-MM-DD باشد.');
  }

  const normalizedPrice =
    input.user.role === 'ADMIN' && input.purchasePrice !== null && input.purchasePrice >= 0
      ? input.purchasePrice
      : null;

  const existingIndex = state.batches.findIndex(
    (b) =>
      b.warehouseId === input.warehouseId &&
      b.productName.toLowerCase() === trimmedName.toLowerCase() &&
      b.expiryDate === input.expiryDate,
  );

  // If branch user adds stock to a batch, look up known price from any warehouse batch for same product to preserve Admin cost visibility
  const fallbackCost =
    state.batches.find(
      (b) => b.productName.toLowerCase() === trimmedName.toLowerCase() && b.purchasePrice > 0,
    )?.purchasePrice ?? 0;

  let nextBatches: ProductBatch[];
  let resultingBatch: ProductBatch;

  if (existingIndex >= 0) {
    const prev = state.batches[existingIndex];
    resultingBatch = {
      ...prev,
      quantity: prev.quantity + input.quantity,
      unit: input.unit || prev.unit,
      purchasePrice: normalizedPrice !== null ? normalizedPrice : prev.purchasePrice,
      updatedAt: input.entryDate,
    };
    nextBatches = state.batches.map((b, idx) =>
      idx === existingIndex ? resultingBatch : b,
    );
  } else {
    resultingBatch = {
      id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      warehouseId: input.warehouseId,
      productName: trimmedName,
      quantity: input.quantity,
      unit: input.unit || 'عدد',
      expiryDate: input.expiryDate,
      purchasePrice: normalizedPrice !== null ? normalizedPrice : fallbackCost,
      updatedAt: input.entryDate,
    };
    nextBatches = [...state.batches, resultingBatch];
  }

  const record: StockInRecord = {
    id: `sin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    warehouseId: input.warehouseId,
    entryDate: input.entryDate,
    source: input.source,
    sourceNote: input.sourceNote?.trim() || undefined,
    productName: trimmedName,
    quantity: input.quantity,
    unit: resultingBatch.unit,
    expiryDate: input.expiryDate,
    purchasePrice: normalizedPrice,
    createdByUserId: input.user.id,
    createdByName: input.user.fullName,
    createdAt: new Date().toISOString(),
  };

  const catalogHas = state.productCatalog.some(
    (p) => p.toLowerCase() === trimmedName.toLowerCase(),
  );
  const nextCatalog = catalogHas
    ? state.productCatalog
    : [...state.productCatalog, trimmedName];

  const nextState: AppState = {
    ...state,
    batches: nextBatches,
    productCatalog: nextCatalog,
    stockInRecords: [record, ...state.stockInRecords],
  };

  return { nextState, record, batch: resultingBatch };
}

export interface TransferCreateItemInput {
  sourceBatchId: string;
  quantity: number;
}

export function createTransferVoucher(
  state: AppState,
  params: {
    sourceWarehouseId: string;
    destinationWarehouseId: string;
    date: string;
    note?: string;
    items: TransferCreateItemInput[];
    user: User;
  },
): { nextState: AppState; voucher: TransferVoucher } {
  const allowedSources = getAllowedSourceWarehouses(params.user, state.warehouses);
  if (!allowedSources.some((w) => w.id === params.sourceWarehouseId)) {
    throw new Error('شما مجاز به ثبت خروج از این انبار مبدا نیستید.');
  }
  if (params.sourceWarehouseId === params.destinationWarehouseId) {
    throw new Error('انبار مبدا و انبار مقصد نمی‌توانند یکسان باشند.');
  }
  if (params.items.length === 0) {
    throw new Error('حداقل یک قلم کالا برای حواله انتخاب کنید.');
  }

  const voucherItems = params.items.map((entry, idx) => {
    const batch = state.batches.find(
      (b) => b.id === entry.sourceBatchId && b.warehouseId === params.sourceWarehouseId,
    );
    if (!batch) {
      throw new Error('بچ کالای انتخاب‌شده در انبار مبدا یافت نشد.');
    }
    if (!Number.isFinite(entry.quantity) || entry.quantity <= 0) {
      throw new Error(`تعداد خروج برای ${batch.productName} معتبر نیست.`);
    }
    const available = getAvailableQty(batch, state.transferVouchers, state.salesInvoices);
    if (entry.quantity > available) {
      throw new Error(
        `موجودی قابل خروج ${batch.productName} (${available}) کمتر از مقدار درخواستی (${entry.quantity}) است.`,
      );
    }
    return {
      id: `trf-item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      sourceBatchId: batch.id,
      productName: batch.productName,
      unit: batch.unit,
      expiryDate: batch.expiryDate,
      quantity: entry.quantity,
      unitPurchasePrice: batch.purchasePrice,
      confirmed: false,
    };
  });

  const voucher: TransferVoucher = {
    id: `trf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    documentNumber: `HV-1405-${state.voucherSeq}`,
    date: params.date,
    sourceWarehouseId: params.sourceWarehouseId,
    destinationWarehouseId: params.destinationWarehouseId,
    items: voucherItems,
    status: 'PENDING',
    note: params.note?.trim() || undefined,
    createdByUserId: params.user.id,
    createdByName: params.user.fullName,
    createdAt: new Date().toISOString(),
  };

  // Physical stock is NOT altered yet; awaits destination Cartable confirmation.
  const nextState: AppState = {
    ...state,
    transferVouchers: [voucher, ...state.transferVouchers],
    voucherSeq: state.voucherSeq + 1,
  };

  return { nextState, voucher };
}

export function confirmTransferItem(
  state: AppState,
  params: {
    voucherId: string;
    itemId: string;
    user: User;
    confirmedDate?: string;
  },
): { nextState: AppState; voucher: TransferVoucher } {
  const voucher = state.transferVouchers.find((v) => v.id === params.voucherId);
  if (!voucher) {
    throw new Error('حواله مورد نظر یافت نشد.');
  }
  const destWh = state.warehouses.find((w) => w.id === voucher.destinationWarehouseId);
  if (!destWh || !canUserAccessWarehouse(params.user, destWh)) {
    throw new Error('دسترسی تایید وصول برای انبار مقصد مجاز نیست.');
  }

  const item = voucher.items.find((i) => i.id === params.itemId);
  if (!item) {
    throw new Error('ردیف کالا در حواله یافت نشد.');
  }
  if (item.confirmed) {
    return { nextState: state, voucher };
  }

  const confirmedDate = params.confirmedDate ?? getTodayIsoDate();

  // Deduct from source batch & add/increment destination batch
  let nextBatches = [...state.batches];
  const srcIdx = nextBatches.findIndex((b) => b.id === item.sourceBatchId);
  if (srcIdx >= 0) {
    const srcBatch = nextBatches[srcIdx];
    nextBatches[srcIdx] = {
      ...srcBatch,
      quantity: Math.max(0, srcBatch.quantity - item.quantity),
      updatedAt: confirmedDate,
    };
  }

  const destIdx = nextBatches.findIndex(
    (b) =>
      b.warehouseId === voucher.destinationWarehouseId &&
      b.productName.toLowerCase() === item.productName.toLowerCase() &&
      b.expiryDate === item.expiryDate,
  );

  if (destIdx >= 0) {
    const destBatch = nextBatches[destIdx];
    nextBatches[destIdx] = {
      ...destBatch,
      quantity: destBatch.quantity + item.quantity,
      purchasePrice:
        destBatch.purchasePrice > 0 ? destBatch.purchasePrice : item.unitPurchasePrice,
      updatedAt: confirmedDate,
    };
  } else {
    nextBatches.push({
      id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      warehouseId: voucher.destinationWarehouseId,
      productName: item.productName,
      quantity: item.quantity,
      unit: item.unit,
      expiryDate: item.expiryDate,
      purchasePrice: item.unitPurchasePrice,
      updatedAt: confirmedDate,
    });
  }

  const updatedItems = voucher.items.map((it) =>
    it.id === item.id
      ? {
          ...it,
          confirmed: true,
          confirmedAt: confirmedDate,
          confirmedByName: params.user.fullName,
        }
      : it,
  );
  const allConfirmed = updatedItems.every((it) => it.confirmed);
  const updatedVoucher: TransferVoucher = {
    ...voucher,
    items: updatedItems,
    status: allConfirmed ? 'COMPLETED' : 'PENDING',
  };

  const nextState: AppState = {
    ...state,
    batches: nextBatches,
    transferVouchers: state.transferVouchers.map((v) =>
      v.id === voucher.id ? updatedVoucher : v,
    ),
  };

  return { nextState, voucher: updatedVoucher };
}

export interface SaleCreateItemInput {
  sourceBatchId: string;
  quantity: number;
  salePrice: number | null;
}

export function createSalesInvoice(
  state: AppState,
  params: {
    sourceWarehouseId: string;
    customerName: string;
    date: string;
    note?: string;
    items: SaleCreateItemInput[];
    user: User;
  },
): { nextState: AppState; invoice: SalesInvoice } {
  const allowedSources = getAllowedSourceWarehouses(params.user, state.warehouses);
  if (!allowedSources.some((w) => w.id === params.sourceWarehouseId)) {
    throw new Error('شما مجاز به ثبت فروش از این انبار مبدا نیستید.');
  }
  const customerName = params.customerName.trim();
  if (!customerName) {
    throw new Error('نام مشتری الزامی است.');
  }
  if (params.items.length === 0) {
    throw new Error('حداقل یک قلم کالا برای فاکتور فروش انتخاب کنید.');
  }

  const invoiceItems: SalesInvoiceItem[] = params.items.map((entry, idx) => {
    const batch = state.batches.find(
      (b) => b.id === entry.sourceBatchId && b.warehouseId === params.sourceWarehouseId,
    );
    if (!batch) {
      throw new Error('بچ کالای انتخاب‌شده در انبار مبدا یافت نشد.');
    }
    if (!Number.isFinite(entry.quantity) || entry.quantity <= 0) {
      throw new Error(`تعداد فروش برای ${batch.productName} معتبر نیست.`);
    }
    const available = getAvailableQty(batch, state.transferVouchers, state.salesInvoices);
    if (entry.quantity > available) {
      throw new Error(
        `موجودی قابل خروج ${batch.productName} (${available}) کمتر از مقدار درخواستی (${entry.quantity}) است.`,
      );
    }

    // Refinement #2: BRANCH_USER always saves salePrice as null (never 0).
    let normalizedSalePrice: number | null = null;
    if (params.user.role === 'ADMIN') {
      if (entry.salePrice === null || !Number.isFinite(entry.salePrice) || entry.salePrice <= 0) {
        throw new Error(`لطفاً قیمت فروش معتبر برای ${batch.productName} وارد کنید.`);
      }
      normalizedSalePrice = entry.salePrice;
    }

    return {
      id: `inv-item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      sourceBatchId: batch.id,
      productName: batch.productName,
      unit: batch.unit,
      expiryDate: batch.expiryDate,
      quantity: entry.quantity,
      unitPurchasePrice: batch.purchasePrice,
      salePrice: normalizedSalePrice,
      delivered: false,
    };
  });

  const invoice: SalesInvoice = {
    id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    documentNumber: `FA-1405-${state.invoiceSeq}`,
    date: params.date,
    sourceWarehouseId: params.sourceWarehouseId,
    customerName,
    items: invoiceItems,
    status: 'PENDING_DELIVERY',
    note: params.note?.trim() || undefined,
    createdByUserId: params.user.id,
    createdByName: params.user.fullName,
    createdByRole: params.user.role,
    createdAt: new Date().toISOString(),
  };

  // Physical stock is NOT deducted until delivered in source warehouse Cartable.
  const nextState: AppState = {
    ...state,
    salesInvoices: [invoice, ...state.salesInvoices],
    invoiceSeq: state.invoiceSeq + 1,
  };

  return { nextState, invoice };
}

export function confirmSaleItemDelivery(
  state: AppState,
  params: {
    invoiceId: string;
    itemId: string;
    user: User;
    deliveredDate?: string;
  },
): { nextState: AppState; invoice: SalesInvoice } {
  const invoice = state.salesInvoices.find((inv) => inv.id === params.invoiceId);
  if (!invoice) {
    throw new Error('فاکتور فروش یافت نشد.');
  }
  const srcWh = state.warehouses.find((w) => w.id === invoice.sourceWarehouseId);
  if (!srcWh || !canUserAccessWarehouse(params.user, srcWh)) {
    throw new Error('دسترسی تایید تحویل برای این انبار مجاز نیست.');
  }

  const item = invoice.items.find((it) => it.id === params.itemId);
  if (!item) {
    throw new Error('ردیف کالا در فاکتور یافت نشد.');
  }
  if (item.delivered) {
    return { nextState: state, invoice };
  }

  const deliveredDate = params.deliveredDate ?? getTodayIsoDate();

  const nextBatches = state.batches.map((b) =>
    b.id === item.sourceBatchId
      ? {
          ...b,
          quantity: Math.max(0, b.quantity - item.quantity),
          updatedAt: deliveredDate,
        }
      : b,
  );

  const updatedItems = invoice.items.map((it) =>
    it.id === item.id
      ? {
          ...it,
          delivered: true,
          deliveredAt: deliveredDate,
          deliveredByName: params.user.fullName,
        }
      : it,
  );
  const allDelivered = updatedItems.every((it) => it.delivered);
  const updatedInvoice: SalesInvoice = {
    ...invoice,
    items: updatedItems,
    status: allDelivered ? 'COMPLETED' : 'PENDING_DELIVERY',
  };

  const nextState: AppState = {
    ...state,
    batches: nextBatches,
    salesInvoices: state.salesInvoices.map((inv) =>
      inv.id === invoice.id ? updatedInvoice : inv,
    ),
  };

  return { nextState, invoice: updatedInvoice };
}

/**
 * Refinement #2: Admin inline sale price entry for branch-initiated sales.
 */
export function updateSaleItemPrice(
  state: AppState,
  params: {
    invoiceId: string;
    itemId: string;
    salePrice: number;
    user: User;
  },
): AppState {
  if (params.user.role !== 'ADMIN') {
    throw new Error('فقط مدیر کل مجاز به ثبت یا ویرایش قیمت فروش است.');
  }
  if (!Number.isFinite(params.salePrice) || params.salePrice <= 0) {
    throw new Error('قیمت فروش وارد شده باید بزرگ‌تر از صفر باشد.');
  }

  return {
    ...state,
    salesInvoices: state.salesInvoices.map((inv) =>
      inv.id !== params.invoiceId
        ? inv
        : {
            ...inv,
            items: inv.items.map((it) =>
              it.id === params.itemId ? { ...it, salePrice: params.salePrice } : it,
            ),
          },
    ),
  };
}

export interface ProfitLossRow {
  invoiceId: string;
  itemId: string;
  documentNumber: string;
  deliveredAt: string;
  warehouseId: string;
  warehouseName: string;
  customerName: string;
  productName: string;
  unit: string;
  expiryDate: string;
  quantity: number;
  unitPurchasePrice: number;
  salePrice: number | null;
  totalCost: number;
  totalRevenue: number | null;
  netProfit: number | null;
  isPendingPrice: boolean;
}

export interface ProfitLossSummary {
  rows: ProfitLossRow[];
  totalRevenue: number;
  totalCost: number;
  netProfit: number;
  pricedCount: number;
  pendingPriceCount: number;
  pendingCostTotal: number;
}

/**
 * Refinement #2: Delivered items with salePrice === null are NOT counted as losses.
 * They are separated into pendingPriceCount and highlighted as "در انتظار ثبت قیمت فروش".
 */
export function calculateProfitLoss(
  state: AppState,
  startDate: string,
  endDate: string,
): ProfitLossSummary {
  const whNames = new Map(state.warehouses.map((w) => [w.id, w.name]));
  const rows: ProfitLossRow[] = [];

  let totalRevenue = 0;
  let totalCost = 0;
  let pricedCount = 0;
  let pendingPriceCount = 0;
  let pendingCostTotal = 0;

  for (const inv of state.salesInvoices) {
    for (const item of inv.items) {
      if (!item.delivered) continue;
      const deliveredDate = item.deliveredAt || inv.date;
      if (startDate && deliveredDate < startDate) continue;
      if (endDate && deliveredDate > endDate) continue;

      const itemCost = item.unitPurchasePrice * item.quantity;
      const isPendingPrice = item.salePrice === null;
      const itemRevenue = isPendingPrice ? null : item.salePrice! * item.quantity;
      const itemProfit = itemRevenue !== null ? itemRevenue - itemCost : null;

      if (isPendingPrice) {
        pendingPriceCount += 1;
        pendingCostTotal += itemCost;
      } else {
        pricedCount += 1;
        totalRevenue += itemRevenue!;
        totalCost += itemCost;
      }

      rows.push({
        invoiceId: inv.id,
        itemId: item.id,
        documentNumber: inv.documentNumber,
        deliveredAt: deliveredDate,
        warehouseId: inv.sourceWarehouseId,
        warehouseName: whNames.get(inv.sourceWarehouseId) ?? '—',
        customerName: inv.customerName,
        productName: item.productName,
        unit: item.unit,
        expiryDate: item.expiryDate,
        quantity: item.quantity,
        unitPurchasePrice: item.unitPurchasePrice,
        salePrice: item.salePrice,
        totalCost: itemCost,
        totalRevenue: itemRevenue,
        netProfit: itemProfit,
        isPendingPrice,
      });
    }
  }

  // Show pending-price rows first so Admin spots them right away, then newest deliveredAt first
  rows.sort((a, b) => {
    if (a.isPendingPrice !== b.isPendingPrice) return a.isPendingPrice ? -1 : 1;
    return b.deliveredAt.localeCompare(a.deliveredAt);
  });

  return {
    rows,
    totalRevenue,
    totalCost,
    netProfit: totalRevenue - totalCost,
    pricedCount,
    pendingPriceCount,
    pendingCostTotal,
  };
}

/**
 * Unread badge count for a warehouse's Cartable:
 * Pending incoming transfer vouchers + pending customer delivery invoices for that warehouse.
 */
export function getCartableBadgeCount(state: AppState, warehouseId: string): number {
  const pendingTransfers = state.transferVouchers.filter(
    (v) => v.destinationWarehouseId === warehouseId && v.status === 'PENDING',
  ).length;
  const pendingSales = state.salesInvoices.filter(
    (inv) => inv.sourceWarehouseId === warehouseId && inv.status === 'PENDING_DELIVERY',
  ).length;
  return pendingTransfers + pendingSales;
}

export function formatToman(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} تومان`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}
