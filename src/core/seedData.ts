import type { AppState, ProductBatch, User, Warehouse } from './types';

export const STATE_VERSION = 7;
export const CENTRAL_WAREHOUSE_ID = 'wh-central';
export const RASHT_WAREHOUSE_ID = 'wh-rasht';
export const SARI_WAREHOUSE_ID = 'wh-sari';
export const GOLESTAN_WAREHOUSE_ID = 'wh-golestan';

export const SEED_SHAMSI_DATE = '1405/09/18';

// Exact 38 canonical real products in the master catalog (strictly as provided — zero duplicates or invented products)
export const MASTER_PRODUCT_CATALOG: string[] = [
  'Profhilo',
  'Stractura',
  'Ev',
  'Lv',
  'Sv',
  'Sr',
  'Gp',
  'Algeness DF',
  'Algeness VL',
  'P.classic',
  'P.volume',
  'P.booster',
  'P.refresh',
  'P.hair',
  'P.rad',
  'P.shine',
  'P.tight',
  'Perfectha Sub',
  'Perfectha Deep',
  'Perfectha Fine',
  'Elansse',
  'Revofil Ultra',
  'Revofil Plus',
  'Revofil Fine',
  'Hairfiller',
  'Prostrolane Natural-B',
  'Prostrolane Blanc-B',
  'Prostrolane Inner-B',
  'Hyafilia S',
  'Hyafilia M',
  'Hyafilia V',
  'Hyafilia I',
  'Impact',
  'Dorothy',
  'Silhouette Soft 12 cone',
  'Lanluma',
  'P.densify',
  'P.silk',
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

export const DEFAULT_UNITS: string[] = ['عدد', 'بسته', 'سرنگ', 'ویال', 'جعبه'];

// Exact 4 warehouses with custom 2-letter Latin prefix codes
const SEED_WAREHOUSES: Warehouse[] = [
  {
    id: CENTRAL_WAREHOUSE_ID,
    name: 'انبار مرکزی (نوشهر)',
    code: 'MJ',
    columnHeader: 'موجودی مرکزی (نوشهر)',
    isCentral: true,
    city: 'نوشهر',
    createdAt: '1404/10/11',
  },
  {
    id: SARI_WAREHOUSE_ID,
    name: 'انبار ساری',
    code: 'SA',
    columnHeader: 'موجودی ساری',
    isCentral: false,
    city: 'ساری',
    createdAt: '1404/10/15',
  },
  {
    id: RASHT_WAREHOUSE_ID,
    name: 'انبار رشت',
    code: 'RA',
    columnHeader: 'موجودی رشت',
    isCentral: false,
    city: 'رشت',
    createdAt: '1404/10/15',
  },
  {
    id: GOLESTAN_WAREHOUSE_ID,
    name: 'انبار گلستان (علی‌آباد)',
    code: 'AL',
    columnHeader: 'موجودی گلستان (علی‌آباد)',
    isCentral: false,
    city: 'علی‌آباد',
    createdAt: '1404/10/20',
  },
];

// Exact 5 demo accounts
const SEED_USERS: User[] = [
  {
    id: 'usr-admin',
    username: 'admin',
    password: 'admin123',
    fullName: 'مدیر کل هولدینگ',
    role: 'ADMIN',
    assignedWarehouseIds: [
      CENTRAL_WAREHOUSE_ID,
      SARI_WAREHOUSE_ID,
      RASHT_WAREHOUSE_ID,
      GOLESTAN_WAREHOUSE_ID,
    ],
    mustChangePassword: false,
    createdAt: '1404/10/11',
  },
  {
    id: 'usr-sari',
    username: 'sari_user',
    password: '123456',
    fullName: 'مسئول انبار ساری',
    role: 'BRANCH_USER',
    assignedWarehouseIds: [SARI_WAREHOUSE_ID],
    mustChangePassword: true,
    createdAt: '1404/10/22',
  },
  {
    id: 'usr-rasht',
    username: 'rasht_user',
    password: '123456',
    fullName: 'مسئول انبار رشت',
    role: 'BRANCH_USER',
    assignedWarehouseIds: [RASHT_WAREHOUSE_ID],
    mustChangePassword: true,
    createdAt: '1404/10/25',
  },
  {
    id: 'usr-golestan',
    username: 'golestan_user',
    password: '123456',
    fullName: 'مسئول انبار گلستان (علی‌آباد)',
    role: 'BRANCH_USER',
    assignedWarehouseIds: [GOLESTAN_WAREHOUSE_ID],
    mustChangePassword: true,
    createdAt: '1404/10/28',
  },
  {
    id: 'usr-marketer',
    username: 'marketer_user',
    password: '123456',
    fullName: 'بازاریاب فروش',
    role: 'MARKETER',
    assignedWarehouseIds: [],
    mustChangePassword: true,
    createdAt: '1404/10/30',
  },
];

interface RawInventoryRow {
  product: string;
  expiryDate: string; // STRICTLY Gregorian
  qty: number;
}

// Exact 44 real rows for انبار ساری (Total: 667)
const SARI_RAW_ROWS: RawInventoryRow[] = [
  { product: 'Profhilo', expiryDate: '2028-02', qty: 73 },
  { product: 'Stractura', expiryDate: '2028-02', qty: 35 },
  { product: 'Ev', expiryDate: '2027-09', qty: 15 },
  { product: 'Lv', expiryDate: '2027-09', qty: 2 },
  { product: 'Sv', expiryDate: '2027-04', qty: 5 },
  { product: 'Sr', expiryDate: '', qty: 0 },
  { product: 'Gp', expiryDate: '2027-03', qty: 3 },
  { product: 'Algeness DF', expiryDate: '', qty: 0 },
  { product: 'Algeness VL', expiryDate: '', qty: 0 },
  { product: 'P.classic', expiryDate: '2028-04', qty: 45 },
  { product: 'P.volume', expiryDate: '2027-11', qty: 6 },
  { product: 'P.volume', expiryDate: '2028-02', qty: 64 },
  { product: 'P.booster', expiryDate: '', qty: 0 },
  { product: 'P.refresh', expiryDate: '2029-07', qty: 21 },
  { product: 'P.hair', expiryDate: '2027-07', qty: 0 },
  { product: 'P.rad', expiryDate: '2028-07', qty: 3 },
  { product: 'P.rad', expiryDate: '2029-07', qty: 22 },
  { product: 'P.shine', expiryDate: '2028-04', qty: 6 },
  { product: 'P.shine', expiryDate: '2028-11', qty: 4 },
  { product: 'P.tight', expiryDate: '', qty: 0 },
  { product: 'Perfectha Sub', expiryDate: '2027-06', qty: 23 },
  { product: 'Perfectha Sub', expiryDate: '2027-05', qty: 2 },
  { product: 'Perfectha Deep', expiryDate: '2027-05', qty: 27 },
  { product: 'Perfectha Fine', expiryDate: '2028-04', qty: 35 },
  { product: 'Elansse', expiryDate: '2028-05', qty: 25 },
  { product: 'Revofil Ultra', expiryDate: '2027-09', qty: 48 },
  { product: 'Revofil Plus', expiryDate: '2027-04', qty: 33 },
  { product: 'Revofil Fine', expiryDate: '2027-03', qty: 0 },
  { product: 'Hairfiller', expiryDate: '2027-04', qty: 44 },
  { product: 'Prostrolane Natural-B', expiryDate: '2027-04', qty: 16 },
  { product: 'Prostrolane Natural-B', expiryDate: '2027-12', qty: 10 },
  { product: 'Prostrolane Blanc-B', expiryDate: '2028-05', qty: 7 },
  { product: 'Prostrolane Blanc-B', expiryDate: '2028-06', qty: 19 },
  { product: 'Prostrolane Inner-B', expiryDate: '2027-03', qty: 1 },
  { product: 'Hyafilia S', expiryDate: '', qty: 0 },
  { product: 'Hyafilia M', expiryDate: '', qty: 0 },
  { product: 'Hyafilia V', expiryDate: '', qty: 0 },
  { product: 'Hyafilia I', expiryDate: '', qty: 0 },
  { product: 'Impact', expiryDate: '2027-04', qty: 0 },
  { product: 'Impact', expiryDate: '2028-11', qty: 10 },
  { product: 'Dorothy', expiryDate: '2028-08', qty: 14 },
  { product: 'Silhouette Soft 12 cone', expiryDate: '2027-10', qty: 3 },
  { product: 'Lanluma', expiryDate: '2028-05', qty: 15 },
  { product: 'P.densify', expiryDate: '2029-02', qty: 31 },
];

// Exact 19 real rows for انبار رشت (Total: 185)
const RASHT_RAW_ROWS: RawInventoryRow[] = [
  { product: 'Profhilo', expiryDate: '2028-02', qty: 44 },
  { product: 'Stractura', expiryDate: '2028-02', qty: 15 },
  { product: 'Ev', expiryDate: '2027-09', qty: 2 },
  { product: 'Lv', expiryDate: '2027-09', qty: 3 },
  { product: 'Sv', expiryDate: '2027-04', qty: 2 },
  { product: 'Gp', expiryDate: '2027-03', qty: 1 },
  { product: 'P.classic', expiryDate: '2028-04', qty: 25 },
  { product: 'P.volume', expiryDate: '2027-11', qty: 13 },
  { product: 'P.volume', expiryDate: '2028-02', qty: 25 },
  { product: 'P.refresh', expiryDate: '2028-11', qty: 8 },
  { product: 'P.hair', expiryDate: '2027-07', qty: 0 },
  { product: 'P.rad', expiryDate: '2028-07', qty: 3 },
  { product: 'P.rad', expiryDate: '2029-07', qty: 20 },
  { product: 'P.shine', expiryDate: '2028-04', qty: 1 },
  { product: 'P.shine', expiryDate: '2028-11', qty: 10 },
  { product: 'P.tight', expiryDate: '2028-07', qty: 1 },
  { product: 'P.tight', expiryDate: '2028-11', qty: 3 },
  { product: 'P.densify', expiryDate: '2029-02', qty: 9 },
  { product: 'P.silk', expiryDate: '2029-01', qty: 0 },
];

// Exact 40 real rows for انبار گلستان (علی‌آباد) (Total: 342)
const GOLESTAN_RAW_ROWS: RawInventoryRow[] = [
  { product: 'Profhilo', expiryDate: '2028-02', qty: 9 },
  { product: 'Stractura', expiryDate: '2027-11', qty: 3 },
  { product: 'Ev', expiryDate: '2027-09', qty: 2 },
  { product: 'Lv', expiryDate: '2027-09', qty: 2 },
  { product: 'Sv', expiryDate: '2027-04', qty: 2 },
  { product: 'Gp', expiryDate: '2027-03', qty: 2 },
  { product: 'Algeness DF', expiryDate: '', qty: 0 },
  { product: 'Algeness VL', expiryDate: '', qty: 0 },
  { product: 'Lanluma', expiryDate: '', qty: 0 },
  { product: 'P.classic', expiryDate: '2028-04', qty: 14 },
  { product: 'P.volume', expiryDate: '2027-10', qty: 24 },
  { product: 'P.densify', expiryDate: '2029-02', qty: 15 },
  { product: 'P.booster', expiryDate: '', qty: 0 },
  { product: 'P.refresh', expiryDate: '2029-07', qty: 12 },
  { product: 'P.hair', expiryDate: '', qty: 0 },
  { product: 'P.rad', expiryDate: '2029-07', qty: 19 },
  { product: 'P.shine', expiryDate: '2028-04', qty: 5 },
  { product: 'P.shine', expiryDate: '2028-11', qty: 10 },
  { product: 'P.tight', expiryDate: '2028-11', qty: 5 },
  { product: 'Perfectha Sub', expiryDate: '2027-05-31', qty: 23 },
  { product: 'Perfectha Fine', expiryDate: '2028-04-30', qty: 5 },
  { product: 'Perfectha Deep', expiryDate: '2027-05-31', qty: 14 },
  { product: 'Elansse', expiryDate: '2027-07-11', qty: 13 },
  { product: 'Elansse', expiryDate: '2028-05', qty: 30 },
  { product: 'Revofil Ultra', expiryDate: '2027-07-21', qty: 13 },
  { product: 'Revofil Ultra', expiryDate: '2027-09-08', qty: 12 },
  { product: 'Revofil Plus', expiryDate: '2027-02-10', qty: 6 },
  { product: 'Revofil Plus', expiryDate: '2027-04-21', qty: 10 },
  { product: 'Hairfiller', expiryDate: '2027-04-06', qty: 28 },
  { product: 'Prostrolane Natural-B', expiryDate: '2027-04-27', qty: 17 },
  { product: 'Prostrolane Inner-B', expiryDate: '', qty: 0 },
  { product: 'Prostrolane Blanc-B', expiryDate: '2027-05-06', qty: 3 },
  { product: 'Prostrolane Blanc-B', expiryDate: '2027-06-08', qty: 20 },
  { product: 'Hyafilia S', expiryDate: '', qty: 0 },
  { product: 'Hyafilia M', expiryDate: '', qty: 0 },
  { product: 'Hyafilia V', expiryDate: '', qty: 0 },
  { product: 'Hyafilia I', expiryDate: '', qty: 0 },
  { product: 'Impact', expiryDate: '2027-04-08', qty: 15 },
  { product: 'Dorothy', expiryDate: '2028-08-04', qty: 4 },
  { product: 'Silhouette Soft 12 cone', expiryDate: '2027-10', qty: 5 },
];

function buildWarehouseBatches(
  warehouseId: string,
  prefix: string,
  rows: RawInventoryRow[],
): ProductBatch[] {
  return rows.map((row, idx) => {
    const id = `${prefix}-${String(idx + 1).padStart(2, '0')}`;
    return {
      id,
      warehouseId,
      productName: row.product,
      totalIn: row.qty,
      totalOut: 0,
      quantity: row.qty,
      unit: 'عدد',
      expiryDate: row.expiryDate,
      purchasePrice: 0,
      updatedAt: SEED_SHAMSI_DATE,
      history: [
        {
          id: `hist-open-${id}`,
          date: SEED_SHAMSI_DATE,
          eventType: 'OPENING',
          counterparty: 'موجودی اولیه',
          inQty: row.qty,
          outQty: 0,
          documentNumber: '—',
          balanceAfter: row.qty,
          note: 'موجودی اولیه ثبت‌شده در انبار',
          createdAt: '2026-12-09T00:00:00.000Z',
        },
      ],
    };
  });
}

const SARI_SEED_BATCHES: ProductBatch[] = buildWarehouseBatches(
  SARI_WAREHOUSE_ID,
  'b-sari',
  SARI_RAW_ROWS,
);
const RASHT_SEED_BATCHES: ProductBatch[] = buildWarehouseBatches(
  RASHT_WAREHOUSE_ID,
  'b-rsh',
  RASHT_RAW_ROWS,
);
const GOLESTAN_SEED_BATCHES: ProductBatch[] = buildWarehouseBatches(
  GOLESTAN_WAREHOUSE_ID,
  'b-gol',
  GOLESTAN_RAW_ROWS,
);

/**
 * Clean v7 seed state:
 * - انبار مرکزی (نوشهر) [MJ] starts completely EMPTY (0 batches)
 * - Exact 38 canonical products unified across all warehouses
 * - Only the exact real inventory lists for Sari [SA] (44 rows / 667), Rasht [RA] (19 rows / 185), Golestan [AL] (40 rows / 342)
 * - Every batch tracks totalIn, totalOut, quantity = totalIn - totalOut, and chronological history[]
 * - Custom document sequences start at 1 (formatted 0001)
 */
export function createInitialSeedState(): AppState {
  return {
    version: STATE_VERSION,
    warehouses: SEED_WAREHOUSES,
    users: SEED_USERS,
    customers: [],
    productCatalog: [...MASTER_PRODUCT_CATALOG],
    suppliers: [...DEFAULT_SUPPLIERS],
    returnReasons: [...DEFAULT_RETURN_REASONS],
    units: [...DEFAULT_UNITS],
    batches: [
      ...SARI_SEED_BATCHES,
      ...RASHT_SEED_BATCHES,
      ...GOLESTAN_SEED_BATCHES,
    ],
    stockInRecords: [],
    transferVouchers: [],
    salesInvoices: [],
    customerReturns: [],
    customerOrders: [],
    checksDocs: [],
    passwordResetRequests: [],
    voucherSeq: 1,
    invoiceSeq: 1,
    returnSeq: 1,
    orderSeq: 1,
  };
}
