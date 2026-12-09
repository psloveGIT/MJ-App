import type {
  AppState,
  BatchReturnNote,
  CheckDocRecord,
  CheckDocType,
  Customer,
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

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatExpiryDisplay(expiryDate: string): string {
  return expiryDate && expiryDate.trim() ? expiryDate.trim() : '—';
}

export type ExpiryStatus = 'EXPIRED' | 'NEAR_EXPIRY' | 'NORMAL';

/**
 * Safely parses both YYYY-MM and YYYY-MM-DD expiry dates without ever returning NaN.
 * Empty string "" is treated as no expiry date (NORMAL, never flagged as near-expiry).
 */
export function parseExpiryDateUtc(expiryDate: string): Date | null {
  const trimmed = (expiryDate ?? '').trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}$/.test(trimmed)) {
    const [y, m] = trimmed.split('-').map(Number);
    if (!y || !m || m < 1 || m > 12) return null;
    const d = new Date(Date.UTC(y, m - 1, 1));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, day] = trimmed.split('-').map(Number);
    if (!y || !m || !day) return null;
    const d = new Date(Date.UTC(y, m - 1, day));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function evaluateExpiryStatus(
  expiryDate: string,
  referenceDate: string = getTodayIsoDate(),
): { status: ExpiryStatus; label: string | null; isAlert: boolean } {
  const exp = parseExpiryDateUtc(expiryDate);
  const ref = parseExpiryDateUtc(referenceDate);
  if (!exp || !ref) {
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
 * Builds a deterministic local ISO timestamp from YYYY-MM-DD and HH:mm.
 */
export function buildDeliveryTimestampIso(dateStr: string, timeStr: string): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getTodayIsoDate();
  const safeTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : getCurrentTimeHHMM();
  const dt = new Date(`${safeDate}T${safeTime}:00`);
  if (Number.isNaN(dt.getTime())) {
    return new Date().toISOString();
  }
  return dt.toISOString();
}

export function addDaysToIsoTimestamp(isoTimestamp: string, days: number): string {
  const baseMs = Date.parse(isoTimestamp);
  if (Number.isNaN(baseMs)) {
    return new Date(Date.now() + Math.max(0, days) * 24 * 60 * 60 * 1000).toISOString();
  }
  const dueMs = baseMs + Math.max(0, days) * 24 * 60 * 60 * 1000;
  return new Date(dueMs).toISOString();
}

export interface PaymentOverdueStatus {
  state: 'COLLECTED' | 'AWAITING_DELIVERY' | 'OVERDUE' | 'UPCOMING';
  isRed: boolean;
  isOverdue: boolean;
  overdueDays: number;
  overdueHours: number;
  remainingDays: number;
  remainingHours: number;
  label: string;
}

/**
 * Computes live payment collection / overdue alarm status strictly from:
 * dueAt = deliveredAt + (paymentTermDays * 24 hours).
 */
export function computePaymentOverdueStatus(
  invoice: SalesInvoice,
  nowMs: number = Date.now(),
): PaymentOverdueStatus {
  if (invoice.cashCollected) {
    return {
      state: 'COLLECTED',
      isRed: false,
      isOverdue: false,
      overdueDays: 0,
      overdueHours: 0,
      remainingDays: 0,
      remainingHours: 0,
      label: 'نقدینگی وصول شده',
    };
  }

  if (invoice.status !== 'COMPLETED' || !invoice.deliveredAt) {
    return {
      state: 'AWAITING_DELIVERY',
      isRed: true,
      isOverdue: false,
      overdueDays: 0,
      overdueHours: 0,
      remainingDays: 0,
      remainingHours: 0,
      label: 'در انتظار تحویل توسط انبار',
    };
  }

  const dueIso =
    invoice.dueAt ?? addDaysToIsoTimestamp(invoice.deliveredAt, invoice.paymentTermDays ?? 0);
  const dueMs = Date.parse(dueIso);
  if (Number.isNaN(dueMs)) {
    return {
      state: 'AWAITING_DELIVERY',
      isRed: true,
      isOverdue: false,
      overdueDays: 0,
      overdueHours: 0,
      remainingDays: 0,
      remainingHours: 0,
      label: 'در انتظار وصول نقدینگی',
    };
  }

  const HOUR_MS = 1000 * 60 * 60;
  if (nowMs > dueMs) {
    const totalOverdueHours = Math.max(0, Math.floor((nowMs - dueMs) / HOUR_MS));
    const overdueDays = Math.floor(totalOverdueHours / 24);
    const overdueHours = totalOverdueHours % 24;
    return {
      state: 'OVERDUE',
      isRed: true,
      isOverdue: true,
      overdueDays,
      overdueHours,
      remainingDays: 0,
      remainingHours: 0,
      label: `آلارم تاخیر پرداخت: ${overdueDays} روز و ${overdueHours} ساعت تاخیر`,
    };
  }

  const totalRemainingHours = Math.max(0, Math.ceil((dueMs - nowMs) / HOUR_MS));
  const remainingDays = Math.floor(totalRemainingHours / 24);
  const remainingHours = totalRemainingHours % 24;
  return {
    state: 'UPCOMING',
    isRed: true,
    isOverdue: false,
    overdueDays: 0,
    overdueHours: 0,
    remainingDays,
    remainingHours,
    label: `مانده تا سررسید: ${remainingDays} روز و ${remainingHours} ساعت`,
  };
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

export function canUserAccessCustomers(user: User): boolean {
  return user.role === 'ADMIN';
}

export function canUserAccessChecksDocs(_user: User): boolean {
  return true;
}

export function canUserAccessMarketerCartable(user: User): boolean {
  return user.role === 'MARKETER' || user.role === 'ADMIN';
}

/**
 * Total quantity committed to pending outgoing transfers + pending customer deliveries (paid + bonus) for a batch.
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
        pending += item.quantity + (item.bonusQty ?? 0);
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

export function addCustomerToState(
  state: AppState,
  params: { name: string; phone: string; address: string },
): { nextState: AppState; customer: Customer } {
  const name = params.name.trim();
  const phone = params.phone.trim();
  const address = params.address.trim();

  if (!name) {
    throw new Error('نام خریدار / کلینیک / پزشک الزامی است.');
  }
  if (!phone) {
    throw new Error('شماره تلفن خریدار الزامی است.');
  }
  if (!address) {
    throw new Error('آدرس خریدار الزامی است.');
  }

  const existing = state.customers.find(
    (c) => c.name.toLowerCase() === name.toLowerCase() && c.phone === phone,
  );
  if (existing) {
    return { nextState: state, customer: existing };
  }

  const customer: Customer = {
    id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    phone,
    address,
    createdAt: getTodayIsoDate(),
  };

  return {
    nextState: {
      ...state,
      customers: [customer, ...state.customers],
    },
    customer,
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
  const trimmedExpiry = input.expiryDate.trim();
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(trimmedExpiry)) {
    throw new Error('فرمت تاریخ انقضا باید YYYY-MM یا YYYY-MM-DD باشد.');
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
      b.expiryDate === trimmedExpiry,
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
      expiryDate: trimmedExpiry,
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
    expiryDate: trimmedExpiry,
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

  const nextBatches = [...state.batches];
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
  bonusQty?: number;
  salePrice: number | null;
}

export function createSalesInvoice(
  state: AppState,
  params: {
    sourceWarehouseId: string;
    customerId?: string;
    customerName: string;
    customerPhone?: string;
    customerAddress?: string;
    paymentTermDays?: number;
    requestedDeliveryDate?: string;
    deliveryTimeWindow?: string;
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
    const bonusQty = entry.bonusQty ?? 0;
    if (!Number.isFinite(entry.quantity) || entry.quantity <= 0) {
      throw new Error(`تعداد فروش برای ${batch.productName} معتبر نیست.`);
    }
    if (!Number.isInteger(bonusQty) || bonusQty < 0) {
      throw new Error(`تعداد اشانتیون برای ${batch.productName} نامعتبر است.`);
    }
    const available = getAvailableQty(batch, state.transferVouchers, state.salesInvoices);
    const totalOut = entry.quantity + bonusQty;
    if (totalOut > available) {
      throw new Error(
        `موجودی قابل خروج ${batch.productName} (${available}) کمتر از مجموع فروش و اشانتیون (${totalOut}) است.`,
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
      bonusQty,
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
    customerId: params.customerId,
    customerName,
    customerPhone: params.customerPhone?.trim() || undefined,
    customerAddress: params.customerAddress?.trim() || undefined,
    paymentTermDays: Math.max(0, Math.floor(params.paymentTermDays ?? 0)),
    requestedDeliveryDate: params.requestedDeliveryDate || params.date,
    deliveryTimeWindow: params.deliveryTimeWindow?.trim() || undefined,
    cashCollected: false,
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

/**
 * Warehousekeeper confirms delivery of a SalesInvoice item with Actual Delivery Date & Time:
 * - Deducts (paidQty + bonusQty) physically from batch stock.
 * - Stores actualDeliveryDate, actualDeliveryTime, deliveredAt ISO timestamp, and calculates dueAt = deliveredAt + paymentTermDays * 24h.
 */
export function confirmSaleItemDelivery(
  state: AppState,
  params: {
    invoiceId: string;
    itemId: string;
    user: User;
    actualDeliveryDate?: string;
    actualDeliveryTime?: string;
    deliveredDate?: string; // Back-compat alias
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

  const deliveryDate =
    params.actualDeliveryDate || params.deliveredDate || getTodayIsoDate();
  const deliveryTime = params.actualDeliveryTime || getCurrentTimeHHMM();
  const deliveredAtIso = buildDeliveryTimestampIso(deliveryDate, deliveryTime);
  const totalDeduct = item.quantity + (item.bonusQty ?? 0);

  const nextBatches = state.batches.map((b) =>
    b.id === item.sourceBatchId
      ? {
          ...b,
          quantity: Math.max(0, b.quantity - totalDeduct),
          updatedAt: deliveryDate,
        }
      : b,
  );

  const updatedItems = invoice.items.map((it) =>
    it.id === item.id
      ? {
          ...it,
          delivered: true,
          deliveredAt: deliveredAtIso,
          actualDeliveryDate: deliveryDate,
          actualDeliveryTime: deliveryTime,
          deliveredByName: params.user.fullName,
        }
      : it,
  );
  const allDelivered = updatedItems.every((it) => it.delivered);
  const dueAtIso = allDelivered
    ? addDaysToIsoTimestamp(deliveredAtIso, invoice.paymentTermDays ?? 0)
    : invoice.dueAt;

  const updatedInvoice: SalesInvoice = {
    ...invoice,
    items: updatedItems,
    status: allDelivered ? 'COMPLETED' : 'PENDING_DELIVERY',
    actualDeliveryDate: allDelivered ? deliveryDate : invoice.actualDeliveryDate,
    actualDeliveryTime: allDelivered ? deliveryTime : invoice.actualDeliveryTime,
    deliveredAt: allDelivered ? deliveredAtIso : invoice.deliveredAt,
    dueAt: dueAtIso,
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
 * Admin confirms cash collection ("تایید وصول نقدینگی") for a Sales Invoice.
 */
export function confirmInvoiceCashCollected(
  state: AppState,
  params: {
    invoiceId: string;
    user: User;
    collectedAt?: string;
  },
): { nextState: AppState; invoice: SalesInvoice } {
  if (params.user.role !== 'ADMIN') {
    throw new Error('فقط مدیر کل مجاز به تایید وصول نقدینگی فاکتورها است.');
  }
  const invoice = state.salesInvoices.find((inv) => inv.id === params.invoiceId);
  if (!invoice) {
    throw new Error('فاکتور مورد نظر یافت نشد.');
  }
  if (invoice.cashCollected) {
    return { nextState: state, invoice };
  }
  const updatedInvoice: SalesInvoice = {
    ...invoice,
    cashCollected: true,
    cashCollectedAt: params.collectedAt ?? new Date().toISOString(),
    cashCollectedByName: params.user.fullName,
  };
  return {
    nextState: {
      ...state,
      salesInvoices: state.salesInvoices.map((inv) =>
        inv.id === invoice.id ? updatedInvoice : inv,
      ),
    },
    invoice: updatedInvoice,
  };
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
    customerId: invoice.customerId,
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
  date: string; // YYYY-MM-DD
  warehouseId: string;
  warehouseName: string;
  customerName: string;
  productName: string;
  unit: string;
  expiryDate: string;
  quantity: number; // Paid qty (negative for RETURN)
  bonusQty: number; // Bonus qty (0 for RETURN)
  netUnpricedQty?: number;
  unitPurchasePrice: number;
  salePrice: number | null;
  totalCost: number; // Includes (paidQty + bonusQty) * purchasePrice for SALE
  totalRevenue: number | null; // Strictly paidQty * salePrice (bonus priced at 0)
  netProfit: number | null;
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
 * Calculates P&L from delivered Sales Invoices AND automatically deducts confirmed Customer Returns.
 * For bonus items: Revenue = paidQty * salePrice (bonus price = 0);
 * Cost = (paidQty + bonusQty) * unitPurchasePrice.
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

  const invoiceItemMap = new Map<string, SalesInvoiceItem>();
  for (const inv of state.salesInvoices) {
    for (const item of inv.items) {
      invoiceItemMap.set(`${inv.id}__${item.id}`, item);
    }
  }

  for (const inv of state.salesInvoices) {
    for (const item of inv.items) {
      if (!item.delivered) continue;
      const deliveredDate =
        item.actualDeliveryDate ||
        (item.deliveredAt ? item.deliveredAt.slice(0, 10) : inv.date);
      if (startDate && deliveredDate < startDate) continue;
      if (endDate && deliveredDate > endDate) continue;

      const isPendingPrice = item.salePrice === null;
      const confirmedReturnedQty = item.returnedQty ?? 0;
      const bonusQty = item.bonusQty ?? 0;
      const netUnpricedQty = Math.max(0, item.quantity - confirmedReturnedQty);
      const itemCost = item.unitPurchasePrice * (item.quantity + bonusQty);
      const itemRevenue = isPendingPrice ? null : item.salePrice! * item.quantity;
      const itemProfit = itemRevenue !== null ? itemRevenue - itemCost : null;

      if (isPendingPrice) {
        if (netUnpricedQty > 0) {
          pendingPriceCount += 1;
          pendingCostTotal += item.unitPurchasePrice * (netUnpricedQty + bonusQty);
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
        bonusQty,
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
        bonusQty: 0,
        unitPurchasePrice: rItem.unitPurchasePrice,
        salePrice: effectiveSalePrice,
        totalCost: isUnpriced ? 0 : -returnedCost,
        totalRevenue: isUnpriced ? null : -returnedRevenue!,
        netProfit: reversedProfit,
        isPendingPrice: isUnpriced,
      });
    }
  }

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
  bonusQty: number;
  unitSalePrice: number;
}

/**
 * Upgraded blind CustomerOrder submitted by MARKETER or ADMIN:
 * Carries customer directory details, payment term (days), requested delivery date & time window,
 * paid quantity, bonus quantity (price 0), and marketer-entered unit sale price.
 */
export function createCustomerOrder(
  state: AppState,
  params: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    paymentTermDays: number;
    requestedDeliveryDate: string;
    deliveryTimeWindow: string;
    date?: string;
    items: CustomerOrderCreateItemInput[];
    user: User;
  },
): { nextState: AppState; order: CustomerOrder } {
  if (!canUserAccessOrderEntry(params.user)) {
    throw new Error('شما مجاز به ثبت سفارش نیستید.');
  }
  const customerName = params.customerName.trim();
  const customerPhone = params.customerPhone.trim();
  const customerAddress = params.customerAddress.trim();
  if (!customerName) {
    throw new Error('انتخاب یا ثبت خریدار الزامی است.');
  }
  if (!Number.isInteger(params.paymentTermDays) || params.paymentTermDays < 0) {
    throw new Error('مهلت پرداخت (به روز) باید عدد صحیح غیرمنفی باشد.');
  }
  if (!params.requestedDeliveryDate.trim()) {
    throw new Error('تاریخ تحویل محصول الزامی است.');
  }
  if (!params.deliveryTimeWindow.trim()) {
    throw new Error('بازه زمانی تحویل الزامی است.');
  }
  if (params.items.length === 0) {
    throw new Error('حداقل یک محصول با تعداد و قیمت معتبر برای سفارش انتخاب کنید.');
  }

  const orderItems: CustomerOrderItem[] = params.items.map((entry, idx) => {
    const trimmedProduct = entry.productName.trim();
    if (!trimmedProduct) {
      throw new Error('نام محصول نامعتبر است.');
    }
    if (!Number.isInteger(entry.requestedQty) || entry.requestedQty <= 0) {
      throw new Error(`تعداد درخواستی برای ${trimmedProduct} باید عدد صحیح مثبت باشد.`);
    }
    if (!Number.isInteger(entry.bonusQty) || entry.bonusQty < 0) {
      throw new Error(`تعداد اشانتیون برای ${trimmedProduct} باید عدد صحیح غیرمنفی باشد.`);
    }
    if (!Number.isFinite(entry.unitSalePrice) || entry.unitSalePrice <= 0) {
      throw new Error(`قیمت فروش واحد (تومان) برای ${trimmedProduct} باید بزرگ‌تر از صفر باشد.`);
    }
    return {
      id: `ord-item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      productName: trimmedProduct,
      requestedQty: entry.requestedQty,
      bonusQty: entry.bonusQty,
      unitSalePrice: entry.unitSalePrice,
      status: 'PENDING',
    };
  });

  const order: CustomerOrder = {
    id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    orderNumber: `ORD-1405-${state.orderSeq}`,
    date: params.date ?? getTodayIsoDate(),
    customerId: params.customerId,
    customerName,
    customerPhone,
    customerAddress,
    paymentTermDays: params.paymentTermDays,
    requestedDeliveryDate: params.requestedDeliveryDate.trim(),
    deliveryTimeWindow: params.deliveryTimeWindow.trim(),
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
      rejectionReason: string;
    }
  | {
      orderItemId: string;
      decision: 'APPROVE';
      warehouseId: string;
      batchId: string;
      approvedQty?: number;
      approvedBonusQty?: number;
    };

/**
 * Admin reviews a PENDING_REVIEW Marketer Order in Central Cartable:
 * - Uses Marketer's pre-entered Sale Price (Admin only picks Warehouse + Batch).
 * - Validates (approvedQty + approvedBonusQty) <= selected batch available qty.
 * - Requires non-empty rejectionReason for every REJECTED item.
 * - Approved items -> grouped by warehouseId -> Sales Invoice(s) routed to target warehouse Cartable.
 * - Rejected items -> automatically routed back to Marketer's Cartable ("کارتابل بازاریاب").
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
  const reservedByBatch = new Map<string, number>();
  const approvedByWarehouse = new Map<
    string,
    Array<{
      orderItem: CustomerOrderItem;
      batch: ProductBatch;
      approvedQty: number;
      approvedBonusQty: number;
      unitSalePrice: number;
    }>
  >();
  const rejectedReasonMap = new Map<string, string>();

  for (const item of order.items) {
    const dec = decisionMap.get(item.id)!;
    if (dec.decision === 'REJECT') {
      const reason = (dec.rejectionReason ?? '').trim();
      if (!reason) {
        throw new Error(`لطفاً «دلیل رد درخواست» را برای «${item.productName}» وارد کنید.`);
      }
      rejectedReasonMap.set(item.id, reason);
      continue;
    }

    const batch = state.batches.find(
      (b) => b.id === dec.batchId && b.warehouseId === dec.warehouseId,
    );
    if (!batch) {
      throw new Error(`بچ انتخاب‌شده برای ${item.productName} در انبار مورد نظر یافت نشد.`);
    }
    if (batch.productName.toLowerCase() !== item.productName.toLowerCase()) {
      throw new Error(`بچ انتخاب‌شده با نام محصول ${item.productName} مطابقت ندارد.`);
    }

    const approvedQty = dec.approvedQty ?? item.requestedQty;
    const approvedBonusQty = dec.approvedBonusQty ?? item.bonusQty;
    if (!Number.isInteger(approvedQty) || approvedQty <= 0) {
      throw new Error(`تعداد تاییدشده برای ${item.productName} باید عدد صحیح بزرگ‌تر از صفر باشد.`);
    }
    if (!Number.isInteger(approvedBonusQty) || approvedBonusQty < 0) {
      throw new Error(`تعداد اشانتیون تاییدشده برای ${item.productName} نامعتبر است.`);
    }

    const available = getAvailableQty(batch, state.transferVouchers, state.salesInvoices);
    const alreadyAllocated = reservedByBatch.get(batch.id) ?? 0;
    const needed = approvedQty + approvedBonusQty;
    if (alreadyAllocated + needed > available) {
      throw new Error(
        `موجودی قابل خروج ${batch.productName} (${available}) کمتر از مجموع فروش و اشانتیون (${alreadyAllocated + needed}) است.`,
      );
    }
    reservedByBatch.set(batch.id, alreadyAllocated + needed);

    const bucket = approvedByWarehouse.get(dec.warehouseId) ?? [];
    bucket.push({
      orderItem: item,
      batch,
      approvedQty,
      approvedBonusQty,
      unitSalePrice: item.unitSalePrice,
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
      items: order.items.map((it) => ({
        ...it,
        status: 'REJECTED',
        rejectionReason: rejectedReasonMap.get(it.id),
        marketerResolved: false,
      })),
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
      approvedBonusQty: number;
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
        approvedBonusQty: entry.approvedBonusQty,
        unitSalePrice: entry.unitSalePrice,
      });

      return {
        id: `inv-item-${Date.now()}-${nextInvoiceSeq}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        sourceBatchId: entry.batch.id,
        productName: entry.batch.productName,
        unit: entry.batch.unit,
        expiryDate: entry.batch.expiryDate,
        quantity: entry.approvedQty,
        bonusQty: entry.approvedBonusQty,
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
      customerId: order.customerId,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      customerAddress: order.customerAddress,
      paymentTermDays: order.paymentTermDays,
      requestedDeliveryDate: order.requestedDeliveryDate,
      deliveryTimeWindow: order.deliveryTimeWindow,
      cashCollected: false,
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

  const hasRejections = rejectedReasonMap.size > 0;
  const processedOrder: CustomerOrder = {
    ...order,
    status: hasRejections ? 'PARTIALLY_REJECTED' : 'PROCESSED',
    reviewedAt: reviewDate,
    reviewedByName: params.user.fullName,
    generatedInvoiceIds: generatedInvoices.map((inv) => inv.id),
    items: order.items.map((it) => {
      const fulfilled = itemInvoiceLookup.get(it.id);
      if (!fulfilled) {
        return {
          ...it,
          status: 'REJECTED',
          rejectionReason: rejectedReasonMap.get(it.id),
          marketerResolved: false,
        };
      }
      return {
        ...it,
        status: 'APPROVED',
        fulfilledWarehouseId: fulfilled.warehouseId,
        fulfilledBatchId: fulfilled.batchId,
        fulfilledExpiryDate: fulfilled.expiryDate,
        approvedQty: fulfilled.approvedQty,
        approvedBonusQty: fulfilled.approvedBonusQty,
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
 * Marketer Cartable: returns rejected orders/items awaiting Marketer action (edit/resubmit or delete).
 */
export function getPendingRejectedOrdersForUser(
  state: AppState,
  user: User,
): CustomerOrder[] {
  if (!canUserAccessMarketerCartable(user)) return [];
  return state.customerOrders.filter((ord) => {
    if (ord.status !== 'REJECTED' && ord.status !== 'PARTIALLY_REJECTED') return false;
    if (user.role !== 'ADMIN' && ord.createdByUserId !== user.id) return false;
    return ord.items.some((it) => it.status === 'REJECTED' && !it.marketerResolved);
  });
}

export function getMarketerCartableBadgeCount(state: AppState, user: User): number {
  return getPendingRejectedOrdersForUser(state, user).length;
}

/**
 * Marketer deletes a rejected order (or dismisses its rejected items if partially approved).
 */
export function deleteRejectedOrder(
  state: AppState,
  params: { orderId: string; user: User },
): AppState {
  const order = state.customerOrders.find((o) => o.id === params.orderId);
  if (!order) {
    throw new Error('سفارش مورد نظر یافت نشد.');
  }
  if (params.user.role !== 'ADMIN' && order.createdByUserId !== params.user.id) {
    throw new Error('شما مجاز به حذف این سفارش نیستید.');
  }
  if (order.status === 'REJECTED') {
    return {
      ...state,
      customerOrders: state.customerOrders.filter((o) => o.id !== order.id),
    };
  }
  if (order.status === 'PARTIALLY_REJECTED') {
    return {
      ...state,
      customerOrders: state.customerOrders.map((o) =>
        o.id !== order.id
          ? o
          : {
              ...o,
              status: 'PROCESSED',
              items: o.items.map((it) =>
                it.status === 'REJECTED' ? { ...it, marketerResolved: true } : it,
              ),
            },
      ),
    };
  }
  throw new Error('فقط سفارش‌های ردشده قابل حذف از کارتابل بازاریاب هستند.');
}

export interface ResubmitOrderItemEdit {
  itemId: string;
  requestedQty: number;
  bonusQty: number;
  unitSalePrice: number;
}

/**
 * Marketer edits rejected items & delivery/payment terms and resubmits back to Admin's Cartable.
 */
export function resubmitRejectedOrder(
  state: AppState,
  params: {
    orderId: string;
    paymentTermDays: number;
    requestedDeliveryDate: string;
    deliveryTimeWindow: string;
    items: ResubmitOrderItemEdit[];
    user: User;
  },
): { nextState: AppState; order: CustomerOrder } {
  const order = state.customerOrders.find((o) => o.id === params.orderId);
  if (!order) {
    throw new Error('سفارش مورد نظر یافت نشد.');
  }
  if (params.user.role !== 'ADMIN' && order.createdByUserId !== params.user.id) {
    throw new Error('شما مجاز به اصلاح و ارسال مجدد این سفارش نیستید.');
  }
  if (order.status !== 'REJECTED' && order.status !== 'PARTIALLY_REJECTED') {
    throw new Error('این سفارش در وضعیت ردشده قرار ندارد.');
  }
  if (!Number.isInteger(params.paymentTermDays) || params.paymentTermDays < 0) {
    throw new Error('مهلت پرداخت (به روز) باید عدد صحیح غیرمنفی باشد.');
  }
  if (!params.requestedDeliveryDate.trim() || !params.deliveryTimeWindow.trim()) {
    throw new Error('تاریخ و بازه زمانی تحویل الزامی است.');
  }
  if (params.items.length === 0) {
    throw new Error('حداقل یک قلم کالا برای ارسال مجدد الزامی است.');
  }

  const editMap = new Map(params.items.map((e) => [e.itemId, e]));
  const rejectedItems = order.items.filter(
    (it) => it.status === 'REJECTED' && !it.marketerResolved,
  );
  const editedItems: CustomerOrderItem[] = [];

  for (const oldItem of rejectedItems) {
    const edit = editMap.get(oldItem.id);
    if (!edit) continue;
    if (!Number.isInteger(edit.requestedQty) || edit.requestedQty <= 0) {
      throw new Error(`تعداد اصلاح‌شده برای ${oldItem.productName} باید عدد صحیح مثبت باشد.`);
    }
    if (!Number.isInteger(edit.bonusQty) || edit.bonusQty < 0) {
      throw new Error(`تعداد اشانتیون اصلاح‌شده برای ${oldItem.productName} نامعتبر است.`);
    }
    if (!Number.isFinite(edit.unitSalePrice) || edit.unitSalePrice <= 0) {
      throw new Error(`قیمت فروش اصلاح‌شده برای ${oldItem.productName} باید بزرگ‌تر از صفر باشد.`);
    }
    editedItems.push({
      id: `ord-item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productName: oldItem.productName,
      requestedQty: edit.requestedQty,
      bonusQty: edit.bonusQty,
      unitSalePrice: edit.unitSalePrice,
      status: 'PENDING',
    });
  }

  if (editedItems.length === 0) {
    throw new Error('هیچ قلم ردشده‌ای برای اصلاح یافت نشد.');
  }

  // Full rejection -> reset same order back to PENDING_REVIEW
  if (order.status === 'REJECTED') {
    const resubmitted: CustomerOrder = {
      ...order,
      date: getTodayIsoDate(),
      paymentTermDays: params.paymentTermDays,
      requestedDeliveryDate: params.requestedDeliveryDate.trim(),
      deliveryTimeWindow: params.deliveryTimeWindow.trim(),
      items: editedItems,
      status: 'PENDING_REVIEW',
      reviewedAt: undefined,
      reviewedByName: undefined,
    };
    return {
      nextState: {
        ...state,
        customerOrders: state.customerOrders.map((o) =>
          o.id === order.id ? resubmitted : o,
        ),
      },
      order: resubmitted,
    };
  }

  // Partial rejection -> preserve original approved items & invoices, spawn new PENDING_REVIEW order for edited rejected items
  const newOrder: CustomerOrder = {
    id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    orderNumber: `ORD-1405-${state.orderSeq}`,
    date: getTodayIsoDate(),
    customerId: order.customerId,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerAddress: order.customerAddress,
    paymentTermDays: params.paymentTermDays,
    requestedDeliveryDate: params.requestedDeliveryDate.trim(),
    deliveryTimeWindow: params.deliveryTimeWindow.trim(),
    items: editedItems,
    status: 'PENDING_REVIEW',
    createdByUserId: order.createdByUserId,
    createdByName: order.createdByName,
    createdByRole: order.createdByRole,
    createdAt: new Date().toISOString(),
  };

  const resolvedOriginal: CustomerOrder = {
    ...order,
    status: 'PROCESSED',
    items: order.items.map((it) =>
      it.status === 'REJECTED' ? { ...it, marketerResolved: true } : it,
    ),
  };

  return {
    nextState: {
      ...state,
      orderSeq: state.orderSeq + 1,
      customerOrders: [
        newOrder,
        ...state.customerOrders.map((o) => (o.id === order.id ? resolvedOriginal : o)),
      ],
    },
    order: newOrder,
  };
}

/**
 * Checks & Documents Module ("کارتابل چک و اسناد")
 */
export function createCheckDoc(
  state: AppState,
  params: {
    type: CheckDocType;
    description: string;
    documentNumber?: string;
    docDate?: string;
    amount?: number | null;
    destinationWarehouseId: string;
    sentDate: string;
    user: User;
  },
): { nextState: AppState; doc: CheckDocRecord } {
  const description = params.description.trim();
  if (!description) {
    throw new Error('شرح سند یا چک الزامی است.');
  }
  const destWh = state.warehouses.find((w) => w.id === params.destinationWarehouseId);
  if (!destWh) {
    throw new Error('محل ارسال معتبر نیست.');
  }
  const sentDate = params.sentDate.trim();
  if (!sentDate) {
    throw new Error('تاریخ ارسال الزامی است.');
  }
  let normalizedAmount: number | null = null;
  if (params.amount !== undefined && params.amount !== null) {
    if (!Number.isFinite(params.amount) || params.amount < 0) {
      throw new Error('مبلغ سند نامعتبر است.');
    }
    normalizedAmount = params.amount;
  }

  const doc: CheckDocRecord = {
    id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: params.type,
    description,
    documentNumber: params.documentNumber?.trim() || undefined,
    docDate: params.docDate?.trim() || undefined,
    amount: normalizedAmount,
    destinationWarehouseId: params.destinationWarehouseId,
    sentDate,
    senderUserId: params.user.id,
    senderName: params.user.fullName,
    senderRole: params.user.role,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
  };

  return {
    nextState: {
      ...state,
      checksDocs: [doc, ...state.checksDocs],
    },
    doc,
  };
}

export function confirmCheckDocReceipt(
  state: AppState,
  params: { docId: string; user: User; receivedAt?: string },
): { nextState: AppState; doc: CheckDocRecord } {
  if (params.user.role !== 'ADMIN') {
    throw new Error('فقط مدیر کل مجاز به تایید وصول چک و اسناد است.');
  }
  const doc = state.checksDocs.find((d) => d.id === params.docId);
  if (!doc) {
    throw new Error('سند یا چک مورد نظر یافت نشد.');
  }
  if (doc.status === 'RECEIVED') {
    return { nextState: state, doc };
  }

  const updated: CheckDocRecord = {
    ...doc,
    status: 'RECEIVED',
    receivedAt: params.receivedAt ?? getTodayIsoDate(),
    receivedByName: params.user.fullName,
  };

  return {
    nextState: {
      ...state,
      checksDocs: state.checksDocs.map((d) => (d.id === doc.id ? updated : d)),
    },
    doc: updated,
  };
}

export type CustomerAccountStatus = 'DEBTOR' | 'SETTLED' | 'CREDITOR';

export interface CustomerReportRow {
  customerId: string;
  name: string;
  phone: string;
  address: string;
  issuedInvoicesCount: number;
  deliveredInvoicesCount: number;
  returnedDocsCount: number;
  returnedUnitsCount: number;
  totalBilled: number;
  totalPaid: number;
  totalReturnCredit: number;
  /** > 0 = بدهکار (Customer owes us), 0 = تسویه, < 0 = بستانکار (We owe customer credit) */
  netDebtBalance: number;
  accountStatus: CustomerAccountStatus;
  totalNetProfit: number;
  invoices: SalesInvoice[];
  returns: CustomerReturnDocument[];
}

export function buildCustomerReports(
  state: AppState,
  filters?: {
    warehouseId?: string;
    startDate?: string;
    endDate?: string;
  },
): CustomerReportRow[] {
  const whFilter = filters?.warehouseId || '';
  const start = filters?.startDate || '';
  const end = filters?.endDate || '';

  // Seed map from persisted Customer Directory so every registered customer appears even with 0 invoices
  const map = new Map<
    string,
    {
      customerId: string;
      name: string;
      phone: string;
      address: string;
      invoices: SalesInvoice[];
      returns: CustomerReturnDocument[];
    }
  >();

  for (const cust of state.customers) {
    map.set(cust.id, {
      customerId: cust.id,
      name: cust.name,
      phone: cust.phone,
      address: cust.address,
      invoices: [],
      returns: [],
    });
  }

  const findOrCreateBucket = (
    customerId: string | undefined,
    customerName: string,
    phone?: string,
    address?: string,
  ) => {
    if (customerId && map.has(customerId)) {
      return map.get(customerId)!;
    }
    const byName = Array.from(map.values()).find(
      (entry) => entry.name.toLowerCase() === customerName.trim().toLowerCase(),
    );
    if (byName) return byName;

    const syntheticId = customerId || `adhoc-${customerName.trim().toLowerCase()}`;
    const created = {
      customerId: syntheticId,
      name: customerName.trim(),
      phone: phone?.trim() || '—',
      address: address?.trim() || '—',
      invoices: [],
      returns: [],
    };
    map.set(syntheticId, created);
    return created;
  };

  for (const inv of state.salesInvoices) {
    if (whFilter && inv.sourceWarehouseId !== whFilter) continue;
    const refDate = inv.actualDeliveryDate || inv.date;
    if (start && refDate < start) continue;
    if (end && refDate > end) continue;
    const bucket = findOrCreateBucket(
      inv.customerId,
      inv.customerName,
      inv.customerPhone,
      inv.customerAddress,
    );
    bucket.invoices.push(inv);
  }

  for (const ret of state.customerReturns) {
    if (whFilter && ret.receivingWarehouseId !== whFilter) continue;
    if (start && ret.date < start) continue;
    if (end && ret.date > end) continue;
    const bucket = findOrCreateBucket(ret.customerId, ret.customerName);
    bucket.returns.push(ret);
  }

  const invoiceItemLookup = new Map<string, SalesInvoiceItem>();
  for (const inv of state.salesInvoices) {
    for (const item of inv.items) {
      invoiceItemLookup.set(`${inv.id}__${item.id}`, item);
    }
  }

  const results: CustomerReportRow[] = [];

  for (const bucket of map.values()) {
    const issuedInvoicesCount = bucket.invoices.length;
    const deliveredInvoices = bucket.invoices.filter((i) => i.status === 'COMPLETED');
    const deliveredInvoicesCount = deliveredInvoices.length;

    let totalBilled = 0;
    let totalPaid = 0;
    let totalRevenue = 0;
    let totalCost = 0;

    for (const inv of deliveredInvoices) {
      let invBilled = 0;
      for (const item of inv.items) {
        if (!item.delivered) continue;
        const bonusQty = item.bonusQty ?? 0;
        if (item.salePrice !== null) {
          const lineRev = item.quantity * item.salePrice;
          invBilled += lineRev;
          totalRevenue += lineRev;
          totalCost += (item.quantity + bonusQty) * item.unitPurchasePrice;
        }
      }
      totalBilled += invBilled;
      if (inv.cashCollected) {
        totalPaid += invBilled;
      }
    }

    let returnedDocsCount = 0;
    let returnedUnitsCount = 0;
    let totalReturnCredit = 0;

    for (const ret of bucket.returns) {
      const confirmedItems = ret.items.filter((it) => it.confirmed);
      if (confirmedItems.length > 0) {
        returnedDocsCount += 1;
      }
      for (const rItem of confirmedItems) {
        returnedUnitsCount += rItem.quantity;
        const liveItem = invoiceItemLookup.get(
          `${ret.originalInvoiceId}__${rItem.originalInvoiceItemId}`,
        );
        const effPrice =
          liveItem !== undefined ? liveItem.salePrice : rItem.originalSalePrice;
        if (effPrice !== null) {
          const credit = rItem.quantity * effPrice;
          totalReturnCredit += credit;
          totalRevenue -= credit;
          totalCost -= rItem.quantity * rItem.unitPurchasePrice;
        }
      }
    }

    const netDebtBalance = totalBilled - totalPaid - totalReturnCredit;
    const accountStatus: CustomerAccountStatus =
      netDebtBalance > 0
        ? 'DEBTOR'
        : netDebtBalance < 0
          ? 'CREDITOR'
          : 'SETTLED';

    results.push({
      customerId: bucket.customerId,
      name: bucket.name,
      phone: bucket.phone,
      address: bucket.address,
      issuedInvoicesCount,
      deliveredInvoicesCount,
      returnedDocsCount,
      returnedUnitsCount,
      totalBilled,
      totalPaid,
      totalReturnCredit,
      netDebtBalance,
      accountStatus,
      totalNetProfit: totalRevenue - totalCost,
      invoices: [...bucket.invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      returns: [...bucket.returns].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    });
  }

  results.sort((a, b) => b.netDebtBalance - a.netDebtBalance || a.name.localeCompare(b.name, 'fa'));
  return results;
}

export interface CartableSubTabCounts {
  orders: number;
  invoices: number;
  transfers: number;
  returns: number;
  checks: number;
  total: number;
}

/**
 * Categorized Cartable unread/alert badge counts per sub-tab.
 * - Central Warehouse (Admin):
 *   1) orders: PENDING_REVIEW marketer orders
 *   2) invoices: Central PENDING_DELIVERY + ALL unpaid (!cashCollected) invoices (deduplicated)
 *   3) transfers: incoming PENDING transfers to Central
 *   4) returns: incoming PENDING returns to Central
 *   5) checks: ALL PENDING checks/documents awaiting Admin receipt confirmation
 * - Branch Warehouse:
 *   1) invoices: PENDING_DELIVERY invoices from this branch
 *   2) transfers: incoming PENDING transfers to this branch
 *   3) returns: incoming PENDING returns to this branch
 *   4) checks: PENDING checks/documents addressed to this branch
 */
export function getCartableSubTabCounts(
  state: AppState,
  warehouseId: string,
): CartableSubTabCounts {
  const isCentral = state.warehouses.some((w) => w.id === warehouseId && w.isCentral);

  const transfers = state.transferVouchers.filter(
    (v) => v.destinationWarehouseId === warehouseId && v.status === 'PENDING',
  ).length;

  const returns = state.customerReturns.filter(
    (ret) => ret.receivingWarehouseId === warehouseId && ret.status === 'PENDING',
  ).length;

  if (isCentral) {
    const orders = state.customerOrders.filter((o) => o.status === 'PENDING_REVIEW').length;
    const invoices = state.salesInvoices.filter(
      (inv) =>
        (inv.sourceWarehouseId === warehouseId && inv.status === 'PENDING_DELIVERY') ||
        !inv.cashCollected,
    ).length;
    const checks = state.checksDocs.filter((d) => d.status === 'PENDING').length;
    return {
      orders,
      invoices,
      transfers,
      returns,
      checks,
      total: orders + invoices + transfers + returns + checks,
    };
  }

  const invoices = state.salesInvoices.filter(
    (inv) => inv.sourceWarehouseId === warehouseId && inv.status === 'PENDING_DELIVERY',
  ).length;
  const checks = state.checksDocs.filter(
    (d) => d.destinationWarehouseId === warehouseId && d.status === 'PENDING',
  ).length;

  return {
    orders: 0,
    invoices,
    transfers,
    returns,
    checks,
    total: invoices + transfers + returns + checks,
  };
}

export function getCartableBadgeCount(state: AppState, warehouseId: string): number {
  return getCartableSubTabCounts(state, warehouseId).total;
}

export function formatToman(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} تومان`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}
