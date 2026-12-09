import type { ComponentType } from 'react';

export type Role = 'ADMIN' | 'BRANCH_USER' | 'MARKETER';

export type WarehouseScope = 'CENTRAL_ONLY' | 'ALL' | 'GLOBAL';

export type StockInSource =
  | 'OTHER_SELLERS'
  | 'OTHER_WAREHOUSES'
  | 'CUSTOMER_RETURN';

export const STOCK_IN_SOURCE_LABELS: Record<StockInSource, string> = {
  OTHER_SELLERS: 'سایر فروشنده‌ها',
  OTHER_WAREHOUSES: 'سایر انبارها',
  CUSTOMER_RETURN: 'عودت از خریدار',
};

export const DELIVERY_TIME_WINDOWS: string[] = [
  '۱۰ تا ۱۲',
  '۱۲ تا ۱۴',
  '۱۴ تا ۱۶',
  '۱۶ تا ۱۸',
  '۱۸ تا ۲۰',
];

export interface Warehouse {
  id: string;
  name: string;
  code: string; // 2-3 Latin uppercase letters (e.g., MJ, SA, RA, AL)
  columnHeader?: string; // e.g. "موجودی مرکزی (نوشهر)"
  isCentral: boolean;
  city?: string;
  createdAt: string; // Shamsi YYYY/MM/DD
}

export interface User {
  id: string;
  username: string;
  password: string;
  fullName: string;
  role: Role;
  assignedWarehouseIds: string[];
  mustChangePassword: boolean;
  createdAt: string; // Shamsi YYYY/MM/DD
}

export interface Customer {
  id: string;
  name: string;
  shortCode: string; // 2-5 Latin uppercase letters/digits (e.g., AR, MK, CLN)
  phone: string;
  address: string;
  createdAt: string; // Shamsi YYYY/MM/DD
}

export type BatchHistoryEventType =
  | 'OPENING'
  | 'STOCK_IN'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'SALE_DELIVERY'
  | 'CUSTOMER_RETURN';

export interface BatchHistoryEntry {
  id: string;
  date: string; // Shamsi YYYY/MM/DD
  eventType: BatchHistoryEventType;
  counterparty: string; // محل ورود / خروج
  inQty: number;
  outQty: number;
  documentNumber: string; // شماره حواله / فاکتور
  balanceAfter: number; // موجودی فعلی پس از این رویداد
  note?: string; // توضیحات
  createdAt: string; // ISO timestamp for chronological sorting
}

export interface BatchReturnNote {
  id: string;
  date: string; // Shamsi YYYY/MM/DD
  returnDocumentNumber: string;
  invoiceNumber: string;
  customerName: string;
  quantity: number;
  unit: string;
  reason: string;
  confirmedByName: string;
}

export interface ProductBatch {
  id: string;
  warehouseId: string;
  productName: string;
  totalIn: number; // Cumulative units received
  totalOut: number; // Cumulative units delivered / transferred out
  quantity: number; // Strictly Math.max(0, totalIn - totalOut)
  unit: string;
  expiryDate: string; // STRICTLY Gregorian YYYY-MM or YYYY-MM-DD or ""
  purchasePrice: number; // Toman, Admin-only visibility
  updatedAt: string; // Shamsi YYYY/MM/DD
  history: BatchHistoryEntry[];
  returnHistory?: BatchReturnNote[];
}

export interface StockInRecord {
  id: string;
  warehouseId: string;
  entryDate: string; // Shamsi YYYY/MM/DD
  source: StockInSource;
  supplierName?: string;
  counterpartyName?: string; // Supplier / Source Warehouse / Customer name
  documentNumber?: string; // Voucher / Return doc number if applicable
  note?: string;
  productName: string;
  quantity: number;
  unit: string;
  expiryDate: string; // STRICTLY Gregorian YYYY-MM or YYYY-MM-DD
  purchasePrice: number | null; // null if recorded by BRANCH_USER
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export interface TransferItem {
  id: string;
  sourceBatchId: string;
  productName: string;
  unit: string;
  expiryDate: string; // Gregorian
  quantity: number;
  unitPurchasePrice: number; // Snapshot from source batch to preserve cost
  confirmed: boolean;
  confirmedAt?: string; // Shamsi YYYY/MM/DD
  confirmedByName?: string;
}

export interface TransferVoucher {
  id: string;
  documentNumber: string; // e.g. SA-1405-0001, MJ-1405-0001
  date: string; // Shamsi YYYY/MM/DD
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  items: TransferItem[];
  status: 'PENDING' | 'COMPLETED';
  note?: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export interface SalesInvoiceItem {
  id: string;
  sourceBatchId: string;
  productName: string;
  unit: string;
  expiryDate: string; // Gregorian
  quantity: number; // Paid quantity
  bonusQty: number; // Free sample / bonus quantity (always billed at 0, deducted from stock, COGS tracked)
  returnedQty?: number; // Returned count (from paid qty) so items cannot be double-returned
  unitPurchasePrice: number; // Admin-only cost snapshot from batch
  salePrice: number | null; // null when created by BRANCH_USER
  delivered: boolean;
  deliveredAt?: string; // Exact ISO timestamp for overdue calculation
  actualDeliveryDate?: string; // Shamsi YYYY/MM/DD
  actualDeliveryTime?: string; // HH:mm
  deliveredByName?: string;
}

export interface SalesInvoice {
  id: string;
  documentNumber: string; // e.g. AR-1405-0001
  date: string; // Shamsi YYYY/MM/DD
  sourceWarehouseId: string;
  customerId?: string;
  customerShortCode?: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  paymentTermDays: number; // مهلت پرداخت (به روز), >= 0
  requestedDeliveryDate?: string; // Shamsi YYYY/MM/DD
  deliveryTimeWindow?: string; // e.g. "۱۶ تا ۱۸"
  actualDeliveryDate?: string; // Shamsi YYYY/MM/DD
  actualDeliveryTime?: string; // HH:mm
  deliveredAt?: string; // Exact ISO timestamp when fully delivered
  dueAt?: string; // Exact ISO timestamp = deliveredAt + paymentTermDays * 24h
  cashCollected: boolean;
  cashCollectedAt?: string;
  cashCollectedByName?: string;
  items: SalesInvoiceItem[];
  status: 'PENDING_DELIVERY' | 'COMPLETED';
  note?: string;
  createdByUserId: string;
  createdByName: string;
  createdByRole: Role;
  createdAt: string;
}

export interface CustomerReturnItem {
  id: string;
  originalInvoiceItemId: string;
  productName: string;
  unit: string;
  expiryDate: string; // Gregorian
  quantity: number;
  unitPurchasePrice: number; // Auto-retrieved from invoice item
  originalSalePrice: number | null; // Auto-retrieved from invoice item
  confirmed: boolean;
  confirmedAt?: string; // Shamsi YYYY/MM/DD
  confirmedByName?: string;
}

export interface CustomerReturnDocument {
  id: string;
  documentNumber: string; // RET-1405-0001
  date: string; // Shamsi YYYY/MM/DD
  receivingWarehouseId: string;
  originalInvoiceId: string;
  originalInvoiceNumber: string;
  customerId?: string;
  customerName: string;
  reason: string;
  items: CustomerReturnItem[];
  status: 'PENDING' | 'COMPLETED';
  adminAcknowledged: boolean; // Red alert in Central Admin Cartable until acknowledged
  adminAcknowledgedAt?: string; // Shamsi YYYY/MM/DD
  adminAcknowledgedByName?: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export type CustomerOrderStatus =
  | 'PENDING_REVIEW'
  | 'PROCESSED'
  | 'PARTIALLY_REJECTED'
  | 'REJECTED';
export type CustomerOrderItemStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface CustomerOrderItem {
  id: string;
  productName: string;
  requestedQty: number; // Paid quantity
  bonusQty: number; // Free bonus / اشانتیون quantity (>= 0, price 0)
  unitSalePrice: number; // Entered by Marketer/Admin in Toman
  status: CustomerOrderItemStatus;
  rejectionReason?: string;
  marketerResolved?: boolean; // Set true once Marketer edits/resubmits or deletes rejected item
  fulfilledWarehouseId?: string;
  fulfilledBatchId?: string;
  fulfilledExpiryDate?: string; // Gregorian
  approvedQty?: number;
  approvedBonusQty?: number;
  generatedInvoiceId?: string;
  generatedInvoiceNumber?: string;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string; // ORD-1405-0001
  date: string; // Shamsi YYYY/MM/DD
  customerId?: string;
  customerShortCode?: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  paymentTermDays: number;
  requestedDeliveryDate: string; // Shamsi YYYY/MM/DD
  deliveryTimeWindow: string;
  items: CustomerOrderItem[];
  status: CustomerOrderStatus;
  createdByUserId: string;
  createdByName: string;
  createdByRole: Role;
  createdAt: string;
  reviewedAt?: string; // Shamsi YYYY/MM/DD
  reviewedByName?: string;
  generatedInvoiceIds?: string[];
}

export type CheckDocType = 'CHECK' | 'DOCUMENT';
export type CheckDocStatus = 'PENDING' | 'RECEIVED';

export interface CheckDocRecord {
  id: string;
  type: CheckDocType;
  description: string; // شرح سند (Required)
  documentNumber?: string; // شماره سند (Optional)
  docDate?: string; // تاریخ سند (Shamsi YYYY/MM/DD, Optional)
  amount?: number | null; // مبلغ سند به تومان (Optional)
  destinationWarehouseId: string; // محل ارسال
  sentDate: string; // تاریخ ارسال (Shamsi YYYY/MM/DD)
  senderUserId: string;
  senderName: string;
  senderRole: Role;
  status: CheckDocStatus;
  receivedAt?: string; // Shamsi YYYY/MM/DD
  receivedByName?: string;
  createdAt: string;
}

export interface PasswordResetRequest {
  id: string;
  username: string;
  note?: string;
  requestedAt: string; // Shamsi YYYY/MM/DD
  status: 'PENDING' | 'RESOLVED';
  resolvedAt?: string; // Shamsi YYYY/MM/DD
}

export interface AppState {
  version: number;
  warehouses: Warehouse[];
  users: User[];
  customers: Customer[];
  productCatalog: string[];
  suppliers: string[];
  returnReasons: string[];
  units: string[];
  batches: ProductBatch[];
  stockInRecords: StockInRecord[];
  transferVouchers: TransferVoucher[];
  salesInvoices: SalesInvoice[];
  customerReturns: CustomerReturnDocument[];
  customerOrders: CustomerOrder[];
  checksDocs: CheckDocRecord[];
  passwordResetRequests: PasswordResetRequest[];
  voucherSeq: number;
  invoiceSeq: number;
  returnSeq: number;
  orderSeq: number;
}

export type AppEventMap = {
  STOCK_IN_CREATED: { record: StockInRecord; batch: ProductBatch };
  TRANSFER_CREATED: { voucher: TransferVoucher };
  TRANSFER_ITEM_CONFIRMED: { voucher: TransferVoucher; item: TransferItem };
  SALE_CREATED: { invoice: SalesInvoice };
  SALE_ITEM_DELIVERED: { invoice: SalesInvoice; item: SalesInvoiceItem };
  SALE_PRICE_UPDATED: { invoiceId: string; itemId: string; salePrice: number };
  CASH_COLLECTED: { invoice: SalesInvoice };
  RETURN_CREATED: { returnDoc: CustomerReturnDocument };
  RETURN_ITEM_CONFIRMED: {
    returnDoc: CustomerReturnDocument;
    item: CustomerReturnItem;
  };
  RETURN_ACKNOWLEDGED: { returnDoc: CustomerReturnDocument };
  ORDER_SUBMITTED: { order: CustomerOrder };
  ORDER_REVIEWED: { order: CustomerOrder; generatedInvoices: SalesInvoice[] };
  ORDER_RESUBMITTED: { order: CustomerOrder };
  CUSTOMER_CREATED: { customer: Customer };
  CHECK_DOC_SENT: { doc: CheckDocRecord };
  CHECK_DOC_RECEIVED: { doc: CheckDocRecord };
};

export type AppEventType = keyof AppEventMap;

export type PrintDocument =
  | { type: 'TRANSFER'; voucher: TransferVoucher }
  | { type: 'SALE'; invoice: SalesInvoice }
  | { type: 'RETURN'; returnDoc: CustomerReturnDocument }
  | {
      type: 'PROFIT_LOSS';
      startDate: string;
      endDate: string;
    }
  | {
      type: 'STOCK_IN_REPORT';
      warehouseId: string | 'ALL';
      records: StockInRecord[];
      startDate: string;
      endDate: string;
    };

export interface PluginComponentProps {
  activeWarehouse: Warehouse;
  currentUser: User;
  onOpenPrint: (doc: PrintDocument) => void;
}

export interface GlobalPluginComponentProps {
  currentUser: User;
  onOpenPrint: (doc: PrintDocument) => void;
}

export interface AppModulePlugin {
  id: string;
  label: string;
  order: number;
  allowedRoles: Role[];
  warehouseScope: 'CENTRAL_ONLY' | 'ALL';
  getBadgeCount?: (state: AppState, warehouseId: string, user: User) => number;
  component: ComponentType<PluginComponentProps>;
}

export interface GlobalModulePlugin {
  id: string;
  label: string;
  order: number;
  allowedRoles: Role[];
  warehouseScope: 'GLOBAL';
  getBadgeCount?: (state: AppState, user: User) => number;
  component: ComponentType<GlobalPluginComponentProps>;
}
