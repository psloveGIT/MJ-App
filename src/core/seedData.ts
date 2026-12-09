import type { AppState, ProductBatch, User, Warehouse } from './types';

export const STATE_VERSION = 1;
export const CENTRAL_WAREHOUSE_ID = 'wh-central';
export const SARI_WAREHOUSE_ID = 'wh-sari';
export const TEHRAN_WAREHOUSE_ID = 'wh-tehran';
export const MASHHAD_WAREHOUSE_ID = 'wh-mashhad';

// Master Product Catalog: 37 aesthetic/medical products (Profhilo through Densift)
export const MASTER_PRODUCT_CATALOG: string[] = [
  'Profhilo',
  'Profhilo Structura',
  'Jalupro Super Hydro',
  'Jalupro Classic',
  'Jalupro HMW',
  'Jalupro Young Eye',
  'Sunekos Performa',
  'Sunekos 1200',
  'Nucleofill Strong',
  'Nucleofill Medium',
  'Nucleofill Soft Eyes',
  'Stylage M',
  'Stylage L',
  'Stylage XL',
  'Stylage Special Lips',
  'Stylage HydroMax',
  'Juvederm Voluma',
  'Juvederm Volift',
  'Juvederm Volbella',
  'Juvederm Ultra 3',
  'Juvederm Ultra 4',
  'Teosyal RHA 2',
  'Teosyal RHA 3',
  'Teosyal RHA 4',
  'Teosyal Redensity 2',
  'Restylane Lyft',
  'Restylane Kysse',
  'Belotero Balance',
  'Belotero Intense',
  'Belotero Volume',
  'Radiesse 1.5ml',
  'Sculptra',
  'Ellanse M',
  'Dysport 500U',
  'Masport 500U',
  'Karisma Rh Collagen',
  'Densift',
];

const SEED_WAREHOUSES: Warehouse[] = [
  {
    id: CENTRAL_WAREHOUSE_ID,
    name: 'انبار مرکزی',
    isCentral: true,
    city: 'مرکز توزیع',
    createdAt: '2026-01-01',
  },
  {
    id: SARI_WAREHOUSE_ID,
    name: 'انبار ساری',
    isCentral: false,
    city: 'ساری',
    createdAt: '2026-01-05',
  },
  {
    id: TEHRAN_WAREHOUSE_ID,
    name: 'انبار تهران',
    isCentral: false,
    city: 'تهران',
    createdAt: '2026-01-05',
  },
  {
    id: MASHHAD_WAREHOUSE_ID,
    name: 'انبار مشهد',
    isCentral: false,
    city: 'مشهد',
    createdAt: '2026-01-10',
  },
];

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
      TEHRAN_WAREHOUSE_ID,
      MASHHAD_WAREHOUSE_ID,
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
    id: 'usr-tehran',
    username: 'tehran_user',
    password: '123456',
    fullName: 'مسئول انبار تهران',
    role: 'BRANCH_USER',
    assignedWarehouseIds: [TEHRAN_WAREHOUSE_ID],
    mustChangePassword: true,
    createdAt: '2026-01-15',
  },
];

// 32 active batches in انبار ساری with exact product names, quantities, YYYY-MM-DD expiry dates, and Admin purchase prices
const SARI_SEED_BATCHES: ProductBatch[] = [
  { id: 'b-sari-01', warehouseId: SARI_WAREHOUSE_ID, productName: 'Profhilo', quantity: 14, unit: 'سرنگ', expiryDate: '2028-04-15', purchasePrice: 9800000, updatedAt: '2026-12-01' },
  { id: 'b-sari-02', warehouseId: SARI_WAREHOUSE_ID, productName: 'Profhilo Structura', quantity: 6, unit: 'سرنگ', expiryDate: '2028-02-20', purchasePrice: 12400000, updatedAt: '2026-12-01' },
  { id: 'b-sari-03', warehouseId: SARI_WAREHOUSE_ID, productName: 'Jalupro Super Hydro', quantity: 11, unit: 'سرنگ', expiryDate: '2027-11-30', purchasePrice: 8200000, updatedAt: '2026-12-01' },
  { id: 'b-sari-04', warehouseId: SARI_WAREHOUSE_ID, productName: 'Jalupro Classic', quantity: 9, unit: 'بسته', expiryDate: '2027-09-10', purchasePrice: 6900000, updatedAt: '2026-12-01' },
  { id: 'b-sari-05', warehouseId: SARI_WAREHOUSE_ID, productName: 'Jalupro HMW', quantity: 4, unit: 'بسته', expiryDate: '2027-08-25', purchasePrice: 7400000, updatedAt: '2026-12-01' },
  { id: 'b-sari-06', warehouseId: SARI_WAREHOUSE_ID, productName: 'Jalupro Young Eye', quantity: 12, unit: 'سرنگ', expiryDate: '2028-01-18', purchasePrice: 6100000, updatedAt: '2026-12-01' },
  { id: 'b-sari-07', warehouseId: SARI_WAREHOUSE_ID, productName: 'Sunekos Performa', quantity: 8, unit: 'ویال', expiryDate: '2027-10-12', purchasePrice: 5400000, updatedAt: '2026-12-01' },
  { id: 'b-sari-08', warehouseId: SARI_WAREHOUSE_ID, productName: 'Sunekos 1200', quantity: 7, unit: 'ویال', expiryDate: '2027-12-05', purchasePrice: 6300000, updatedAt: '2026-12-01' },
  { id: 'b-sari-09', warehouseId: SARI_WAREHOUSE_ID, productName: 'Nucleofill Strong', quantity: 10, unit: 'سرنگ', expiryDate: '2028-03-22', purchasePrice: 8700000, updatedAt: '2026-12-01' },
  { id: 'b-sari-10', warehouseId: SARI_WAREHOUSE_ID, productName: 'Nucleofill Medium', quantity: 6, unit: 'سرنگ', expiryDate: '2027-11-15', purchasePrice: 7900000, updatedAt: '2026-12-01' },
  { id: 'b-sari-11', warehouseId: SARI_WAREHOUSE_ID, productName: 'Nucleofill Soft Eyes', quantity: 9, unit: 'سرنگ', expiryDate: '2028-05-01', purchasePrice: 7600000, updatedAt: '2026-12-01' },
  { id: 'b-sari-12', warehouseId: SARI_WAREHOUSE_ID, productName: 'Stylage M', quantity: 18, unit: 'سرنگ', expiryDate: '2028-06-30', purchasePrice: 6400000, updatedAt: '2026-12-01' },
  { id: 'b-sari-13', warehouseId: SARI_WAREHOUSE_ID, productName: 'Stylage L', quantity: 15, unit: 'سرنگ', expiryDate: '2028-06-30', purchasePrice: 6750000, updatedAt: '2026-12-01' },
  { id: 'b-sari-14', warehouseId: SARI_WAREHOUSE_ID, productName: 'Stylage XL', quantity: 12, unit: 'سرنگ', expiryDate: '2028-04-20', purchasePrice: 7200000, updatedAt: '2026-12-01' },
  { id: 'b-sari-15', warehouseId: SARI_WAREHOUSE_ID, productName: 'Stylage Special Lips', quantity: 10, unit: 'سرنگ', expiryDate: '2028-01-10', purchasePrice: 6600000, updatedAt: '2026-12-01' },
  { id: 'b-sari-16', warehouseId: SARI_WAREHOUSE_ID, productName: 'Stylage HydroMax', quantity: 5, unit: 'سرنگ', expiryDate: '2027-07-19', purchasePrice: 6150000, updatedAt: '2026-12-01' },
  { id: 'b-sari-17', warehouseId: SARI_WAREHOUSE_ID, productName: 'Juvederm Voluma', quantity: 8, unit: 'سرنگ', expiryDate: '2028-03-08', purchasePrice: 11200000, updatedAt: '2026-12-01' },
  { id: 'b-sari-18', warehouseId: SARI_WAREHOUSE_ID, productName: 'Juvederm Volift', quantity: 7, unit: 'سرنگ', expiryDate: '2028-02-14', purchasePrice: 10800000, updatedAt: '2026-12-01' },
  { id: 'b-sari-19', warehouseId: SARI_WAREHOUSE_ID, productName: 'Juvederm Volbella', quantity: 3, unit: 'سرنگ', expiryDate: '2027-09-28', purchasePrice: 10500000, updatedAt: '2026-12-01' },
  { id: 'b-sari-20', warehouseId: SARI_WAREHOUSE_ID, productName: 'Juvederm Ultra 3', quantity: 11, unit: 'سرنگ', expiryDate: '2028-05-12', purchasePrice: 9100000, updatedAt: '2026-12-01' },
  { id: 'b-sari-21', warehouseId: SARI_WAREHOUSE_ID, productName: 'Juvederm Ultra 4', quantity: 9, unit: 'سرنگ', expiryDate: '2028-05-12', purchasePrice: 9400000, updatedAt: '2026-12-01' },
  { id: 'b-sari-22', warehouseId: SARI_WAREHOUSE_ID, productName: 'Teosyal RHA 2', quantity: 10, unit: 'سرنگ', expiryDate: '2027-12-20', purchasePrice: 8900000, updatedAt: '2026-12-01' },
  { id: 'b-sari-23', warehouseId: SARI_WAREHOUSE_ID, productName: 'Teosyal RHA 3', quantity: 8, unit: 'سرنگ', expiryDate: '2027-12-20', purchasePrice: 9200000, updatedAt: '2026-12-01' },
  { id: 'b-sari-24', warehouseId: SARI_WAREHOUSE_ID, productName: 'Teosyal RHA 4', quantity: 6, unit: 'سرنگ', expiryDate: '2028-01-30', purchasePrice: 9600000, updatedAt: '2026-12-01' },
  { id: 'b-sari-25', warehouseId: SARI_WAREHOUSE_ID, productName: 'Teosyal Redensity 2', quantity: 13, unit: 'سرنگ', expiryDate: '2028-07-04', purchasePrice: 9500000, updatedAt: '2026-12-01' },
  { id: 'b-sari-26', warehouseId: SARI_WAREHOUSE_ID, productName: 'Restylane Lyft', quantity: 7, unit: 'سرنگ', expiryDate: '2027-10-22', purchasePrice: 8400000, updatedAt: '2026-12-01' },
  { id: 'b-sari-27', warehouseId: SARI_WAREHOUSE_ID, productName: 'Restylane Kysse', quantity: 9, unit: 'سرنگ', expiryDate: '2028-02-05', purchasePrice: 8600000, updatedAt: '2026-12-01' },
  { id: 'b-sari-28', warehouseId: SARI_WAREHOUSE_ID, productName: 'Belotero Balance', quantity: 10, unit: 'سرنگ', expiryDate: '2027-11-08', purchasePrice: 7800000, updatedAt: '2026-12-01' },
  { id: 'b-sari-29', warehouseId: SARI_WAREHOUSE_ID, productName: 'Belotero Intense', quantity: 6, unit: 'سرنگ', expiryDate: '2027-10-14', purchasePrice: 8100000, updatedAt: '2026-12-01' },
  { id: 'b-sari-30', warehouseId: SARI_WAREHOUSE_ID, productName: 'Radiesse 1.5ml', quantity: 5, unit: 'سرنگ', expiryDate: '2028-03-17', purchasePrice: 13500000, updatedAt: '2026-12-01' },
  { id: 'b-sari-31', warehouseId: SARI_WAREHOUSE_ID, productName: 'Dysport 500U', quantity: 16, unit: 'ویال', expiryDate: '2027-08-30', purchasePrice: 11800000, updatedAt: '2026-12-01' },
  { id: 'b-sari-32', warehouseId: SARI_WAREHOUSE_ID, productName: 'Densift', quantity: 8, unit: 'سرنگ', expiryDate: '2028-06-15', purchasePrice: 7300000, updatedAt: '2026-12-01' },
];

// 10 sample batches in انبار مرکزی:
// - 2 batches expiring within 4 months of 2026-12-08 (2027-02-15 and 2027-03-10)
// - 2 batches with quantity < 5 (qty 3 and qty 2)
const CENTRAL_SEED_BATCHES: ProductBatch[] = [
  { id: 'b-cen-01', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Profhilo', quantity: 42, unit: 'سرنگ', expiryDate: '2028-04-15', purchasePrice: 9800000, updatedAt: '2026-12-02' },
  { id: 'b-cen-02', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Jalupro Super Hydro', quantity: 28, unit: 'سرنگ', expiryDate: '2027-11-30', purchasePrice: 8200000, updatedAt: '2026-12-02' },
  { id: 'b-cen-03', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Stylage M', quantity: 50, unit: 'سرنگ', expiryDate: '2028-06-30', purchasePrice: 6400000, updatedAt: '2026-12-02' },
  { id: 'b-cen-04', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Juvederm Voluma', quantity: 22, unit: 'سرنگ', expiryDate: '2028-03-08', purchasePrice: 11200000, updatedAt: '2026-12-02' },
  { id: 'b-cen-05', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Dysport 500U', quantity: 35, unit: 'ویال', expiryDate: '2027-08-30', purchasePrice: 11800000, updatedAt: '2026-12-02' },
  { id: 'b-cen-06', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Teosyal Redensity 2', quantity: 18, unit: 'سرنگ', expiryDate: '2028-07-04', purchasePrice: 9500000, updatedAt: '2026-12-02' },
  // Near-expiry batch #1 (< 4 months from 2026-12-08)
  { id: 'b-cen-07', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Sunekos Performa', quantity: 12, unit: 'ویال', expiryDate: '2027-02-15', purchasePrice: 5400000, updatedAt: '2026-12-02' },
  // Near-expiry batch #2 (< 4 months from 2026-12-08)
  { id: 'b-cen-08', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Masport 500U', quantity: 14, unit: 'ویال', expiryDate: '2027-03-10', purchasePrice: 4800000, updatedAt: '2026-12-02' },
  // Low-stock batch #1 (qty < 5)
  { id: 'b-cen-09', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Sculptra', quantity: 3, unit: 'ویال', expiryDate: '2028-01-25', purchasePrice: 15600000, updatedAt: '2026-12-02' },
  // Low-stock batch #2 (qty < 5)
  { id: 'b-cen-10', warehouseId: CENTRAL_WAREHOUSE_ID, productName: 'Karisma Rh Collagen', quantity: 2, unit: 'سرنگ', expiryDate: '2027-10-18', purchasePrice: 9300000, updatedAt: '2026-12-02' },
];

// A couple of starter batches in Tehran so switching to Tehran shows real multi-branch matrix comparison
const TEHRAN_SEED_BATCHES: ProductBatch[] = [
  { id: 'b-teh-01', warehouseId: TEHRAN_WAREHOUSE_ID, productName: 'Profhilo', quantity: 19, unit: 'سرنگ', expiryDate: '2028-04-15', purchasePrice: 9800000, updatedAt: '2026-12-02' },
  { id: 'b-teh-02', warehouseId: TEHRAN_WAREHOUSE_ID, productName: 'Stylage M', quantity: 12, unit: 'سرنگ', expiryDate: '2028-06-30', purchasePrice: 6400000, updatedAt: '2026-12-02' },
  { id: 'b-teh-03', warehouseId: TEHRAN_WAREHOUSE_ID, productName: 'Dysport 500U', quantity: 4, unit: 'ویال', expiryDate: '2027-08-30', purchasePrice: 11800000, updatedAt: '2026-12-02' },
];

export function createInitialSeedState(): AppState {
  return {
    version: STATE_VERSION,
    warehouses: SEED_WAREHOUSES,
    users: SEED_USERS,
    productCatalog: [...MASTER_PRODUCT_CATALOG],
    batches: [
      ...CENTRAL_SEED_BATCHES,
      ...SARI_SEED_BATCHES,
      ...TEHRAN_SEED_BATCHES,
    ],
    stockInRecords: [
      {
        id: 'sin-001',
        warehouseId: CENTRAL_WAREHOUSE_ID,
        entryDate: '2026-12-02',
        source: 'OTHER_SELLERS',
        sourceNote: 'تامین‌کننده اصلی تجهیزات زیبایی',
        productName: 'Profhilo',
        quantity: 42,
        unit: 'سرنگ',
        expiryDate: '2028-04-15',
        purchasePrice: 9800000,
        createdByUserId: 'usr-admin',
        createdByName: 'مدیر کل هولدینگ',
        createdAt: '2026-12-02T09:15:00Z',
      },
      {
        id: 'sin-002',
        warehouseId: CENTRAL_WAREHOUSE_ID,
        entryDate: '2026-12-03',
        source: 'OTHER_SELLERS',
        sourceNote: 'پخش رسمی فیلر',
        productName: 'Stylage M',
        quantity: 50,
        unit: 'سرنگ',
        expiryDate: '2028-06-30',
        purchasePrice: 6400000,
        createdByUserId: 'usr-admin',
        createdByName: 'مدیر کل هولدینگ',
        createdAt: '2026-12-03T11:30:00Z',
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
            unit: 'سرنگ',
            expiryDate: '2028-04-15',
            quantity: 5,
            unitPurchasePrice: 9800000,
            confirmed: false,
          },
          {
            id: 'trf-item-002',
            sourceBatchId: 'b-cen-02',
            productName: 'Jalupro Super Hydro',
            unit: 'سرنگ',
            expiryDate: '2027-11-30',
            quantity: 4,
            unitPurchasePrice: 8200000,
            confirmed: false,
          },
        ],
      },
    ],
    // Delivered sales invoices for P&L: 1 Admin-priced + 1 Branch-initiated (salePrice: null)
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
            unit: 'سرنگ',
            expiryDate: '2028-04-15',
            quantity: 6,
            unitPurchasePrice: 9800000,
            salePrice: 12100000,
            delivered: true,
            deliveredAt: '2026-12-04',
            deliveredByName: 'مدیر کل هولدینگ',
          },
          {
            id: 'inv-item-002',
            sourceBatchId: 'b-cen-03',
            productName: 'Stylage M',
            unit: 'سرنگ',
            expiryDate: '2028-06-30',
            quantity: 8,
            unitPurchasePrice: 6400000,
            salePrice: 8150000,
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
            sourceBatchId: 'b-sari-12',
            productName: 'Stylage M',
            unit: 'سرنگ',
            expiryDate: '2028-06-30',
            quantity: 3,
            unitPurchasePrice: 6400000,
            salePrice: null, // Pending admin sale price entry (Refinement #2)
            delivered: true,
            deliveredAt: '2026-12-06',
            deliveredByName: 'مسئول انبار ساری',
          },
        ],
      },
    ],
    passwordResetRequests: [],
    voucherSeq: 1002,
    invoiceSeq: 2003,
  };
}
