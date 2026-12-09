import {
  formatShamsiDisplay,
  getCurrentShamsiYear,
  getTodayGregorianIso,
  getTodayShamsi,
  normalizeShamsiDate,
  parseShamsiString,
  shamsiAndTimeToIsoTimestamp,
} from '../utils/jalali';
import {
  STOCK_IN_SOURCE_LABELS,
  type AppState,
  type BatchHistoryEntry,
  type BatchReturnNote,
  type CheckDocRecord,
  type CheckDocType,
  type Customer,
  type CustomerOrder,
  type CustomerOrderItem,
  type CustomerReturnDocument,
  type CustomerReturnItem,
  type ProductBatch,
  type SalesInvoice,
  type SalesInvoiceItem,
  type StockInRecord,
  type StockInSource,
  type TransferVoucher,
  type User,
  type Warehouse,
} from './types';

export const LOW_STOCK_THRESHOLD = 5;
export const NEAR_EXPIRY_MONTHS = 6;

/** Returns today's Gregorian YYYY-MM-DD strictly for medicine expiry comparisons */
export function getTodayIsoDate(): string {
  return getTodayGregorianIso();
}

/** Returns today's canonical Shamsi YYYY/MM/DD for all application dates */
export function getTodayShamsiDate(): string {
  return getTodayShamsi();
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

export function formatWarehouseColumnHeader(wh: Warehouse): string {
  if (wh.columnHeader && wh.columnHeader.trim()) return wh.columnHeader;
  return wh.name.startsWith('انبار ')
    ? wh.name.replace(/^انبار\s+/, 'موجودی ')
    : `موجودی ${wh.name}`;
}

/** Normalizes a Latin uppercase prefix code (2-5 chars) */
export function normalizePrefixCode(raw: string, fallback = 'CU'): string {
  const cleaned = (raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function extractShamsiYear(shamsiDate?: string): number {
  const parsed = shamsiDate ? parseShamsiString(shamsiDate) : null;
  return parsed ? parsed.jy : getCurrentShamsiYear();
}

export function padSeq4(seq: number): string {
  return String(Math.max(1, Math.floor(seq))).padStart(4, '0');
}

export function formatTransferDocNumber(
  sourceWarehouseCode: string,
  seq: number,
  shamsiDate?: string,
): string {
  const prefix = normalizePrefixCode(sourceWarehouseCode, 'WH');
  const yr = extractShamsiYear(shamsiDate);
  return `${prefix}-${yr}-${padSeq4(seq)}`;
}

export function formatInvoiceDocNumber(
  customerShortCode: string | undefined,
  seq: number,
  shamsiDate?: string,
): string {
  const prefix = normalizePrefixCode(customerShortCode || '', 'CU');
  const yr = extractShamsiYear(shamsiDate);
  return `${prefix}-${yr}-${padSeq4(seq)}`;
}

export function formatReturnDocNumber(seq: number, shamsiDate?: string): string {
  const yr = extractShamsiYear(shamsiDate);
  return `RET-${yr}-${padSeq4(seq)}`;
}

export function formatOrderDocNumber(seq: number, shamsiDate?: string): string {
  const yr = extractShamsiYear(shamsiDate);
  return `ORD-${yr}-${padSeq4(seq)}`;
}

function normalizeAppDate(dateStr?: string): string {
  if (!dateStr || !dateStr.trim()) return getTodayShamsi();
  return formatShamsiDisplay(dateStr);
}

/**
 * Finds the exact batch in state.batches by sourceBatchId, with deterministic fallback
 * to (warehouseId, productName, expiryDate) so inventory deduction NEVER silently misses.
 */
function findBatchIndexForItem(
  batches: ProductBatch[],
  sourceBatchId: string,
  warehouseId: string,
  productName: string,
  expiryDate: string,
): number {
  const byId = batches.findIndex((b) => b.id === sourceBatchId);
  if (byId >= 0) return byId;

  const exactFallback = batches.findIndex(
    (b) =>
      b.warehouseId === warehouseId &&
      b.productName.toLowerCase() === productName.toLowerCase() &&
      b.expiryDate === expiryDate,
  );
  if (exactFallback >= 0) return exactFallback;

  return batches.findIndex(
    (b) =>
      b.warehouseId === warehouseId &&
      b.productName.toLowerCase() === productName.toLowerCase(),
  );
}

export type ExpiryStatus = 'EXPIRED' | 'NEAR_EXPIRY' | 'NORMAL';

/**
 * Safely parses both YYYY-MM and YYYY-MM-DD Gregorian expiry dates without ever returning NaN.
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
  referenceDate: string = getTodayGregorianIso(),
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
 * Builds a deterministic ISO timestamp from a Shamsi (YYYY/MM/DD) or Gregorian (YYYY-MM-DD) date and HH:mm time.
 */
export function buildDeliveryTimestampIso(dateStr: string, timeStr: string): string {
  return shamsiAndTimeToIsoTimestamp(dateStr, timeStr || getCurrentTimeHHMM());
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

// ============================================================================
// GLOBAL MASTER-LIST MANAGEMENT (ADD / RENAME / SAFE DELETE)
// ============================================================================

export function addProductToCatalog(
  state: AppState,
  productName: string,
): { nextState: AppState; product: string } {
  const trimmed = productName.trim();
  if (!trimmed) {
    throw new Error('نام محصول نمی‌تواند خالی باشد.');
  }
  const existing = state.productCatalog.find(
    (p) => p.toLowerCase() === trimmed.toLowerCase(),
  );
  if (existing) {
    return { nextState: state, product: existing };
  }
  return {
    nextState: {
      ...state,
      productCatalog: [...state.productCatalog, trimmed],
    },
    product: trimmed,
  };
}

export function renameProductInState(
  state: AppState,
  oldName: string,
  newName: string,
): { nextState: AppState; product: string } {
  const trimmedNew = newName.trim();
  if (!trimmedNew) {
    throw new Error('نام جدید محصول نمی‌تواند خالی باشد.');
  }
  if (oldName.toLowerCase() === trimmedNew.toLowerCase()) {
    return {
      nextState: {
        ...state,
        productCatalog: state.productCatalog.map((p) => (p === oldName ? trimmedNew : p)),
      },
      product: trimmedNew,
    };
  }
  if (state.productCatalog.some((p) => p.toLowerCase() === trimmedNew.toLowerCase())) {
    throw new Error('محصولی با این نام از قبل در کاتالوگ وجود دارد.');
  }
  const match = (s: string) => s.toLowerCase() === oldName.toLowerCase();
  return {
    nextState: {
      ...state,
      productCatalog: state.productCatalog.map((p) => (match(p) ? trimmedNew : p)),
      batches: state.batches.map((b) =>
        match(b.productName) ? { ...b, productName: trimmedNew } : b,
      ),
      stockInRecords: state.stockInRecords.map((r) =>
        match(r.productName) ? { ...r, productName: trimmedNew } : r,
      ),
      transferVouchers: state.transferVouchers.map((v) => ({
        ...v,
        items: v.items.map((it) =>
          match(it.productName) ? { ...it, productName: trimmedNew } : it,
        ),
      })),
      salesInvoices: state.salesInvoices.map((inv) => ({
        ...inv,
        items: inv.items.map((it) =>
          match(it.productName) ? { ...it, productName: trimmedNew } : it,
        ),
      })),
      customerReturns: state.customerReturns.map((ret) => ({
        ...ret,
        items: ret.items.map((it) =>
          match(it.productName) ? { ...it, productName: trimmedNew } : it,
        ),
      })),
      customerOrders: state.customerOrders.map((ord) => ({
        ...ord,
        items: ord.items.map((it) =>
          match(it.productName) ? { ...it, productName: trimmedNew } : it,
        ),
      })),
    },
    product: trimmedNew,
  };
}

export function deleteProductFromState(
  state: AppState,
  productName: string,
): AppState {
  const match = (s: string) => s.toLowerCase() === productName.toLowerCase();
  const hasStock = state.batches.some((b) => match(b.productName) && b.quantity > 0);
  if (hasStock) {
    throw new Error(
      `امکان حذف «${productName}» وجود ندارد زیرا در انبارها دارای موجودی فعال است.`,
    );
  }
  const hasInvoices = state.salesInvoices.some((inv) =>
    inv.items.some((it) => match(it.productName)),
  );
  const hasTransfers = state.transferVouchers.some((v) =>
    v.items.some((it) => match(it.productName)),
  );
  const hasOrders = state.customerOrders.some((o) =>
    o.items.some((it) => match(it.productName)),
  );
  if (hasInvoices || hasTransfers || hasOrders) {
    throw new Error(
      `امکان حذف «${productName}» وجود ندارد زیرا در اسناد، فاکتورها یا سفارش‌ها استفاده شده است.`,
    );
  }
  return {
    ...state,
    productCatalog: state.productCatalog.filter((p) => !match(p)),
    batches: state.batches.filter((b) => !match(b.productName)),
  };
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

export function renameSupplierInState(
  state: AppState,
  oldName: string,
  newName: string,
): { nextState: AppState; supplier: string } {
  const trimmed = newName.trim();
  if (!trimmed) throw new Error('نام جدید فروشنده نمی‌تواند خالی باشد.');
  if (
    oldName.toLowerCase() !== trimmed.toLowerCase() &&
    state.suppliers.some((s) => s.toLowerCase() === trimmed.toLowerCase())
  ) {
    throw new Error('فروشنده‌ای با این نام از قبل وجود دارد.');
  }
  return {
    nextState: {
      ...state,
      suppliers: state.suppliers.map((s) => (s === oldName ? trimmed : s)),
    },
    supplier: trimmed,
  };
}

export function deleteSupplierFromState(state: AppState, supplierName: string): AppState {
  return {
    ...state,
    suppliers: state.suppliers.filter((s) => s !== supplierName),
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

export function renameReturnReasonInState(
  state: AppState,
  oldReason: string,
  newReason: string,
): { nextState: AppState; reason: string } {
  const trimmed = newReason.trim();
  if (!trimmed) throw new Error('متن جدید دلیل عودت نمی‌تواند خالی باشد.');
  if (
    oldReason.toLowerCase() !== trimmed.toLowerCase() &&
    state.returnReasons.some((r) => r.toLowerCase() === trimmed.toLowerCase())
  ) {
    throw new Error('این دلیل عودت از قبل وجود دارد.');
  }
  return {
    nextState: {
      ...state,
      returnReasons: state.returnReasons.map((r) => (r === oldReason ? trimmed : r)),
    },
    reason: trimmed,
  };
}

export function deleteReturnReasonFromState(state: AppState, reason: string): AppState {
  return {
    ...state,
    returnReasons: state.returnReasons.filter((r) => r !== reason),
  };
}

export function addUnitToState(
  state: AppState,
  unit: string,
): { nextState: AppState; unit: string } {
  const trimmed = unit.trim();
  if (!trimmed) {
    throw new Error('نام واحد اندازه‌گیری نمی‌تواند خالی باشد.');
  }
  const currentUnits = state.units ?? ['عدد'];
  const existing = currentUnits.find((u) => u.toLowerCase() === trimmed.toLowerCase());
  if (existing) {
    return { nextState: state, unit: existing };
  }
  return {
    nextState: {
      ...state,
      units: [...currentUnits, trimmed],
    },
    unit: trimmed,
  };
}

export function renameUnitInState(
  state: AppState,
  oldUnit: string,
  newUnit: string,
): { nextState: AppState; unit: string } {
  const trimmed = newUnit.trim();
  if (!trimmed) throw new Error('نام جدید واحد نمی‌تواند خالی باشد.');
  const currentUnits = state.units ?? ['عدد'];
  if (
    oldUnit.toLowerCase() !== trimmed.toLowerCase() &&
    currentUnits.some((u) => u.toLowerCase() === trimmed.toLowerCase())
  ) {
    throw new Error('این واحد از قبل در لیست وجود دارد.');
  }
  return {
    nextState: {
      ...state,
      units: currentUnits.map((u) => (u === oldUnit ? trimmed : u)),
    },
    unit: trimmed,
  };
}

export function deleteUnitFromState(state: AppState, unit: string): AppState {
  const currentUnits = state.units ?? ['عدد'];
  if (currentUnits.length <= 1) {
    throw new Error('حداقل یک واحد اندازه‌گیری باید در سیستم باقی بماند.');
  }
  return {
    ...state,
    units: currentUnits.filter((u) => u !== unit),
  };
}

export function addCustomerToState(
  state: AppState,
  params: { name: string; shortCode: string; phone: string; address: string },
): { nextState: AppState; customer: Customer } {
  const name = params.name.trim();
  const rawShortCode = (params.shortCode ?? '').trim().toUpperCase();
  const phone = params.phone.trim();
  const address = params.address.trim();

  if (!name) {
    throw new Error('نام خریدار / کلینیک / پزشک الزامی است.');
  }
  if (!/^[A-Z0-9]{2,5}$/.test(rawShortCode)) {
    throw new Error(
      'کد اختصاری خریدار (لاتین) الزامی است و باید ۲ تا ۵ حرف یا عدد انگلیسی باشد (مثلاً AR یا MK).',
    );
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
    shortCode: rawShortCode,
    phone,
    address,
    createdAt: getTodayShamsi(),
  };

  return {
    nextState: {
      ...state,
      customers: [customer, ...state.customers],
    },
    customer,
  };
}

export function updateCustomerInState(
  state: AppState,
  params: { id: string; name: string; shortCode: string; phone: string; address: string },
): { nextState: AppState; customer: Customer } {
  const target = state.customers.find((c) => c.id === params.id);
  if (!target) {
    throw new Error('خریدار مورد نظر یافت نشد.');
  }
  const name = params.name.trim();
  const rawShortCode = (params.shortCode ?? '').trim().toUpperCase();
  const phone = params.phone.trim();
  const address = params.address.trim();

  if (!name) throw new Error('نام خریدار الزامی است.');
  if (!/^[A-Z0-9]{2,5}$/.test(rawShortCode)) {
    throw new Error('کد اختصاری خریدار باید ۲ تا ۵ حرف یا عدد لاتین باشد.');
  }
  if (!phone) throw new Error('شماره تلفن خریدار الزامی است.');
  if (!address) throw new Error('آدرس خریدار الزامی است.');

  const updated: Customer = {
    ...target,
    name,
    shortCode: rawShortCode,
    phone,
    address,
  };

  return {
    nextState: {
      ...state,
      customers: state.customers.map((c) => (c.id === params.id ? updated : c)),
      salesInvoices: state.salesInvoices.map((inv) =>
        inv.customerId === params.id
          ? {
              ...inv,
              customerName: name,
              customerShortCode: rawShortCode,
              customerPhone: phone,
              customerAddress: address,
            }
          : inv,
      ),
      customerOrders: state.customerOrders.map((ord) =>
        ord.customerId === params.id
          ? {
              ...ord,
              customerName: name,
              customerShortCode: rawShortCode,
              customerPhone: phone,
              customerAddress: address,
            }
          : ord,
      ),
    },
    customer: updated,
  };
}

export function deleteCustomerFromState(state: AppState, customerId: string): AppState {
  const target = state.customers.find((c) => c.id === customerId);
  if (!target) {
    throw new Error('خریدار مورد نظر یافت نشد.');
  }
  const usedInInvoices = state.salesInvoices.some(
    (inv) =>
      inv.customerId === customerId ||
      inv.customerName.toLowerCase() === target.name.toLowerCase(),
  );
  const usedInOrders = state.customerOrders.some(
    (ord) =>
      ord.customerId === customerId ||
      ord.customerName.toLowerCase() === target.name.toLowerCase(),
  );
  const usedInReturns = state.customerReturns.some(
    (ret) =>
      ret.customerId === customerId ||
      ret.customerName.toLowerCase() === target.name.toLowerCase(),
  );
  if (usedInInvoices || usedInOrders || usedInReturns) {
    throw new Error(
      `امکان حذف «${target.name}» وجود ندارد زیرا برای این خریدار فاکتور، سفارش یا سند عودت ثبت شده است.`,
    );
  }
  return {
    ...state,
    customers: state.customers.filter((c) => c.id !== customerId),
  };
}

// ============================================================================
// FLOW 1: STOCK-IN FROM SUPPLIER (Updates totalIn, quantity, history[])
// ============================================================================

export interface StockInInput {
  warehouseId: string;
  entryDate: string; // Shamsi YYYY/MM/DD
  source: StockInSource;
  supplierName?: string;
  productName: string;
  quantity: number;
  unit: string;
  expiryDate: string; // STRICTLY Gregorian YYYY-MM or YYYY-MM-DD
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
    throw new Error('فرمت تاریخ انقضا (میلادی) باید YYYY-MM یا YYYY-MM-DD باشد.');
  }

  const entryDate = normalizeAppDate(input.entryDate);
  let workingState = state;
  let normalizedSupplier: string | undefined = undefined;
  if (input.source === 'OTHER_SELLERS' && input.supplierName?.trim()) {
    const supRes = addSupplierToState(workingState, input.supplierName);
    workingState = supRes.nextState;
    normalizedSupplier = supRes.supplier;
  }

  const unitStr = (input.unit || 'عدد').trim();
  const unitRes = addUnitToState(workingState, unitStr);
  workingState = unitRes.nextState;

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

  const counterparty =
    normalizedSupplier || STOCK_IN_SOURCE_LABELS[input.source] || 'تامین‌کننده';
  const nowIso = new Date().toISOString();

  let nextBatches: ProductBatch[];
  let resultingBatch: ProductBatch;

  if (existingIndex >= 0) {
    const prev = workingState.batches[existingIndex];
    const nextTotalIn = prev.totalIn + input.quantity;
    const nextQty = Math.max(0, nextTotalIn - prev.totalOut);
    const historyEntry: BatchHistoryEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: entryDate,
      eventType: 'STOCK_IN',
      counterparty: `ورود از ${counterparty}`,
      inQty: input.quantity,
      outQty: 0,
      documentNumber: '—',
      balanceAfter: nextQty,
      note: `ثبت توسط ${input.user.fullName}`,
      createdAt: nowIso,
    };
    resultingBatch = {
      ...prev,
      totalIn: nextTotalIn,
      quantity: nextQty,
      unit: unitRes.unit || prev.unit,
      purchasePrice: normalizedPrice !== null ? normalizedPrice : prev.purchasePrice,
      updatedAt: entryDate,
      history: [...(prev.history ?? []), historyEntry],
    };
    nextBatches = workingState.batches.map((b, idx) =>
      idx === existingIndex ? resultingBatch : b,
    );
  } else {
    const historyEntry: BatchHistoryEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: entryDate,
      eventType: 'STOCK_IN',
      counterparty: `ورود از ${counterparty}`,
      inQty: input.quantity,
      outQty: 0,
      documentNumber: '—',
      balanceAfter: input.quantity,
      note: `ثبت توسط ${input.user.fullName}`,
      createdAt: nowIso,
    };
    resultingBatch = {
      id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      warehouseId: input.warehouseId,
      productName: trimmedName,
      totalIn: input.quantity,
      totalOut: 0,
      quantity: input.quantity,
      unit: unitRes.unit || 'عدد',
      expiryDate: trimmedExpiry,
      purchasePrice: normalizedPrice !== null ? normalizedPrice : fallbackCost,
      updatedAt: entryDate,
      history: [historyEntry],
    };
    nextBatches = [...workingState.batches, resultingBatch];
  }

  const record: StockInRecord = {
    id: `sin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    warehouseId: input.warehouseId,
    entryDate,
    source: input.source,
    supplierName: normalizedSupplier,
    counterpartyName: counterparty,
    productName: trimmedName,
    quantity: input.quantity,
    unit: resultingBatch.unit,
    expiryDate: trimmedExpiry,
    purchasePrice: normalizedPrice,
    createdByUserId: input.user.id,
    createdByName: input.user.fullName,
    createdAt: nowIso,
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

// ============================================================================
// FLOW 2: INTER-WAREHOUSE TRANSFER (Prefixed {WH_CODE}-{YEAR}-{0001})
// ============================================================================

export interface TransferCreateItemInput {
  sourceBatchId: string;
  quantity: number;
}

export function createTransferVoucher(
  state: AppState,
  params: {
    sourceWarehouseId: string;
    destinationWarehouseId: string;
    date: string; // Shamsi YYYY/MM/DD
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

  const srcWh = state.warehouses.find((w) => w.id === params.sourceWarehouseId);
  if (!srcWh) {
    throw new Error('انبار مبدا یافت نشد.');
  }

  const voucherDate = normalizeAppDate(params.date);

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
    documentNumber: formatTransferDocNumber(srcWh.code, state.voucherSeq, voucherDate),
    date: voucherDate,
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
  const srcWh = state.warehouses.find((w) => w.id === voucher.sourceWarehouseId);

  const item = voucher.items.find((i) => i.id === params.itemId);
  if (!item) {
    throw new Error('ردیف کالا در حواله یافت نشد.');
  }
  if (item.confirmed) {
    return { nextState: state, voucher };
  }

  const confirmedDate = normalizeAppDate(params.confirmedDate);
  const nowIso = new Date().toISOString();

  const nextBatches = [...state.batches];

  // 1) Deduct from Source Warehouse (increment totalOut, recompute quantity = totalIn - totalOut, log history)
  const srcIdx = findBatchIndexForItem(
    nextBatches,
    item.sourceBatchId,
    voucher.sourceWarehouseId,
    item.productName,
    item.expiryDate,
  );
  if (srcIdx >= 0) {
    const srcBatch = nextBatches[srcIdx];
    const nextTotalOut = srcBatch.totalOut + item.quantity;
    const nextQty = Math.max(0, srcBatch.totalIn - nextTotalOut);
    const outHistory: BatchHistoryEntry = {
      id: `hist-${Date.now()}-out-${Math.random().toString(36).slice(2, 6)}`,
      date: confirmedDate,
      eventType: 'TRANSFER_OUT',
      counterparty: `انتقال به ${destWh.name}`,
      inQty: 0,
      outQty: item.quantity,
      documentNumber: voucher.documentNumber,
      balanceAfter: nextQty,
      note: voucher.note || `تایید وصول توسط ${params.user.fullName}`,
      createdAt: nowIso,
    };
    nextBatches[srcIdx] = {
      ...srcBatch,
      totalOut: nextTotalOut,
      quantity: nextQty,
      updatedAt: confirmedDate,
      history: [...(srcBatch.history ?? []), outHistory],
    };
  }

  // 2) Add to Destination Warehouse (increment totalIn, recompute quantity = totalIn - totalOut, log history)
  const destIdx = nextBatches.findIndex(
    (b) =>
      b.warehouseId === voucher.destinationWarehouseId &&
      b.productName.toLowerCase() === item.productName.toLowerCase() &&
      b.expiryDate === item.expiryDate,
  );

  if (destIdx >= 0) {
    const destBatch = nextBatches[destIdx];
    const nextTotalIn = destBatch.totalIn + item.quantity;
    const nextQty = Math.max(0, nextTotalIn - destBatch.totalOut);
    const inHistory: BatchHistoryEntry = {
      id: `hist-${Date.now()}-in-${Math.random().toString(36).slice(2, 6)}`,
      date: confirmedDate,
      eventType: 'TRANSFER_IN',
      counterparty: `ورود از ${srcWh?.name ?? 'انبار مبدا'}`,
      inQty: item.quantity,
      outQty: 0,
      documentNumber: voucher.documentNumber,
      balanceAfter: nextQty,
      note: voucher.note || `تایید وصول توسط ${params.user.fullName}`,
      createdAt: nowIso,
    };
    nextBatches[destIdx] = {
      ...destBatch,
      totalIn: nextTotalIn,
      quantity: nextQty,
      purchasePrice:
        destBatch.purchasePrice > 0 ? destBatch.purchasePrice : item.unitPurchasePrice,
      updatedAt: confirmedDate,
      history: [...(destBatch.history ?? []), inHistory],
    };
  } else {
    const inHistory: BatchHistoryEntry = {
      id: `hist-${Date.now()}-in-${Math.random().toString(36).slice(2, 6)}`,
      date: confirmedDate,
      eventType: 'TRANSFER_IN',
      counterparty: `ورود از ${srcWh?.name ?? 'انبار مبدا'}`,
      inQty: item.quantity,
      outQty: 0,
      documentNumber: voucher.documentNumber,
      balanceAfter: item.quantity,
      note: voucher.note || `تایید وصول توسط ${params.user.fullName}`,
      createdAt: nowIso,
    };
    nextBatches.push({
      id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      warehouseId: voucher.destinationWarehouseId,
      productName: item.productName,
      totalIn: item.quantity,
      totalOut: 0,
      quantity: item.quantity,
      unit: item.unit,
      expiryDate: item.expiryDate,
      purchasePrice: item.unitPurchasePrice,
      updatedAt: confirmedDate,
      history: [inHistory],
    });
  }

  // Record in Stock-In report log for destination warehouse
  const stockInLog: StockInRecord = {
    id: `sin-trf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    warehouseId: voucher.destinationWarehouseId,
    entryDate: confirmedDate,
    source: 'OTHER_WAREHOUSES',
    counterpartyName: srcWh?.name ?? 'انبار مبدا',
    documentNumber: voucher.documentNumber,
    note: voucher.note,
    productName: item.productName,
    quantity: item.quantity,
    unit: item.unit,
    expiryDate: item.expiryDate,
    purchasePrice: item.unitPurchasePrice > 0 ? item.unitPurchasePrice : null,
    createdByUserId: params.user.id,
    createdByName: params.user.fullName,
    createdAt: nowIso,
  };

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
    stockInRecords: [stockInLog, ...state.stockInRecords],
    transferVouchers: state.transferVouchers.map((v) =>
      v.id === voucher.id ? updatedVoucher : v,
    ),
  };

  return { nextState, voucher: updatedVoucher };
}

// ============================================================================
// FLOW 3: SALES INVOICE & DELIVERY (Prefixed {CUST_CODE}-{YEAR}-{0001})
// ============================================================================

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
    customerShortCode?: string;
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

  const matchedCust = params.customerId
    ? state.customers.find((c) => c.id === params.customerId)
    : state.customers.find(
        (c) => c.name.toLowerCase() === customerName.toLowerCase(),
      );
  const resolvedShortCode = normalizePrefixCode(
    params.customerShortCode || matchedCust?.shortCode || '',
    'CU',
  );
  const invoiceDate = normalizeAppDate(params.date);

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
    documentNumber: formatInvoiceDocNumber(resolvedShortCode, state.invoiceSeq, invoiceDate),
    date: invoiceDate,
    sourceWarehouseId: params.sourceWarehouseId,
    customerId: params.customerId ?? matchedCust?.id,
    customerShortCode: resolvedShortCode,
    customerName,
    customerPhone: params.customerPhone?.trim() || matchedCust?.phone || undefined,
    customerAddress: params.customerAddress?.trim() || matchedCust?.address || undefined,
    paymentTermDays: Math.max(0, Math.floor(params.paymentTermDays ?? 0)),
    requestedDeliveryDate: params.requestedDeliveryDate
      ? normalizeAppDate(params.requestedDeliveryDate)
      : invoiceDate,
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
 * Warehousekeeper confirms delivery of a SalesInvoice item with Actual Delivery Shamsi Date & Time:
 * - Guaranteed batch lookup via sourceBatchId with fallback to (warehouseId, productName, expiryDate).
 * - Immediately increments batch.totalOut += (paidQty + bonusQty), recomputes quantity = totalIn - totalOut,
 *   and appends chronological history[] entry.
 * - Stores Shamsi actualDeliveryDate, actualDeliveryTime, exact ISO deliveredAt, and dueAt = deliveredAt + paymentTermDays * 24h.
 */
export function confirmSaleItemDelivery(
  state: AppState,
  params: {
    invoiceId: string;
    itemId: string;
    user: User;
    actualDeliveryDate?: string; // Shamsi YYYY/MM/DD
    actualDeliveryTime?: string; // HH:mm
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

  const deliveryDate = normalizeAppDate(
    params.actualDeliveryDate || params.deliveredDate,
  );
  const deliveryTime = params.actualDeliveryTime || getCurrentTimeHHMM();
  const deliveredAtIso = buildDeliveryTimestampIso(deliveryDate, deliveryTime);
  const bonusQty = item.bonusQty ?? 0;
  const totalDeduct = item.quantity + bonusQty;
  const nowIso = new Date().toISOString();

  const nextBatches = [...state.batches];
  const batchIdx = findBatchIndexForItem(
    nextBatches,
    item.sourceBatchId,
    invoice.sourceWarehouseId,
    item.productName,
    item.expiryDate,
  );

  if (batchIdx >= 0) {
    const b = nextBatches[batchIdx];
    const nextTotalOut = b.totalOut + totalDeduct;
    const nextQty = Math.max(0, b.totalIn - nextTotalOut);
    const noteParts = [
      bonusQty > 0 ? `${item.quantity} فروش + ${bonusQty} اشانتیون` : `${item.quantity} فروش`,
      `تحویل توسط ${params.user.fullName}`,
    ];
    const historyEntry: BatchHistoryEntry = {
      id: `hist-${Date.now()}-sale-${Math.random().toString(36).slice(2, 6)}`,
      date: deliveryDate,
      eventType: 'SALE_DELIVERY',
      counterparty: `تحویل به ${invoice.customerName}`,
      inQty: 0,
      outQty: totalDeduct,
      documentNumber: invoice.documentNumber,
      balanceAfter: nextQty,
      note: noteParts.join(' — '),
      createdAt: nowIso,
    };
    nextBatches[batchIdx] = {
      ...b,
      totalOut: nextTotalOut,
      quantity: nextQty,
      updatedAt: deliveryDate,
      history: [...(b.history ?? []), historyEntry],
    };
  }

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
    cashCollectedAt: params.collectedAt ?? getTodayShamsi(),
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

// ============================================================================
// FLOW 4: CUSTOMER RETURN (Immediate Stock-In + Invoice Amend + Admin Alert)
// ============================================================================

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
 * v7 Customer Return Flow:
 * On submit from Stock-In ("ثبت عودت و افزودن به انبار"):
 * 1) Immediately adds returned qty to the receiving warehouse batch (totalIn += qty, quantity = totalIn - totalOut, history[] + returnHistory).
 * 2) Immediately amends the original Sales Invoice (returnedQty += qty), updating Customer Balance & P&L.
 * 3) Logs StockInRecord (source: CUSTOMER_RETURN) so Stock-In Report captures it.
 * 4) Pushes an unacknowledged Return Alert Notification (adminAcknowledged: false) into Central Admin Cartable!
 */
export function createCustomerReturn(
  state: AppState,
  params: {
    receivingWarehouseId: string;
    originalInvoiceId: string;
    date: string; // Shamsi YYYY/MM/DD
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

  const returnDate = normalizeAppDate(params.date);
  const nowIso = new Date().toISOString();

  const { nextState: stateWithReason, reason: savedReason } = addReturnReasonToState(
    state,
    trimmedReason,
  );

  const returnDocNumber = formatReturnDocNumber(stateWithReason.returnSeq, returnDate);

  // Validate all items first
  const validatedEntries = params.items.map((entry, idx) => {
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
    return { entry, invItem, idx };
  });

  const nextBatches = [...stateWithReason.batches];
  let nextInvoices = [...stateWithReason.salesInvoices];
  const newStockInRecords: StockInRecord[] = [];
  const returnItems: CustomerReturnItem[] = [];

  for (const { entry, invItem, idx } of validatedEntries) {
    const returnItem: CustomerReturnItem = {
      id: `ret-item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      originalInvoiceItemId: invItem.id,
      productName: invItem.productName,
      unit: invItem.unit,
      expiryDate: invItem.expiryDate,
      quantity: entry.quantity,
      unitPurchasePrice: invItem.unitPurchasePrice,
      originalSalePrice: invItem.salePrice,
      confirmed: true,
      confirmedAt: returnDate,
      confirmedByName: params.user.fullName,
    };
    returnItems.push(returnItem);

    const noteEntry: BatchReturnNote = {
      id: `note-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      date: returnDate,
      returnDocumentNumber: returnDocNumber,
      invoiceNumber: invoice.documentNumber,
      customerName: invoice.customerName,
      quantity: entry.quantity,
      unit: invItem.unit,
      reason: savedReason,
      confirmedByName: params.user.fullName,
    };

    // 1) Immediately add to receiving warehouse batch
    const batchIdx = nextBatches.findIndex(
      (b) =>
        b.warehouseId === params.receivingWarehouseId &&
        b.productName.toLowerCase() === invItem.productName.toLowerCase() &&
        b.expiryDate === invItem.expiryDate,
    );

    if (batchIdx >= 0) {
      const existing = nextBatches[batchIdx];
      const nextTotalIn = existing.totalIn + entry.quantity;
      const nextQty = Math.max(0, nextTotalIn - existing.totalOut);
      const historyEntry: BatchHistoryEntry = {
        id: `hist-${Date.now()}-ret-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        date: returnDate,
        eventType: 'CUSTOMER_RETURN',
        counterparty: `عودت از ${invoice.customerName}`,
        inQty: entry.quantity,
        outQty: 0,
        documentNumber: returnDocNumber,
        balanceAfter: nextQty,
        note: `فاکتور ${invoice.documentNumber} — دلیل: ${savedReason}`,
        createdAt: nowIso,
      };
      nextBatches[batchIdx] = {
        ...existing,
        totalIn: nextTotalIn,
        quantity: nextQty,
        purchasePrice:
          invItem.unitPurchasePrice > 0 ? invItem.unitPurchasePrice : existing.purchasePrice,
        updatedAt: returnDate,
        history: [...(existing.history ?? []), historyEntry],
        returnHistory: [noteEntry, ...(existing.returnHistory ?? [])],
      };
    } else {
      const historyEntry: BatchHistoryEntry = {
        id: `hist-${Date.now()}-ret-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        date: returnDate,
        eventType: 'CUSTOMER_RETURN',
        counterparty: `عودت از ${invoice.customerName}`,
        inQty: entry.quantity,
        outQty: 0,
        documentNumber: returnDocNumber,
        balanceAfter: entry.quantity,
        note: `فاکتور ${invoice.documentNumber} — دلیل: ${savedReason}`,
        createdAt: nowIso,
      };
      nextBatches.push({
        id: `batch-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        warehouseId: params.receivingWarehouseId,
        productName: invItem.productName,
        totalIn: entry.quantity,
        totalOut: 0,
        quantity: entry.quantity,
        unit: invItem.unit,
        expiryDate: invItem.expiryDate,
        purchasePrice: invItem.unitPurchasePrice,
        updatedAt: returnDate,
        history: [historyEntry],
        returnHistory: [noteEntry],
      });
    }

    // 2) Immediately amend original Sales Invoice item
    nextInvoices = nextInvoices.map((inv) =>
      inv.id !== invoice.id
        ? inv
        : {
            ...inv,
            items: inv.items.map((si) =>
              si.id === invItem.id
                ? { ...si, returnedQty: (si.returnedQty ?? 0) + entry.quantity }
                : si,
            ),
          },
    );

    // 3) Log Stock-In record for reports
    newStockInRecords.push({
      id: `sin-ret-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      warehouseId: params.receivingWarehouseId,
      entryDate: returnDate,
      source: 'CUSTOMER_RETURN',
      counterpartyName: invoice.customerName,
      documentNumber: returnDocNumber,
      note: `عودت فاکتور ${invoice.documentNumber} (${savedReason})`,
      productName: invItem.productName,
      quantity: entry.quantity,
      unit: invItem.unit,
      expiryDate: invItem.expiryDate,
      purchasePrice: invItem.unitPurchasePrice > 0 ? invItem.unitPurchasePrice : null,
      createdByUserId: params.user.id,
      createdByName: params.user.fullName,
      createdAt: nowIso,
    });
  }

  const returnDoc: CustomerReturnDocument = {
    id: `ret-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    documentNumber: returnDocNumber,
    date: returnDate,
    receivingWarehouseId: params.receivingWarehouseId,
    originalInvoiceId: invoice.id,
    originalInvoiceNumber: invoice.documentNumber,
    customerId: invoice.customerId,
    customerName: invoice.customerName,
    reason: savedReason,
    items: returnItems,
    status: 'COMPLETED',
    adminAcknowledged: false, // Pushes live red alert notification into Central Admin Cartable
    createdByUserId: params.user.id,
    createdByName: params.user.fullName,
    createdAt: nowIso,
  };

  const nextState: AppState = {
    ...stateWithReason,
    batches: nextBatches,
    salesInvoices: nextInvoices,
    stockInRecords: [...newStockInRecords, ...stateWithReason.stockInRecords],
    customerReturns: [returnDoc, ...stateWithReason.customerReturns],
    returnSeq: stateWithReason.returnSeq + 1,
  };

  return { nextState, returnDoc };
}

/**
 * Legacy/Fallback confirmation for any pending return item (kept for compatibility).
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

  const confirmedDate = normalizeAppDate(params.confirmedDate);
  const nowIso = new Date().toISOString();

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
    const nextTotalIn = existing.totalIn + targetItem.quantity;
    const nextQty = Math.max(0, nextTotalIn - existing.totalOut);
    const historyEntry: BatchHistoryEntry = {
      id: `hist-${Date.now()}-ret-${Math.random().toString(36).slice(2, 6)}`,
      date: confirmedDate,
      eventType: 'CUSTOMER_RETURN',
      counterparty: `عودت از ${returnDoc.customerName}`,
      inQty: targetItem.quantity,
      outQty: 0,
      documentNumber: returnDoc.documentNumber,
      balanceAfter: nextQty,
      note: `فاکتور ${returnDoc.originalInvoiceNumber} — دلیل: ${returnDoc.reason}`,
      createdAt: nowIso,
    };
    nextBatches[batchIdx] = {
      ...existing,
      totalIn: nextTotalIn,
      quantity: nextQty,
      purchasePrice:
        targetItem.unitPurchasePrice > 0
          ? targetItem.unitPurchasePrice
          : existing.purchasePrice,
      updatedAt: confirmedDate,
      history: [...(existing.history ?? []), historyEntry],
      returnHistory: [noteEntry, ...(existing.returnHistory ?? [])],
    };
  } else {
    nextBatches.push({
      id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      warehouseId: returnDoc.receivingWarehouseId,
      productName: targetItem.productName,
      totalIn: targetItem.quantity,
      totalOut: 0,
      quantity: targetItem.quantity,
      unit: targetItem.unit,
      expiryDate: targetItem.expiryDate,
      purchasePrice: targetItem.unitPurchasePrice,
      updatedAt: confirmedDate,
      history: [
        {
          id: `hist-${Date.now()}-ret-${Math.random().toString(36).slice(2, 6)}`,
          date: confirmedDate,
          eventType: 'CUSTOMER_RETURN',
          counterparty: `عودت از ${returnDoc.customerName}`,
          inQty: targetItem.quantity,
          outQty: 0,
          documentNumber: returnDoc.documentNumber,
          balanceAfter: targetItem.quantity,
          note: `فاکتور ${returnDoc.originalInvoiceNumber} — دلیل: ${returnDoc.reason}`,
          createdAt: nowIso,
        },
      ],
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

/**
 * Admin acknowledges a Customer Return alert notification in Central Cartable ("تایید و مشاهده شد").
 */
export function acknowledgeCustomerReturn(
  state: AppState,
  params: { returnDocId: string; user: User; acknowledgedDate?: string },
): { nextState: AppState; returnDoc: CustomerReturnDocument } {
  if (params.user.role !== 'ADMIN') {
    throw new Error('فقط مدیر کل مجاز به تایید مشاهده هشدار عودت است.');
  }
  const target = state.customerReturns.find((r) => r.id === params.returnDocId);
  if (!target) {
    throw new Error('سند عودت یافت نشد.');
  }
  if (target.adminAcknowledged) {
    return { nextState: state, returnDoc: target };
  }
  const updated: CustomerReturnDocument = {
    ...target,
    adminAcknowledged: true,
    adminAcknowledgedAt: normalizeAppDate(params.acknowledgedDate),
    adminAcknowledgedByName: params.user.fullName,
  };
  return {
    nextState: {
      ...state,
      customerReturns: state.customerReturns.map((r) =>
        r.id === target.id ? updated : r,
      ),
    },
    returnDoc: updated,
  };
}

// ============================================================================
// PROFIT & LOSS REPORT
// ============================================================================

export interface ProfitLossRow {
  rowType: 'SALE' | 'RETURN';
  rowKey: string;
  invoiceId: string;
  itemId: string;
  documentNumber: string;
  returnDocumentNumber?: string;
  returnReason?: string;
  date: string; // Shamsi YYYY/MM/DD
  warehouseId: string;
  warehouseName: string;
  customerName: string;
  productName: string;
  unit: string;
  expiryDate: string; // Gregorian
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
 * Calculates P&L from delivered Sales Invoices AND automatically deducts Customer Returns.
 * Uses canonical Shamsi YYYY/MM/DD date range filtering.
 */
export function calculateProfitLoss(
  state: AppState,
  startDate: string,
  endDate: string,
): ProfitLossSummary {
  const whNames = new Map(state.warehouses.map((w) => [w.id, w.name]));
  const rows: ProfitLossRow[] = [];

  const normStart = startDate ? normalizeShamsiDate(startDate) : '';
  const normEnd = endDate ? normalizeShamsiDate(endDate) : '';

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
      const deliveredDate = formatShamsiDisplay(
        item.actualDeliveryDate || item.deliveredAt || inv.date,
      );
      if (normStart && deliveredDate < normStart) continue;
      if (normEnd && deliveredDate > normEnd) continue;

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
      const confirmedDate = formatShamsiDisplay(rItem.confirmedAt || ret.date);
      if (normStart && confirmedDate < normStart) continue;
      if (normEnd && confirmedDate > normEnd) continue;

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

// ============================================================================
// CUSTOMER ORDERS (MARKETER -> ADMIN REVIEW -> PREFIXED INVOICES)
// ============================================================================

export interface CustomerOrderCreateItemInput {
  productName: string;
  requestedQty: number;
  bonusQty: number;
  unitSalePrice: number;
}

export function createCustomerOrder(
  state: AppState,
  params: {
    customerId?: string;
    customerShortCode?: string;
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    paymentTermDays: number;
    requestedDeliveryDate: string; // Shamsi YYYY/MM/DD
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

  const orderDate = normalizeAppDate(params.date);
  const reqDeliveryDate = normalizeAppDate(params.requestedDeliveryDate);
  const matchedCust = params.customerId
    ? state.customers.find((c) => c.id === params.customerId)
    : state.customers.find(
        (c) => c.name.toLowerCase() === customerName.toLowerCase(),
      );
  const resolvedShortCode = normalizePrefixCode(
    params.customerShortCode || matchedCust?.shortCode || '',
    'CU',
  );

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
    orderNumber: formatOrderDocNumber(state.orderSeq, orderDate),
    date: orderDate,
    customerId: params.customerId ?? matchedCust?.id,
    customerShortCode: resolvedShortCode,
    customerName,
    customerPhone,
    customerAddress,
    paymentTermDays: params.paymentTermDays,
    requestedDeliveryDate: reqDeliveryDate,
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

  const reviewDate = normalizeAppDate(params.reviewDate);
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

  // Case 2: Generate one PENDING_DELIVERY SalesInvoice per selected warehouse using Customer Short Code prefix
  const matchedCust = order.customerId
    ? state.customers.find((c) => c.id === order.customerId)
    : state.customers.find(
        (c) => c.name.toLowerCase() === order.customerName.toLowerCase(),
      );
  const customerShortCode = normalizePrefixCode(
    order.customerShortCode || matchedCust?.shortCode || '',
    'CU',
  );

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
    const documentNumber = formatInvoiceDocNumber(
      customerShortCode,
      nextInvoiceSeq,
      reviewDate,
    );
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
      customerId: order.customerId ?? matchedCust?.id,
      customerShortCode,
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

  const todayShamsi = getTodayShamsi();
  const reqDelDate = normalizeAppDate(params.requestedDeliveryDate);

  if (order.status === 'REJECTED') {
    const resubmitted: CustomerOrder = {
      ...order,
      date: todayShamsi,
      paymentTermDays: params.paymentTermDays,
      requestedDeliveryDate: reqDelDate,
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

  const newOrder: CustomerOrder = {
    id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    orderNumber: formatOrderDocNumber(state.orderSeq, todayShamsi),
    date: todayShamsi,
    customerId: order.customerId,
    customerShortCode: order.customerShortCode,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerAddress: order.customerAddress,
    paymentTermDays: params.paymentTermDays,
    requestedDeliveryDate: reqDelDate,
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

// ============================================================================
// CHECKS & DOCUMENTS
// ============================================================================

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
  const sentDate = normalizeAppDate(params.sentDate);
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
    docDate: params.docDate?.trim() ? normalizeAppDate(params.docDate) : undefined,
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
    receivedAt: normalizeAppDate(params.receivedAt),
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

// ============================================================================
// CUSTOMER REPORTS
// ============================================================================

export type CustomerAccountStatus = 'DEBTOR' | 'SETTLED' | 'CREDITOR';

export interface CustomerReportRow {
  customerId: string;
  shortCode: string;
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
  const start = filters?.startDate ? normalizeShamsiDate(filters.startDate) : '';
  const end = filters?.endDate ? normalizeShamsiDate(filters.endDate) : '';

  const map = new Map<
    string,
    {
      customerId: string;
      shortCode: string;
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
      shortCode: cust.shortCode || 'CU',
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
    shortCode?: string,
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
      shortCode: shortCode || 'CU',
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
    const refDate = formatShamsiDisplay(inv.actualDeliveryDate || inv.date);
    if (start && refDate < start) continue;
    if (end && refDate > end) continue;
    const bucket = findOrCreateBucket(
      inv.customerId,
      inv.customerName,
      inv.customerShortCode,
      inv.customerPhone,
      inv.customerAddress,
    );
    bucket.invoices.push(inv);
  }

  for (const ret of state.customerReturns) {
    if (whFilter && ret.receivingWarehouseId !== whFilter) continue;
    const retDate = formatShamsiDisplay(ret.date);
    if (start && retDate < start) continue;
    if (end && retDate > end) continue;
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
      shortCode: bucket.shortCode,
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

// ============================================================================
// CARTABLE BADGE COUNTS
// ============================================================================

export interface CartableSubTabCounts {
  orders: number;
  invoices: number;
  transfers: number;
  returns: number;
  checks: number;
  total: number;
}

export function getCartableSubTabCounts(
  state: AppState,
  warehouseId: string,
): CartableSubTabCounts {
  const isCentral = state.warehouses.some((w) => w.id === warehouseId && w.isCentral);

  const transfers = state.transferVouchers.filter(
    (v) => v.destinationWarehouseId === warehouseId && v.status === 'PENDING',
  ).length;

  if (isCentral) {
    const orders = state.customerOrders.filter((o) => o.status === 'PENDING_REVIEW').length;
    const invoices = state.salesInvoices.filter(
      (inv) =>
        (inv.sourceWarehouseId === warehouseId && inv.status === 'PENDING_DELIVERY') ||
        !inv.cashCollected,
    ).length;
    // Central Cartable shows live red-badged Return Alert Notifications until Admin acknowledges them
    const returns = state.customerReturns.filter((ret) => !ret.adminAcknowledged).length;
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
  const returns = state.customerReturns.filter(
    (ret) => ret.receivingWarehouseId === warehouseId && ret.status === 'PENDING',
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
