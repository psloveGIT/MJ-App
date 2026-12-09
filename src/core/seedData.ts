import type { AppState, ProductBatch, User, Warehouse } from './types';

export const STATE_VERSION = 4;
export const CENTRAL_WAREHOUSE_ID = 'wh-central';
export const RASHT_WAREHOUSE_ID = 'wh-rasht';
export const SARI_WAREHOUSE_ID = 'wh-sari';
export const GOLESTAN_WAREHOUSE_ID = 'wh-golestan';

// Exact 37 real products in the master catalog
export const MASTER_PRODUCT_CATALOG: string[] = [
  'Profhilo',
  'Stractura',
  'EV',
  'LV',
  'SR',
  'GP',
  'Algeness DF',
  'Algeness VL',
  'P. Classic',
  'P.Volume',
  'P.Densify',
  'P.Booster',
  'P.Refresh',
  'P.Hair',
  'P.Rad',
  'P.Shine',
  'P.Tight',
  'Sub',
  'Deep',
  'P.Fine',
  'Elansse',
  'Ultra',
  'Plus',
  'Fine',
  'Hairfiler',
  'Natural',
  'Blanc',
  'Inner B',
  'Hyafilia S',
  'Hyafilia M',
  'Hyafilia V',
  'Hyafilia I',
  'Impact',
  'Dorothy',
  'Silhouette Soft',
  'Lanluma',
  'Densift',
];

export const DEFAULT_SUPPLIERS: string[] = [
  'پخش دارویی و زیبایی آریاطب',
  'شرکت بازرگانی مدیکال پارس',
  'تامین‌کننده تجهیزات کلینیکی نوین',
];

export const DEFAULT_RETURN_REASONS: string[] = [
  'انصراف از خرید',
  'ایراد در محصول',
  'اتمام تاریخ مصرف',
];

const PRODUCT_COST_MAP: Record<string, number> = {
  Profhilo: 9800000,
  Stractura: 12400000,
  EV: 6200000,
  LV: 6500000,
  SR: 5900000,
  GP: 6800000,
  'Algeness DF': 8900000,
  'Algeness VL': 9200000,
  'P. Classic': 7100000,
  'P.Volume': 7900000,
  'P.Densify': 8300000,
  'P.Booster': 7600000,
  'P.Refresh': 6900000,
  'P.Hair': 6400000,
  'P.Rad': 7500000,
  'P.Shine': 7200000,
  'P.Tight': 7400000,
  Sub: 5800000,
  Deep: 5600000,
  'P.Fine': 6700000,
  Elansse: 14500000,
  Ultra: 6100000,
  Plus: 5900000,
  Fine: 5500000,
  Hairfiler: 6300000,
  Natural: 5700000,
  Blanc: 6600000,
  'Inner B': 5200000,
  'Hyafilia S': 4900000,
  'Hyafilia M': 5100000,
  'Hyafilia V': 5400000,
  'Hyafilia I': 5300000,
  Impact: 8400000,
  Dorothy: 7800000,
  'Silhouette Soft': 16200000,
  Lanluma: 18500000,
  Densift: 7300000,
};

// Exact 4 warehouses
const SEED_WAREHOUSES: Warehouse[] = [
  {
    id: CENTRAL_WAREHOUSE_ID,
    name: 'انبار مرکزی',
    isCentral: true,
    city: 'مرکز توزیع',
    createdAt: '2026-01-01',
  },
  {
    id: RASHT_WAREHOUSE_ID,
    name: 'انبار رشت',
    isCentral: false,
    city: 'رشت',
    createdAt: '2026-01-05',
  },
  {
    id: SARI_WAREHOUSE_ID,
    name: 'انبار ساری',
    isCentral: false,
    city: 'ساری',
    createdAt: '2026-01-05',
  },
  {
    id: GOLESTAN_WAREHOUSE_ID,
    name: 'انبار گلستان',
    isCentral: false,
    city: 'گلستان',
    createdAt: '2026-01-10',
  },
];

// Exact 4 demo accounts
const SEED_USERS: User[] = [
  {
    id: 'usr-admin',
    username: 'admin',
    password: 'admin123',
    fullName: 'مدیر کل هولدینگ',
    role: 'ADMIN',
    assignedWarehouseIds: [
      CENTRAL_WAREHOUSE_ID,
      RASHT_WAREHOUSE_ID,
      SARI_WAREHOUSE_ID,
      GOLESTAN_WAREHOUSE_ID,
    ],
    mustChangePassword: false,
    createdAt: '2026-01-01',
  },
  {
    id: 'usr-sari',
    username: 'sari_user',
    password: '123456',
    fullName: 'مسئول انبار ساری',
    role: 'BRANCH_USER',
    assignedWarehouseIds: [SARI_WAREHOUSE_ID],
    mustChangePassword: true,
    createdAt: '2026-01-12',
  },
  {
    id: 'usr-rasht',
    username: 'rasht_user',
    password: '123456',
    fullName: 'مسئول انبار رشت',
    role: 'BRANCH_USER',
    assignedWarehouseIds: [RASHT_WAREHOUSE_ID],
    mustChangePassword: true,
    createdAt: '2026-01-15',
  },
  {
    id: 'usr-golestan',
    username: 'golestan_user',
    password: '123456',
    fullName: 'مسئول انبار گلستان',
    role: 'BRANCH_USER',
    assignedWarehouseIds: [GOLESTAN_WAREHOUSE_ID],
    mustChangePassword: true,
    createdAt: '2026-01-18',
  },
  {
    id: 'usr-marketer',
    username: 'marketer_user',
    password: '123456',
    fullName: 'بازاریاب فروش',
    role: 'MARKETER',
    assignedWarehouseIds: [],
    mustChangePassword: true,
    createdAt: '2026-01-20',
  },
];

// Exact 32 real batches for انبار ساری (unit: "عدد")
const SARI_RAW_BATCHES: Array<{ product: string; qty: number; expiryDate: string }> = [
  { product: 'Profhilo', qty: 73, expiryDate: '2028-02-01' },
  { product: 'Stractura', qty: 35, expiryDate: '2028-02-01' },
  { product: 'EV', qty: 15, expiryDate: '2027-09-01' },
  { product: 'LV', qty: 2, expiryDate: '2027-09-01' },
  { product: 'Stractura', qty: 5, expiryDate: '2027-04-01' },
  { product: 'GP', qty: 3, expiryDate: '2027-03-01' },
  { product: 'P. Classic', qty: 45, expiryDate: '2027-04-01' },
  { product: 'P.Volume', qty: 6, expiryDate: '2027-11-01' },
  { product: 'P.Volume', qty: 64, expiryDate: '2028-02-01' },
  { product: 'P.Refresh', qty: 21, expiryDate: '2029-07-01' },
  { product: 'P.Rad', qty: 3, expiryDate: '2028-07-01' },
  { product: 'P.Rad', qty: 22, expiryDate: '2029-07-01' },
  { product: 'P.Shine', qty: 6, expiryDate: '2028-04-01' },
  { product: 'P.Shine', qty: 4, expiryDate: '2028-11-01' },
  { product: 'Sub', qty: 23, expiryDate: '2027-06-01' },
  { product: 'Sub', qty: 2, expiryDate: '2027-05-01' },
  { product: 'Deep', qty: 27, expiryDate: '2027-05-01' },
  { product: 'P.Fine', qty: 35, expiryDate: '2028-04-01' },
  { product: 'Elansse', qty: 25, expiryDate: '2028-05-01' },
  { product: 'Ultra', qty: 48, expiryDate: '2027-09-01' },
  { product: 'Plus', qty: 33, expiryDate: '2027-04-01' },
  { product: 'Hairfiler', qty: 44, expiryDate: '2027-04-01' },
  { product: 'Natural', qty: 16, expiryDate: '2027-04-01' },
  { product: 'Natural', qty: 10, expiryDate: '2027-12-01' },
  { product: 'Blanc', qty: 7, expiryDate: '2028-05-01' },
  { product: 'Blanc', qty: 19, expiryDate: '2028-06-01' },
  { product: 'Inner B', qty: 1, expiryDate: '2027-03-01' },
  { product: 'Impact', qty: 10, expiryDate: '2028-11-01' },
  { product: 'Dorothy', qty: 14, expiryDate: '2028-08-01' },
  { product: 'Silhouette Soft', qty: 3, expiryDate: '2027-10-01' },
  { product: 'Lanluma', qty: 15, expiryDate: '2028-05-01' },
  { product: 'Densift', qty: 31, expiryDate: '2029-02-01' },
];

const SARI_SEED_BATCHES: ProductBatch[] = SARI_RAW_BATCHES.map((item, idx) => ({
  id: `b-sari-${String(idx + 1).padStart(2, '0')}`,
  warehouseId: SARI_WAREHOUSE_ID,
  productName: item.product,
  quantity: item.qty,
  unit: 'عدد',
  expiryDate: item.expiryDate,
  purchasePrice: PRODUCT_COST_MAP[item.product] ?? 6500000,
  updatedAt: '2026-12-01',
}));

// 10 sample batches in انبار مرکزی strictly from the 37 real products
const CENTRAL_SEED_BATCHES: ProductBatch[] = [
  { id: 'b-cen-01', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Profhilo', quantity: 45, unit: 'عدد', expiryDate: '2028-02-01', purchasePrice: PRODUCT_COST_MAP['Profhilo'], updatedAt: '2026-12-02' },
  { id: 'b-cen-02', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Stractura', quantity: 30, unit: 'عدد', expiryDate: '2028-02-01', purchasePrice: PRODUCT_COST_MAP['Stractura'], updatedAt: '2026-12-02' },
  { id: 'b-cen-03', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'P.Volume', quantity: 40, unit: 'عدد', expiryDate: '2028-02-01', purchasePrice: PRODUCT_COST_MAP['P.Volume'], updatedAt: '2026-12-02' },
  { id: 'b-cen-04', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Elansse', quantity: 24, unit: 'عدد', expiryDate: '2028-05-01', purchasePrice: PRODUCT_COST_MAP['Elansse'], updatedAt: '2026-12-02' },
  { id: 'b-cen-05', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Lanluma', quantity: 18, unit: 'عدد', expiryDate: '2028-05-01', purchasePrice: PRODUCT_COST_MAP['Lanluma'], updatedAt: '2026-12-02' },
  { id: 'b-cen-06', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Dorothy', quantity: 26, unit: 'عدد', expiryDate: '2028-08-01', purchasePrice: PRODUCT_COST_MAP['Dorothy'], updatedAt: '2026-12-02' },
  // Near-expiry batch #1 (< 4 months from 2026-12-08)
  { id: 'b-cen-07', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Blanc', quantity: 14, unit: 'عدد', expiryDate: '2027-02-15', purchasePrice: PRODUCT_COST_MAP['Blanc'], updatedAt: '2026-12-02' },
  // Near-expiry batch #2 (< 4 months from 2026-12-08)
  { id: 'b-cen-08', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Ultra', quantity: 16, unit: 'عدد', expiryDate: '2027-03-10', purchasePrice: PRODUCT_COST_MAP['Ultra'], updatedAt: '2026-12-02' },
  // Low-stock batch #1 (qty < 5)
  { id: 'b-cen-09', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'GP', quantity: 3, unit: 'عدد', expiryDate: '2028-01-15', purchasePrice: PRODUCT_COST_MAP['GP'], updatedAt: '2026-12-02' },
  // Low-stock batch #2 (qty < 5)
  { id: 'b-cen-10', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Inner B', quantity: 2, unit: 'عدد', expiryDate: '2027-11-01', purchasePrice: PRODUCT_COST_MAP['Inner B'], updatedAt: '2026-12-02' },
];

// Realistic batches in انبار رشت
const RASHT_SEED_BATCHES: ProductBatch[] = [
  { id: 'b-rsh-01', warehouseId: RASHT_WAREHOUSE_ID, productName: 'Profhilo', quantity: 19, unit: 'عدد', expiryDate: '2028-02-01', purchasePrice: PRODUCT_COST_MAP['Profhilo'], updatedAt: '2026-12-02' },
  { id: 'b-rsh-02', warehouseId: RASHT_WAREHOUSE_ID, productName: 'P.Volume', quantity: 12, unit: 'عدد', expiryDate: '2028-02-01', purchasePrice: PRODUCT_COST_MAP['P.Volume'], updatedAt: '2026-12-02' },
  { id: 'b-rsh-03', warehouseId: RASHT_WAREHOUSE_ID, productName: 'Elansse', quantity: 4, unit: 'عدد', expiryDate: '2028-05-01', purchasePrice: PRODUCT_COST_MAP['Elansse'], updatedAt: '2026-12-02' },
];

// Realistic batches in انبار گلستان
const GOLESTAN_SEED_BATCHES: ProductBatch[] = [
  { id: 'b-gol-01', warehouseId: GOLESTAN_WAREHOUSE_ID, productName: 'Profhilo', quantity: 14, unit: 'عدد', expiryDate: '2028-02-01', purchasePrice: PRODUCT_COST_MAP['Profhilo'], updatedAt: '2026-12-02' },
  { id: 'b-gol-02', warehouseId: GOLESTAN_WAREHOUSE_ID, productName: 'Dorothy', quantity: 9, unit: 'عدد', expiryDate: '2028-08-01', purchasePrice: PRODUCT_COST_MAP['Dorothy'], updatedAt: '2026-12-02' },
  { id: 'b-gol-03', warehouseId: GOLESTAN_WAREHOUSE_ID, productName: 'Densift', quantity: 7, unit: 'عدد', expiryDate: '2029-02-01', purchasePrice: PRODUCT_COST_MAP['Densift'], updatedAt: '2026-12-02' },
];

export function createInitialSeedState(): AppState {
  return {
    version: STATE_VERSION,
    warehouses: SEED_WAREHOUSES,
    users: SEED_USERS,
    productCatalog: [...MASTER_PRODUCT_CATALOG],
    suppliers: [...DEFAULT_SUPPLIERS],
    returnReasons: [...DEFAULT_RETURN_REASONS],
    batches: [
      ...CENTRAL_SEED_BATCHES,
      ...RASHT_SEED_BATCHES,
      ...SARI_SEED_BATCHES,
      ...GOLESTAN_SEED_BATCHES,
    ],
    stockInRecords: [
      {
        id: 'sin-001',
        warehouseId: CENTRAL_WAREHOUSE_ID,
        entryDate: '2026-12-02',
        source: 'OTHER_SELLERS',
        supplierName: DEFAULT_SUPPLIERS[0],
        productName: 'Profhilo',
        quantity: 45,
        unit: 'عدد',
        expiryDate: '2028-02-01',
        purchasePrice: PRODUCT_COST_MAP['Profhilo'],
        createdByUserId: 'usr-admin',
        createdByName: 'مدیر کل هولدینگ',
        createdAt: '2026-12-02T09:15:00Z',
      },
    ],
    // 1 Pending Transfer Voucher from انبار مرکزی to انبار ساری
    transferVouchers: [
      {
        id: 'trf-seed-001',
        documentNumber: 'HV-1405-1001',
        date: '2026-12-07',
        sourceWarehouseId: CENTRAL_WAREHOUSE_ID,
        destinationWarehouseId: SARI_WAREHOUSE_ID,
        status: 'PENDING',
        note: 'تکمیل موجودی هفتگی شعبه ساری',
        createdByUserId: 'usr-admin',
        createdByName: 'مدیر کل هولدینگ',
        createdAt: '2026-12-07T10:00:00Z',
        items: [
          {
            id: 'trf-item-001',
            sourceBatchId: 'b-cen-01',
            productName: 'Profhilo',
            unit: 'عدد',
            expiryDate: '2028-02-01',
            quantity: 5,
            unitPurchasePrice: PRODUCT_COST_MAP['Profhilo'],
            confirmed: false,
          },
          {
            id: 'trf-item-002',
            sourceBatchId: 'b-cen-02',
            productName: 'Stractura',
            unit: 'عدد',
            expiryDate: '2028-02-01',
            quantity: 4,
            unitPurchasePrice: PRODUCT_COST_MAP['Stractura'],
            confirmed: false,
          },
        ],
      },
    ],
    // 2 Already-Delivered Sales Invoices (ready for Customer Return lookup & P&L)
    salesInvoices: [
      {
        id: 'inv-seed-001',
        documentNumber: 'FA-1405-2001',
        date: '2026-12-04',
        sourceWarehouseId: CENTRAL_WAREHOUSE_ID,
        customerName: 'کلینیک تخصصی پوست و مو آرامیس',
        status: 'COMPLETED',
        createdByUserId: 'usr-admin',
        createdByName: 'مدیر کل هولدینگ',
        createdByRole: 'ADMIN',
        createdAt: '2026-12-04T14:20:00Z',
        items: [
          {
            id: 'inv-item-001',
            sourceBatchId: 'b-cen-01',
            productName: 'Profhilo',
            unit: 'عدد',
            expiryDate: '2028-02-01',
            quantity: 6,
            returnedQty: 0,
            unitPurchasePrice: PRODUCT_COST_MAP['Profhilo'],
            salePrice: 12100000,
            delivered: true,
            deliveredAt: '2026-12-04',
            deliveredByName: 'مدیر کل هولدینگ',
          },
          {
            id: 'inv-item-002',
            sourceBatchId: 'b-cen-03',
            productName: 'P.Volume',
            unit: 'عدد',
            expiryDate: '2028-02-01',
            quantity: 8,
            returnedQty: 0,
            unitPurchasePrice: PRODUCT_COST_MAP['P.Volume'],
            salePrice: 9650000,
            delivered: true,
            deliveredAt: '2026-12-04',
            deliveredByName: 'مدیر کل هولدینگ',
          },
        ],
      },
      {
        id: 'inv-seed-002',
        documentNumber: 'FA-1405-2002',
        date: '2026-12-06',
        sourceWarehouseId: SARI_WAREHOUSE_ID,
        customerName: 'دکتر مریم کریمی - مطب ساری',
        status: 'COMPLETED',
        createdByUserId: 'usr-sari',
        createdByName: 'مسئول انبار ساری',
        createdByRole: 'BRANCH_USER',
        createdAt: '2026-12-06T16:10:00Z',
        items: [
          {
            id: 'inv-item-003',
            sourceBatchId: 'b-sari-02',
            productName: 'Stractura',
            unit: 'عدد',
            expiryDate: '2028-02-01',
            quantity: 3,
            returnedQty: 0,
            unitPurchasePrice: PRODUCT_COST_MAP['Stractura'],
            salePrice: null, // Pending admin inline sale price entry
            delivered: true,
            deliveredAt: '2026-12-06',
            deliveredByName: 'مسئول انبار ساری',
          },
        ],
      },
    ],
    customerReturns: [],
    // 1 Sample Pending Marketer Order routed to Admin Central Cartable
    customerOrders: [
      {
        id: 'ord-seed-001',
        orderNumber: 'ORD-1405-1001',
        date: '2026-12-08',
        customerName: 'کلینیک تخصصی زیبایی نیلوفر',
        status: 'PENDING_REVIEW',
        createdByUserId: 'usr-marketer',
        createdByName: 'بازاریاب فروش',
        createdByRole: 'MARKETER',
        createdAt: '2026-12-08T11:30:00Z',
        items: [
          {
            id: 'ord-item-001',
            productName: 'Profhilo',
            requestedQty: 4,
            status: 'PENDING',
          },
          {
            id: 'ord-item-002',
            productName: 'Stractura',
            requestedQty: 3,
            status: 'PENDING',
          },
        ],
      },
    ],
    passwordResetRequests: [],
    voucherSeq: 1002,
    invoiceSeq: 2003,
    returnSeq: 3001,
    orderSeq: 1002,
  };
}
