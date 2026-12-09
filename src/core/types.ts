import type { ComponentType } from 'react';

export type Role = 'ADMIN' | 'BRANCH_USER';

export type WarehouseScope = 'CENTRAL_ONLY' | 'ALL';

export type StockInSource =
  | 'OTHER_SELLERS'
  | 'OTHER_WAREHOUSES'
  | 'CUSTOMER_RETURN';

export const STOCK_IN_SOURCE_LABELS: Record<StockInSource, string> = {
  OTHER_SELLERS: 'سایر فروشنده‌ها',
  OTHER_WAREHOUSES: 'سایر انبارها',
  CUSTOMER_RETURN: 'عودت از خریدار',
};

export interface Warehouse {
  id: string;
  name: string;
  isCentral: boolean;
  city?: string;
  createdAt: string;
}

export interface User {
  id: string;
  username: string;
  password: string;
  fullName: string;
  role: Role;
  assignedWarehouseIds: string[];
  mustChangePassword: boolean;
  createdAt: string;
}

export interface ProductBatch {
  id: string;
  warehouseId: string;
  productName: string;
  quantity: number;
  unit: string;
  expiryDate: string; // YYYY-MM-DD
  purchasePrice: number; // Toman, Admin-only visibility
  updatedAt: string;
}

export interface StockInRecord {
  id: string;
  warehouseId: string;
  entryDate: string; // YYYY-MM-DD
  source: StockInSource;
  sourceNote?: string;
  productName: string;
  quantity: number;
  unit: string;
  expiryDate: string; // YYYY-MM-DD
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
  expiryDate: string;
  quantity: number;
  unitPurchasePrice: number; // Snapshot from source batch to preserve cost
  confirmed: boolean;
  confirmedAt?: string;
  confirmedByName?: string;
}

export interface TransferVoucher {
  id: string;
  documentNumber: string;
  date: string; // YYYY-MM-DD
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
  expiryDate: string;
  quantity: number;
  unitPurchasePrice: number; // Admin-only cost snapshot from batch
  salePrice: number | null; // null when created by BRANCH_USER (Refinement #2)
  delivered: boolean;
  deliveredAt?: string; // YYYY-MM-DD
  deliveredByName?: string;
}

export interface SalesInvoice {
  id: string;
  documentNumber: string;
  date: string; // YYYY-MM-DD
  sourceWarehouseId: string;
  customerName: string;
  items: SalesInvoiceItem[];
  status: 'PENDING_DELIVERY' | 'COMPLETED';
  note?: string;
  createdByUserId: string;
  createdByName: string;
  createdByRole: Role;
  createdAt: string;
}

export interface PasswordResetRequest {
  id: string;
  username: string;
  note?: string;
  requestedAt: string;
  status: 'PENDING' | 'RESOLVED';
  resolvedAt?: string;
}

export interface AppState {
  version: number;
  warehouses: Warehouse[];
  users: User[];
  productCatalog: string[];
  batches: ProductBatch[];
  stockInRecords: StockInRecord[];
  transferVouchers: TransferVoucher[];
  salesInvoices: SalesInvoice[];
  passwordResetRequests: PasswordResetRequest[];
  voucherSeq: number;
  invoiceSeq: number;
}

export type AppEventMap = {
  STOCK_IN_CREATED: { record: StockInRecord; batch: ProductBatch };
  TRANSFER_CREATED: { voucher: TransferVoucher };
  TRANSFER_ITEM_CONFIRMED: { voucher: TransferVoucher; item: TransferItem };
  SALE_CREATED: { invoice: SalesInvoice };
  SALE_ITEM_DELIVERED: { invoice: SalesInvoice; item: SalesInvoiceItem };
  SALE_PRICE_UPDATED: { invoiceId: string; itemId: string; salePrice: number };
};

export type AppEventType = keyof AppEventMap;

export type PrintDocument =
  | { type: 'TRANSFER'; voucher: TransferVoucher }
  | { type: 'SALE'; invoice: SalesInvoice }
  | {
      type: 'PROFIT_LOSS';
      startDate: string;
      endDate: string;
    };

export interface PluginComponentProps {
  activeWarehouse: Warehouse;
  currentUser: User;
  onOpenPrint: (doc: PrintDocument) => void;
}

export interface AppModulePlugin {
  id: string;
  label: string;
  order: number;
  allowedRoles: Role[];
  warehouseScope: WarehouseScope;
  getBadgeCount?: (state: AppState, warehouseId: string, user: User) => number;
  component: ComponentType<PluginComponentProps>;
}
