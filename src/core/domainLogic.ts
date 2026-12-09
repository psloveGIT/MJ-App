import type {
  AppState,
  BatchReturnNote,
  CustomerOrder,
  CustomerOrderItem,
  CustomerReturnDocument,
  CustomerReturnItem,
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
 * Source Warehouse Guard for Stock-Out:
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
  if (user.role === 'MARKETER') {
    return [];
  }
  return warehouses.filter(
    (wh) => !wh.isCentral && user.assignedWarehouseIds.includes(wh.id),
  );
}

export function canUserAccessWarehouse(user: User, warehouse: Warehouse): boolean {
  if (user.role === 'ADMIN') return true;
  if (user.role === 'MARKETER') return false;
  if (warehouse.isCentral) return false;
  return user.assignedWarehouseIds.includes(warehouse.id);
}

export function canUserAccessBranchesHub(user: User): boolean {
  return user.role === 'ADMIN' || user.role === 'BRANCH_USER';
}

export function canUserAccessOrderEntry(user: User): boolean {
  return user.role === 'ADMIN' || user.role === 'MARKETER';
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
  purchasePrice: number;
  batchesByWarehouse: Record<string, ProductBatch | undefined>;
  totalStock: number;
  pendingInTransitAll: number;
  pendingIncomingForActive: number;
  pendingOutgoingFromActive: number;
  returnNotes: Array<BatchReturnNote & { warehouseName: string }>;
}

export function buildInventoryMatrixRows(
  state: AppState,
  activeWarehouseId: string,
): InventoryMatrixRow[] {
  const whNames = new Map(state.warehouses.map((w) => [w.id, w.name]));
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
        returnNotes: [],
      };
      map.set(key, row);
    }
    row.batchesByWarehouse[batch.warehouseId] = batch;
    row.totalStock += batch.quantity;
    if (batch.purchasePrice > 0) {
      row.purchasePrice = batch.purchasePrice;
    }
    if (batch.returnHistory && batch.returnHistory.length > 0) {
      const whName = whNames.get(batch.warehouseId) ?? '—';
      for (const note of batch.returnHistory) {
        row.returnNotes.push({ ...note, warehouseName: whName });
      }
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
    row.returnNotes.sort((a, b) => b.date.localeCompare(a.date));
  }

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

export function addSupplierToState(
  state: AppState,
  supplierName: string,
): { nextState: AppState; supplier: string } {
  const trimmed = supplierName.trim();
  if (!trimmed) {
    throw new Error('نام فروشنده نمی‌تواند خالی باشد.');
  }
  const existing = state.suppliers.find(
    (s) => s.toLowerCase() === trimmed.toLowerCase(),
  );
  if (existing) {
    return { nextState: state, supplier: existing };
  }
  return {
    nextState: {
      ...state,
      suppliers: [...state.suppliers, trimmed],
    },
    supplier: trimmed,
  };
}

export function addReturnReasonToState(
  state: AppState,
  reason: string,
): { nextState: AppState; reason: string } {
  const trimmed = reason.trim();
  if (!trimmed) {
    throw new Error('متن دلیل عودت نمی‌تواند خالی باشد.');
  }
  const existing = state.returnReasons.find(
    (r) => r.toLowerCase() === trimmed.toLowerCase(),
  );
  if (existing) {
    return { nextState: state, reason: existing };
  }
  return {
    nextState: {
      ...state,
      returnReasons: [...state.returnReasons, trimmed],
    },
    reason: trimmed,
  };
}

export interface StockInInput {
  warehouseId: string;
  entryDate: string;
  source: StockInSource;
  supplierName?: string;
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
    throw new Error('نام محصول الزامی است.');
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error('تعداد ورود باید بزرگ‌تر از صفر باشد.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expiryDate)) {
    throw new Error('فرمت تاریخ انقضا باید YYYY-MM-DD باشد.');
  }

  let workingState = state;
  let normalizedSupplier: string | undefined = undefined;
  if (input.source === 'OTHER_SELLERS' && input.supplierName?.trim()) {
    const supRes = addSupplierToState(workingState, input.supplierName);
    workingState = supRes.nextState;
    normalizedSupplier = supRes.supplier;
  }

  const normalizedPrice =
    input.user.role === 'ADMIN' && input.purchasePrice !== null && input.purchasePrice >= 0
      ? input.purchasePrice
      : null;

  const existingIndex = workingState.batches.findIndex(
    (b) =>
      b.warehouseId === input.warehouseId &&
      b.productName.toLowerCase() === trimmedName.toLowerCase() &&
      b.expiryDate === input.expiryDate,
  );

  const fallbackCost =
    workingState.batches.find(
      (b) => b.productName.toLowerCase() === trimmedName.toLowerCase() && b.purchasePrice > 0,
    )?.purchasePrice ?? 0;

  let nextBatches: ProductBatch[];
  let resultingBatch: ProductBatch;

  if (existingIndex >= 0) {
    const prev = workingState.batches[existingIndex];
    resultingBatch = {
      ...prev,
      quantity: prev.quantity + input.quantity,
      unit: input.unit || prev.unit,
      purchasePrice: normalizedPrice !== null ? normalizedPrice : prev.purchasePrice,
      updatedAt: input.entryDate,
    };
    nextBatches = workingState.batches.map((b, idx) =>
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
    nextBatches = [...workingState.batches, resultingBatch];
  }

  const record: StockInRecord = {
    id: `sin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    warehouseId: input.warehouseId,
    entryDate: input.entryDate,
    source: input.source,
    supplierName: normalizedSupplier,
    productName: trimmedName,
    quantity: input.quantity,
    unit: resultingBatch.unit,
    expiryDate: input.expiryDate,
    purchasePrice: normalizedPrice,
    createdByUserId: input.user.id,
    createdByName: input.user.fullName,
    createdAt: new Date().toISOString(),
  };

  const catalogHas = workingState.productCatalog.some(
    (p) => p.toLowerCase() === trimmedName.toLowerCase(),
  );
  const nextCatalog = catalogHas
    ? workingState.productCatalog
    : [...workingState.productCatalog, trimmedName];

  const nextState: AppState = {
    ...workingState,
    batches: nextBatches,
    productCatalog: nextCatalog,
    stockInRecords: [record, ...workingState.stockInRecords],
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
    /** When initiated from Stock-In Case B ("سایر انبارها"), guard checks receiving destination access instead of source access */
    initiatedFromStockIn?: boolean;
  },
): { nextState: AppState; voucher: TransferVoucher } {
  if (params.initiatedFromStockIn) {
    const destWh = state.warehouses.find((w) => w.id === params.destinationWarehouseId);
    if (!destWh || !canUserAccessWarehouse(params.user, destWh)) {
      throw new Error('شما مجاز به ثبت ورود برای این انبار مقصد نیستید.');
    }
  } else {
    const allowedSources = getAllowedSourceWarehouses(params.user, state.warehouses);
    if (!allowedSources.some((w) => w.id === params.sourceWarehouseId)) {
      throw new Error('شما مجاز به ثبت خروج از این انبار مبدا نیستید.');
    }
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
      returnedQty: 0,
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
    // Also sync originalSalePrice snapshot on any returns referencing this invoice item
    customerReturns: state.customerReturns.map((ret) =>
      ret.originalInvoiceId !== params.invoiceId
        ? ret
        : {
            ...ret,
            items: ret.items.map((ri) =>
              ri.originalInvoiceItemId === params.itemId
                ? { ...ri, originalSalePrice: params.salePrice }
                : ri,
            ),
          },
    ),
  };
}

/**
 * Pending (unconfirmed) return quantity already requested for an invoice line item.
 */
export function getPendingReturnQtyForInvoiceItem(
  invoiceId: string,
  invoiceItemId: string,
  customerReturns: CustomerReturnDocument[],
): number {
  let qty = 0;
  for (const ret of customerReturns) {
    if (ret.status === 'COMPLETED' || ret.originalInvoiceId !== invoiceId) continue;
    for (const it of ret.items) {
      if (!it.confirmed && it.originalInvoiceItemId === invoiceItemId) {
        qty += it.quantity;
      }
    }
  }
  return qty;
}

export function getRemainingReturnableQty(
  invoiceId: string,
  item: SalesInvoiceItem,
  customerReturns: CustomerReturnDocument[],
): number {
  if (!item.delivered) return 0;
  const confirmedReturned = item.returnedQty ?? 0;
  const pendingReturned = getPendingReturnQtyForInvoiceItem(
    invoiceId,
    item.id,
    customerReturns,
  );
  return Math.max(0, item.quantity - confirmedReturned - pendingReturned);
}

export interface CustomerReturnCreateItemInput {
  originalInvoiceItemId: string;
  quantity: number;
}

/**
 * Stock-In Case C ("عودت از خریدار"):
 * Creates a PENDING Customer Return document routed to the Receiving Warehouse's Cartable.
 * Does NOT modify physical stock, invoice returnedQty, or P&L until confirmed in Cartable.
 */
export function createCustomerReturn(
  state: AppState,
  params: {
    receivingWarehouseId: string;
    originalInvoiceId: string;
    date: string;
    reason: string;
    items: CustomerReturnCreateItemInput[];
    user: User;
  },
): { nextState: AppState; returnDoc: CustomerReturnDocument } {
  const receivingWh = state.warehouses.find((w) => w.id === params.receivingWarehouseId);
  if (!receivingWh || !canUserAccessWarehouse(params.user, receivingWh)) {
    throw new Error('شما مجاز به ثبت عودت برای این انبار نیستید.');
  }

  const invoice = state.salesInvoices.find((inv) => inv.id === params.originalInvoiceId);
  if (!invoice) {
    throw new Error('فاکتور فروش انتخاب‌شده یافت نشد.');
  }

  const trimmedReason = params.reason.trim();
  if (!trimmedReason) {
    throw new Error('انتخاب یا ثبت دلیل عودت الزامی است.');
  }

  if (params.items.length === 0) {
    throw new Error('حداقل یک قلم کالا با تعداد معتبر جهت عودت انتخاب کنید.');
  }

  const { nextState: stateWithReason, reason: savedReason } = addReturnReasonToState(
    state,
    trimmedReason,
  );

  const returnItems: CustomerReturnItem[] = params.items.map((entry, idx) => {
    const invItem = invoice.items.find((i) => i.id === entry.originalInvoiceItemId);
    if (!invItem || !invItem.delivered) {
      throw new Error('ردیف انتخاب‌شده از فاکتور هنوز تحویل نشده یا یافت نشد.');
    }
    if (!Number.isInteger(entry.quantity) || entry.quantity <= 0) {
      throw new Error(`تعداد عودتی برای ${invItem.productName} باید عدد صحیح مثبت باشد.`);
    }
    const maxReturnable = getRemainingReturnableQty(
      invoice.id,
      invItem,
      stateWithReason.customerReturns,
    );
    if (entry.quantity > maxReturnable) {
      throw new Error(
        `حداکثر تعداد قابل عودت برای ${invItem.productName} برابر ${maxReturnable} ${invItem.unit} است.`,
      );
    }

    // Auto-populated strictly from original invoice line item
    return {
      id: `ret-item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      originalInvoiceItemId: invItem.id,
      productName: invItem.productName,
      unit: invItem.unit,
      expiryDate: invItem.expiryDate,
      quantity: entry.quantity,
      unitPurchasePrice: invItem.unitPurchasePrice,
      originalSalePrice: invItem.salePrice,
      confirmed: false,
    };
  });

  const returnDoc: CustomerReturnDocument = {
    id: `ret-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    documentNumber: `RET-1405-${stateWithReason.returnSeq}`,
    date: params.date,
    receivingWarehouseId: params.receivingWarehouseId,
    originalInvoiceId: invoice.id,
    originalInvoiceNumber: invoice.documentNumber,
    customerName: invoice.customerName,
    reason: savedReason,
    items: returnItems,
    status: 'PENDING',
    createdByUserId: params.user.id,
    createdByName: params.user.fullName,
    createdAt: new Date().toISOString(),
  };

  const nextState: AppState = {
    ...stateWithReason,
    customerReturns: [returnDoc, ...stateWithReason.customerReturns],
    returnSeq: stateWithReason.returnSeq + 1,
  };

  return { nextState, returnDoc };
}

/**
 * Cartable confirmation for Customer Return item:
 * 1. Restores returned qty into exact (receivingWarehouseId, productName, expiryDate) batch with original purchasePrice.
 * 2. Appends structured return note to that batch's returnHistory.
 * 3. Increments returnedQty on original SalesInvoiceItem so it cannot be returned twice.
 * 4. Marks returnDoc COMPLETED once all items are confirmed.
 */
export function confirmReturnItem(
  state: AppState,
  params: {
    returnDocId: string;
    itemId: string;
    user: User;
    confirmedDate?: string;
  },
): { nextState: AppState; returnDoc: CustomerReturnDocument; item: CustomerReturnItem } {
  const returnDoc = state.customerReturns.find((r) => r.id === params.returnDocId);
  if (!returnDoc) {
    throw new Error('سند عودت یافت نشد.');
  }
  const wh = state.warehouses.find((w) => w.id === returnDoc.receivingWarehouseId);
  if (!wh || !canUserAccessWarehouse(params.user, wh)) {
    throw new Error('دسترسی تایید وصول عودتی برای این انبار مجاز نیست.');
  }

  const targetItem = returnDoc.items.find((it) => it.id === params.itemId);
  if (!targetItem) {
    throw new Error('ردیف کالا در سند عودت یافت نشد.');
  }
  if (targetItem.confirmed) {
    return { nextState: state, returnDoc, item: targetItem };
  }

  const confirmedDate = params.confirmedDate ?? getTodayIsoDate();

  const noteEntry: BatchReturnNote = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: confirmedDate,
    returnDocumentNumber: returnDoc.documentNumber,
    invoiceNumber: returnDoc.originalInvoiceNumber,
    customerName: returnDoc.customerName,
    quantity: targetItem.quantity,
    unit: targetItem.unit,
    reason: returnDoc.reason,
    confirmedByName: params.user.fullName,
  };

  // 1 & 2. Restore exact batch row & record structured returnHistory note
  const nextBatches = [...state.batches];
  const batchIdx = nextBatches.findIndex(
    (b) =>
      b.warehouseId === returnDoc.receivingWarehouseId &&
      b.productName.toLowerCase() === targetItem.productName.toLowerCase() &&
      b.expiryDate === targetItem.expiryDate,
  );

  if (batchIdx >= 0) {
    const existing = nextBatches[batchIdx];
    nextBatches[batchIdx] = {
      ...existing,
      quantity: existing.quantity + targetItem.quantity,
      purchasePrice:
        targetItem.unitPurchasePrice > 0
          ? targetItem.unitPurchasePrice
          : existing.purchasePrice,
      updatedAt: confirmedDate,
      returnHistory: [noteEntry, ...(existing.returnHistory ?? [])],
    };
  } else {
    nextBatches.push({
      id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      warehouseId: returnDoc.receivingWarehouseId,
      productName: targetItem.productName,
      quantity: targetItem.quantity,
      unit: targetItem.unit,
      expiryDate: targetItem.expiryDate,
      purchasePrice: targetItem.unitPurchasePrice,
      updatedAt: confirmedDate,
      returnHistory: [noteEntry],
    });
  }

  // 3. Increment returnedQty on the original SalesInvoiceItem
  const nextInvoices = state.salesInvoices.map((inv) =>
    inv.id !== returnDoc.originalInvoiceId
      ? inv
      : {
          ...inv,
          items: inv.items.map((si) =>
            si.id === targetItem.originalInvoiceItemId
              ? { ...si, returnedQty: (si.returnedQty ?? 0) + targetItem.quantity }
              : si,
          ),
        },
  );

  // 4. Mark item confirmed & update returnDoc status
  const confirmedItem: CustomerReturnItem = {
    ...targetItem,
    confirmed: true,
    confirmedAt: confirmedDate,
    confirmedByName: params.user.fullName,
  };
  const updatedItems = returnDoc.items.map((it) =>
    it.id === targetItem.id ? confirmedItem : it,
  );
  const allConfirmed = updatedItems.every((it) => it.confirmed);
  const updatedReturnDoc: CustomerReturnDocument = {
    ...returnDoc,
    items: updatedItems,
    status: allConfirmed ? 'COMPLETED' : 'PENDING',
  };

  const nextState: AppState = {
    ...state,
    batches: nextBatches,
    salesInvoices: nextInvoices,
    customerReturns: state.customerReturns.map((r) =>
      r.id === returnDoc.id ? updatedReturnDoc : r,
    ),
  };

  return { nextState, returnDoc: updatedReturnDoc, item: confirmedItem };
}

export interface ProfitLossRow {
  rowType: 'SALE' | 'RETURN';
  rowKey: string;
  invoiceId: string;
  itemId: string;
  documentNumber: string;
  returnDocumentNumber?: string;
  returnReason?: string;
  date: string; // deliveredAt for SALE, confirmedAt for RETURN
  warehouseId: string;
  warehouseName: string;
  customerName: string;
  productName: string;
  unit: string;
  expiryDate: string;
  quantity: number; // Positive for SALE, negative for RETURN display clarity or magnitude with rowType
  netUnpricedQty?: number; // For SALE items with salePrice === null after returns
  unitPurchasePrice: number;
  salePrice: number | null;
  totalCost: number; // Negative for priced RETURN reversals
  totalRevenue: number | null; // Negative for priced RETURN reversals
  netProfit: number | null; // Negative for priced RETURN reversals
  isPendingPrice: boolean;
}

export interface ProfitLossSummary {
  rows: ProfitLossRow[];
  totalRevenue: number;
  totalCost: number;
  netProfit: number;
  pricedCount: number;
  confirmedReturnCount: number;
  pendingPriceCount: number;
  pendingCostTotal: number;
}

/**
 * Calculates P&L from delivered Sales Invoices AND automatically deducts confirmed
 * Customer Returns (by return confirmation date within startDate..endDate).
 * Null-priced branch sales are never counted as losses; returns against null-priced sales
 * reduce net unpriced quantity without creating fake loss.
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
  let confirmedReturnCount = 0;
  let pendingPriceCount = 0;
  let pendingCostTotal = 0;

  // Map invoice items for live salePrice lookup during return processing
  const invoiceItemMap = new Map<string, SalesInvoiceItem>();
  for (const inv of state.salesInvoices) {
    for (const item of inv.items) {
      invoiceItemMap.set(`${inv.id}__${item.id}`, item);
    }
  }

  // 1. Delivered Sales Rows
  for (const inv of state.salesInvoices) {
    for (const item of inv.items) {
      if (!item.delivered) continue;
      const deliveredDate = item.deliveredAt || inv.date;
      if (startDate && deliveredDate < startDate) continue;
      if (endDate && deliveredDate > endDate) continue;

      const isPendingPrice = item.salePrice === null;
      const confirmedReturnedQty = item.returnedQty ?? 0;
      const netUnpricedQty = Math.max(0, item.quantity - confirmedReturnedQty);
      const itemCost = item.unitPurchasePrice * item.quantity;
      const itemRevenue = isPendingPrice ? null : item.salePrice! * item.quantity;
      const itemProfit = itemRevenue !== null ? itemRevenue - itemCost : null;

      if (isPendingPrice) {
        if (netUnpricedQty > 0) {
          pendingPriceCount += 1;
          pendingCostTotal += item.unitPurchasePrice * netUnpricedQty;
        }
      } else {
        pricedCount += 1;
        totalRevenue += itemRevenue!;
        totalCost += itemCost;
      }

      rows.push({
        rowType: 'SALE',
        rowKey: `sale_${inv.id}_${item.id}`,
        invoiceId: inv.id,
        itemId: item.id,
        documentNumber: inv.documentNumber,
        date: deliveredDate,
        warehouseId: inv.sourceWarehouseId,
        warehouseName: whNames.get(inv.sourceWarehouseId) ?? '—',
        customerName: inv.customerName,
        productName: item.productName,
        unit: item.unit,
        expiryDate: item.expiryDate,
        quantity: item.quantity,
        netUnpricedQty: isPendingPrice ? netUnpricedQty : undefined,
        unitPurchasePrice: item.unitPurchasePrice,
        salePrice: item.salePrice,
        totalCost: itemCost,
        totalRevenue: itemRevenue,
        netProfit: itemProfit,
        isPendingPrice: isPendingPrice && netUnpricedQty > 0,
      });
    }
  }

  // 2. Confirmed Customer Return Reversal Rows
  for (const ret of state.customerReturns) {
    for (const rItem of ret.items) {
      if (!rItem.confirmed) continue;
      const confirmedDate = rItem.confirmedAt || ret.date;
      if (startDate && confirmedDate < startDate) continue;
      if (endDate && confirmedDate > endDate) continue;

      confirmedReturnCount += 1;
      const liveInvoiceItem = invoiceItemMap.get(
        `${ret.originalInvoiceId}__${rItem.originalInvoiceItemId}`,
      );
      const effectiveSalePrice =
        liveInvoiceItem !== undefined
          ? liveInvoiceItem.salePrice
          : rItem.originalSalePrice;

      const isUnpriced = effectiveSalePrice === null;
      const returnedCost = rItem.unitPurchasePrice * rItem.quantity;
      const returnedRevenue = isUnpriced ? null : effectiveSalePrice! * rItem.quantity;
      const reversedProfit =
        returnedRevenue !== null ? -(returnedRevenue - returnedCost) : null;

      // Only deduct from totals when sale was priced; never subtract fake loss on null-priced branch sales
      if (!isUnpriced && returnedRevenue !== null) {
        totalRevenue -= returnedRevenue;
        totalCost -= returnedCost;
      }

      rows.push({
        rowType: 'RETURN',
        rowKey: `ret_${ret.id}_${rItem.id}`,
        invoiceId: ret.originalInvoiceId,
        itemId: rItem.id,
        documentNumber: ret.originalInvoiceNumber,
        returnDocumentNumber: ret.documentNumber,
        returnReason: ret.reason,
        date: confirmedDate,
        warehouseId: ret.receivingWarehouseId,
        warehouseName: whNames.get(ret.receivingWarehouseId) ?? '—',
        customerName: ret.customerName,
        productName: rItem.productName,
        unit: rItem.unit,
        expiryDate: rItem.expiryDate,
        quantity: -rItem.quantity,
        unitPurchasePrice: rItem.unitPurchasePrice,
        salePrice: effectiveSalePrice,
        totalCost: isUnpriced ? 0 : -returnedCost,
        totalRevenue: isUnpriced ? null : -returnedRevenue!,
        netProfit: reversedProfit,
        isPendingPrice: isUnpriced,
      });
    }
  }

  // Sort: Pending-price sales first, then newest date descending
  rows.sort((a, b) => {
    const aNeedsPrice = a.rowType === 'SALE' && a.isPendingPrice;
    const bNeedsPrice = b.rowType === 'SALE' && b.isPendingPrice;
    if (aNeedsPrice !== bNeedsPrice) return aNeedsPrice ? -1 : 1;
    return b.date.localeCompare(a.date);
  });

  return {
    rows,
    totalRevenue,
    totalCost,
    netProfit: totalRevenue - totalCost,
    pricedCount,
    confirmedReturnCount,
    pendingPriceCount,
    pendingCostTotal,
  };
}

export interface CustomerOrderCreateItemInput {
  productName: string;
  requestedQty: number;
}

/**
 * Creates a blind CustomerOrder submitted by a MARKETER or ADMIN.
 * Routed directly into Admin's Central Warehouse Cartable (status: PENDING_REVIEW).
 */
export function createCustomerOrder(
  state: AppState,
  params: {
    customerName: string;
    date?: string;
    items: CustomerOrderCreateItemInput[];
    user: User;
  },
): { nextState: AppState; order: CustomerOrder } {
  if (!canUserAccessOrderEntry(params.user)) {
    throw new Error('شما مجاز به ثبت سفارش نیستید.');
  }
  const customerName = params.customerName.trim();
  if (!customerName) {
    throw new Error('نام خریدار / کلینیک / پزشک الزامی است.');
  }
  if (params.items.length === 0) {
    throw new Error('حداقل یک محصول با تعداد معتبر برای سفارش انتخاب کنید.');
  }

  const orderItems: CustomerOrderItem[] = params.items.map((entry, idx) => {
    const trimmedProduct = entry.productName.trim();
    if (!trimmedProduct) {
      throw new Error('نام محصول نامعتبر است.');
    }
    if (!Number.isInteger(entry.requestedQty) || entry.requestedQty <= 0) {
      throw new Error(`تعداد درخواستی برای ${trimmedProduct} باید عدد صحیح مثبت باشد.`);
    }
    return {
      id: `ord-item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      productName: trimmedProduct,
      requestedQty: entry.requestedQty,
      status: 'PENDING',
    };
  });

  const order: CustomerOrder = {
    id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    orderNumber: `ORD-1405-${state.orderSeq}`,
    date: params.date ?? getTodayIsoDate(),
    customerName,
    items: orderItems,
    status: 'PENDING_REVIEW',
    createdByUserId: params.user.id,
    createdByName: params.user.fullName,
    createdByRole: params.user.role,
    createdAt: new Date().toISOString(),
  };

  const nextState: AppState = {
    ...state,
    customerOrders: [order, ...state.customerOrders],
    orderSeq: state.orderSeq + 1,
  };

  return { nextState, order };
}

export type OrderItemReviewDecision =
  | {
      orderItemId: string;
      decision: 'REJECT';
    }
  | {
      orderItemId: string;
      decision: 'APPROVE';
      warehouseId: string;
      batchId: string;
      approvedQty: number;
      unitSalePrice: number;
    };

/**
 * Admin reviews a PENDING_REVIEW marketer order inside Central Cartable:
 * - Every item must be explicitly marked APPROVE or REJECT.
 * - Approved items are grouped by selected warehouseId and generate one PENDING_DELIVERY
 *   SalesInvoice per target warehouse, routed to that warehouse's Cartable.
 * - Physical stock is NOT deducted here (only reserved via pending outgoing stock) until
 *   the target warehouse confirms delivery ("تایید تحویل به مشتری").
 */
export function reviewCustomerOrder(
  state: AppState,
  params: {
    orderId: string;
    decisions: OrderItemReviewDecision[];
    user: User;
    reviewDate?: string;
  },
): { nextState: AppState; order: CustomerOrder; generatedInvoices: SalesInvoice[] } {
  if (params.user.role !== 'ADMIN') {
    throw new Error('فقط مدیر کل مجاز به بررسی سفارش‌های بازاریاب و صدور فاکتور فروش است.');
  }
  const order = state.customerOrders.find((o) => o.id === params.orderId);
  if (!order) {
    throw new Error('سفارش مورد نظر یافت نشد.');
  }
  if (order.status !== 'PENDING_REVIEW') {
    throw new Error('این سفارش قبلاً بررسی و نهایی شده است.');
  }

  const decisionMap = new Map<string, OrderItemReviewDecision>();
  for (const d of params.decisions) {
    decisionMap.set(d.orderItemId, d);
  }
  for (const item of order.items) {
    if (!decisionMap.has(item.id)) {
      throw new Error(`لطفاً وضعیت تایید یا رد را برای «${item.productName}» مشخص کنید.`);
    }
  }

  const reviewDate = params.reviewDate ?? getTodayIsoDate();

  // Validate all approved items and cumulative batch reservations
  const reservedByBatch = new Map<string, number>();
  const approvedByWarehouse = new Map<
    string,
    Array<{
      orderItem: CustomerOrderItem;
      batch: ProductBatch;
      approvedQty: number;
      unitSalePrice: number;
    }>
  >();

  for (const item of order.items) {
    const dec = decisionMap.get(item.id)!;
    if (dec.decision === 'REJECT') continue;

    const batch = state.batches.find(
      (b) => b.id === dec.batchId && b.warehouseId === dec.warehouseId,
    );
    if (!batch) {
      throw new Error(`بچ انتخاب‌شده برای ${item.productName} در انبار مورد نظر یافت نشد.`);
    }
    if (batch.productName.toLowerCase() !== item.productName.toLowerCase()) {
      throw new Error(`بچ انتخاب‌شده با نام محصول ${item.productName} مطابقت ندارد.`);
    }
    if (!Number.isInteger(dec.approvedQty) || dec.approvedQty <= 0) {
      throw new Error(`تعداد تاییدشده برای ${item.productName} باید عدد صحیح بزرگ‌تر از صفر باشد.`);
    }
    if (!Number.isFinite(dec.unitSalePrice) || dec.unitSalePrice <= 0) {
      throw new Error(`لطفاً قیمت فروش واحد معتبر (تومان) برای ${item.productName} وارد کنید.`);
    }

    const available = getAvailableQty(batch, state.transferVouchers, state.salesInvoices);
    const alreadyAllocated = reservedByBatch.get(batch.id) ?? 0;
    if (alreadyAllocated + dec.approvedQty > available) {
      throw new Error(
        `موجودی قابل خروج ${batch.productName} (${available}) کمتر از تعداد تاییدشده (${alreadyAllocated + dec.approvedQty}) است.`,
      );
    }
    reservedByBatch.set(batch.id, alreadyAllocated + dec.approvedQty);

    const bucket = approvedByWarehouse.get(dec.warehouseId) ?? [];
    bucket.push({
      orderItem: item,
      batch,
      approvedQty: dec.approvedQty,
      unitSalePrice: dec.unitSalePrice,
    });
    approvedByWarehouse.set(dec.warehouseId, bucket);
  }

  // Case 1: All items rejected
  if (approvedByWarehouse.size === 0) {
    const rejectedOrder: CustomerOrder = {
      ...order,
      status: 'REJECTED',
      reviewedAt: reviewDate,
      reviewedByName: params.user.fullName,
      generatedInvoiceIds: [],
      items: order.items.map((it) => ({ ...it, status: 'REJECTED' })),
    };

    const nextState: AppState = {
      ...state,
      customerOrders: state.customerOrders.map((o) =>
        o.id === order.id ? rejectedOrder : o,
      ),
    };
    return { nextState, order: rejectedOrder, generatedInvoices: [] };
  }

  // Case 2: Generate one PENDING_DELIVERY SalesInvoice per selected warehouse
  let nextInvoiceSeq = state.invoiceSeq;
  const generatedInvoices: SalesInvoice[] = [];
  const itemInvoiceLookup = new Map<
    string,
    {
      invoiceId: string;
      invoiceNumber: string;
      warehouseId: string;
      batchId: string;
      expiryDate: string;
      approvedQty: number;
      unitSalePrice: number;
    }
  >();

  for (const [warehouseId, entries] of approvedByWarehouse.entries()) {
    const invoiceId = `inv-${Date.now()}-${nextInvoiceSeq}-${Math.random().toString(36).slice(2, 5)}`;
    const documentNumber = `FA-1405-${nextInvoiceSeq}`;
    nextInvoiceSeq += 1;

    const invoiceItems: SalesInvoiceItem[] = entries.map((entry, idx) => {
      itemInvoiceLookup.set(entry.orderItem.id, {
        invoiceId,
        invoiceNumber: documentNumber,
        warehouseId,
        batchId: entry.batch.id,
        expiryDate: entry.batch.expiryDate,
        approvedQty: entry.approvedQty,
        unitSalePrice: entry.unitSalePrice,
      });

      return {
        id: `inv-item-${Date.now()}-${nextInvoiceSeq}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        sourceBatchId: entry.batch.id,
        productName: entry.batch.productName,
        unit: entry.batch.unit,
        expiryDate: entry.batch.expiryDate,
        quantity: entry.approvedQty,
        returnedQty: 0,
        unitPurchasePrice: entry.batch.purchasePrice,
        salePrice: entry.unitSalePrice,
        delivered: false,
      };
    });

    const invoice: SalesInvoice = {
      id: invoiceId,
      documentNumber,
      date: reviewDate,
      sourceWarehouseId: warehouseId,
      customerName: order.customerName,
      items: invoiceItems,
      status: 'PENDING_DELIVERY',
      note: `صادرشده از سفارش ${order.orderNumber} (${order.createdByName})`,
      createdByUserId: params.user.id,
      createdByName: params.user.fullName,
      createdByRole: params.user.role,
      createdAt: new Date().toISOString(),
    };

    generatedInvoices.push(invoice);
  }

  const processedOrder: CustomerOrder = {
    ...order,
    status: 'PROCESSED',
    reviewedAt: reviewDate,
    reviewedByName: params.user.fullName,
    generatedInvoiceIds: generatedInvoices.map((inv) => inv.id),
    items: order.items.map((it) => {
      const fulfilled = itemInvoiceLookup.get(it.id);
      if (!fulfilled) {
        return { ...it, status: 'REJECTED' };
      }
      return {
        ...it,
        status: 'APPROVED',
        fulfilledWarehouseId: fulfilled.warehouseId,
        fulfilledBatchId: fulfilled.batchId,
        fulfilledExpiryDate: fulfilled.expiryDate,
        approvedQty: fulfilled.approvedQty,
        unitSalePrice: fulfilled.unitSalePrice,
        generatedInvoiceId: fulfilled.invoiceId,
        generatedInvoiceNumber: fulfilled.invoiceNumber,
      };
    }),
  };

  const nextState: AppState = {
    ...state,
    salesInvoices: [...generatedInvoices, ...state.salesInvoices],
    invoiceSeq: nextInvoiceSeq,
    customerOrders: state.customerOrders.map((o) =>
      o.id === order.id ? processedOrder : o,
    ),
  };

  return { nextState, order: processedOrder, generatedInvoices };
}

/**
 * Unread badge count for a warehouse's Cartable:
 * Pending incoming transfers + pending outgoing customer deliveries + pending incoming customer returns
 * (+ pending marketer orders when warehouseId is Central Warehouse).
 */
export function getCartableBadgeCount(state: AppState, warehouseId: string): number {
  const pendingTransfers = state.transferVouchers.filter(
    (v) => v.destinationWarehouseId === warehouseId && v.status === 'PENDING',
  ).length;
  const pendingSales = state.salesInvoices.filter(
    (inv) => inv.sourceWarehouseId === warehouseId && inv.status === 'PENDING_DELIVERY',
  ).length;
  const pendingReturns = state.customerReturns.filter(
    (ret) => ret.receivingWarehouseId === warehouseId && ret.status === 'PENDING',
  ).length;
  const isCentral = state.warehouses.some((w) => w.id === warehouseId && w.isCentral);
  const pendingOrders = isCentral
    ? state.customerOrders.filter((o) => o.status === 'PENDING_REVIEW').length
    : 0;
  return pendingTransfers + pendingSales + pendingReturns + pendingOrders;
}

export function formatToman(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} تومان`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}
