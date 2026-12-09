import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  Info,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react';
import { ManageableSelect } from '../components/ManageableSelect';
import { ShamsiDatePicker } from '../components/ShamsiDatePicker';
import { useApp } from '../context/AppContext';
import {
  formatExpiryDisplay,
  formatNumber,
  formatToman,
  getAvailableQty,
  getRemainingReturnableQty,
  getTodayShamsiDate,
} from '../core/domainLogic';
import {
  STOCK_IN_SOURCE_LABELS,
  type CustomerReturnDocument,
  type PluginComponentProps,
  type StockInSource,
} from '../core/types';
import { formatShamsiDisplay } from '../utils/jalali';

export const StockInPlugin: React.FC<PluginComponentProps> = ({
  activeWarehouse,
  currentUser,
  onOpenPrint,
}) => {
  const {
    state,
    addProduct,
    renameProduct,
    deleteProduct,
    addSupplier,
    renameSupplier,
    deleteSupplier,
    addReturnReason,
    renameReturnReason,
    deleteReturnReason,
    addUnit,
    renameUnit,
    deleteUnit,
    submitStockIn,
    submitTransfer,
    submitCustomerReturn,
  } = useApp();
  const isAdmin = currentUser.role === 'ADMIN';
  const isCentralAdmin = activeWarehouse.isCentral && isAdmin;

  const [entryDate, setEntryDate] = useState(getTodayShamsiDate());
  const [source, setSource] = useState<StockInSource>('OTHER_SELLERS');

  // --- CASE A: OTHER_SELLERS state ---
  const [selectedSupplier, setSelectedSupplier] = useState(state.suppliers[0] ?? '');
  const [selectedProduct, setSelectedProduct] = useState(
    state.productCatalog[0] ?? 'Profhilo',
  );
  const [quantity, setQuantity] = useState('10');
  const [unit, setUnit] = useState((state.units ?? ['عدد'])[0] ?? 'عدد');
  const [expiryDate, setExpiryDate] = useState('2028-02-01'); // STRICTLY Gregorian
  const [purchasePrice, setPurchasePrice] = useState('');

  // --- CASE B: OTHER_WAREHOUSES state ---
  const otherWarehouses = useMemo(
    () => state.warehouses.filter((w) => w.id !== activeWarehouse.id),
    [state.warehouses, activeWarehouse.id],
  );
  const [fromWarehouseId, setFromWarehouseId] = useState<string>(
    otherWarehouses[0]?.id ?? '',
  );
  const [batchQuery, setBatchQuery] = useState('');
  const [selectedSourceBatchId, setSelectedSourceBatchId] = useState<string>('');
  const [transferQty, setTransferQty] = useState('1');
  const [transferNote, setTransferNote] = useState('');

  // --- CASE C: CUSTOMER_RETURN state (2-step: Customer -> Customer's Delivered Invoices -> Items) ---
  const [selectedReturnCustomerKey, setSelectedReturnCustomerKey] = useState<string>('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [returnQuantities, setReturnQuantities] = useState<Record<string, string>>({});
  const [selectedReturnItems, setSelectedReturnItems] = useState<Record<string, boolean>>({});
  const [selectedReason, setSelectedReason] = useState<string>(
    state.returnReasons[0] ?? 'انصراف از خرید',
  );
  const [lastCreatedReturn, setLastCreatedReturn] =
    useState<CustomerReturnDocument | null>(null);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // --- Stock-In Report Modal ("گزارش ورودی‌ها") ---
  const [reportOpen, setReportOpen] = useState(false);
  const [reportWarehouseId, setReportWarehouseId] = useState<string>(
    isCentralAdmin ? 'ALL' : activeWarehouse.id,
  );
  const [reportProductFilter, setReportProductFilter] = useState('');
  const [reportSourceFilter, setReportSourceFilter] = useState<string>('ALL');
  const [reportCounterpartyFilter, setReportCounterpartyFilter] = useState('');
  const [reportStartDate, setReportStartDate] = useState('');
  const [reportEndDate, setReportEndDate] = useState('');

  const whNameMap = useMemo(
    () => new Map(state.warehouses.map((w) => [w.id, w.name])),
    [state.warehouses],
  );

  useEffect(() => {
    if (!otherWarehouses.some((w) => w.id === fromWarehouseId)) {
      setFromWarehouseId(otherWarehouses[0]?.id ?? '');
    }
  }, [otherWarehouses, fromWarehouseId]);

  useEffect(() => {
    setReportWarehouseId(isCentralAdmin ? 'ALL' : activeWarehouse.id);
  }, [isCentralAdmin, activeWarehouse.id]);

  // --- CASE B memos ---
  const sourceWarehouseBatches = useMemo(() => {
    const q = batchQuery.trim().toLowerCase();
    return state.batches
      .filter((b) => b.warehouseId === fromWarehouseId)
      .map((b) => ({
        batch: b,
        available: getAvailableQty(b, state.transferVouchers, state.salesInvoices),
      }))
      .filter((entry) => entry.available > 0)
      .filter(
        (entry) =>
          !q ||
          entry.batch.productName.toLowerCase().includes(q) ||
          entry.batch.expiryDate.includes(q),
      )
      .sort((a, b) => a.batch.productName.localeCompare(b.batch.productName, 'en'));
  }, [state.batches, state.transferVouchers, state.salesInvoices, fromWarehouseId, batchQuery]);

  useEffect(() => {
    if (!sourceWarehouseBatches.some((e) => e.batch.id === selectedSourceBatchId)) {
      setSelectedSourceBatchId(sourceWarehouseBatches[0]?.batch.id ?? '');
      setTransferQty('1');
    }
  }, [sourceWarehouseBatches, selectedSourceBatchId]);

  const activeSourceBatchEntry = useMemo(
    () => sourceWarehouseBatches.find((e) => e.batch.id === selectedSourceBatchId) ?? null,
    [sourceWarehouseBatches, selectedSourceBatchId],
  );

  // --- CASE C memos (2-step Customer -> Customer's Delivered Invoices) ---
  const deliveredInvoices = useMemo(() => {
    return state.salesInvoices.filter((inv) => inv.items.some((it) => it.delivered));
  }, [state.salesInvoices]);

  const returnCustomerOptions = useMemo(() => {
    const map = new Map<
      string,
      { key: string; name: string; shortCode?: string; invoiceCount: number }
    >();
    for (const inv of deliveredInvoices) {
      const key = inv.customerId || `name:${inv.customerName.trim().toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.invoiceCount += 1;
      } else {
        map.set(key, {
          key,
          name: inv.customerName,
          shortCode: inv.customerShortCode,
          invoiceCount: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'fa'));
  }, [deliveredInvoices]);

  const invoicesForSelectedCustomer = useMemo(() => {
    if (!selectedReturnCustomerKey) return [];
    return deliveredInvoices.filter((inv) => {
      const key = inv.customerId || `name:${inv.customerName.trim().toLowerCase()}`;
      return key === selectedReturnCustomerKey;
    });
  }, [deliveredInvoices, selectedReturnCustomerKey]);

  const selectedInvoice = useMemo(
    () => invoicesForSelectedCustomer.find((inv) => inv.id === selectedInvoiceId) ?? null,
    [invoicesForSelectedCustomer, selectedInvoiceId],
  );

  const handleSelectReturnCustomer = (custKey: string) => {
    setSelectedReturnCustomerKey(custKey);
    setSelectedInvoiceId('');
    setReturnQuantities({});
    setSelectedReturnItems({});
    setFeedback(null);
    setLastCreatedReturn(null);
  };

  const handleSelectInvoice = (invId: string) => {
    setSelectedInvoiceId(invId);
    setFeedback(null);
    setLastCreatedReturn(null);
    const inv = deliveredInvoices.find((i) => i.id === invId);
    if (!inv) {
      setReturnQuantities({});
      setSelectedReturnItems({});
      return;
    }
    const nextQty: Record<string, string> = {};
    const nextSel: Record<string, boolean> = {};
    for (const item of inv.items) {
      if (!item.delivered) continue;
      const remaining = getRemainingReturnableQty(inv.id, item, state.customerReturns);
      nextQty[item.id] = remaining > 0 ? '1' : '0';
      nextSel[item.id] = remaining > 0;
    }
    setReturnQuantities(nextQty);
    setSelectedReturnItems(nextSel);
  };

  // --- Filtered Stock-In Report records ---
  const filteredReportRecords = useMemo(() => {
    const prodQ = reportProductFilter.trim().toLowerCase();
    const cpQ = reportCounterpartyFilter.trim().toLowerCase();
    return state.stockInRecords.filter((rec) => {
      if (reportWarehouseId !== 'ALL' && rec.warehouseId !== reportWarehouseId) {
        return false;
      }
      if (reportSourceFilter !== 'ALL' && rec.source !== reportSourceFilter) {
        return false;
      }
      if (prodQ && !rec.productName.toLowerCase().includes(prodQ)) {
        return false;
      }
      const counterparty = (rec.counterpartyName || rec.supplierName || '').toLowerCase();
      if (cpQ && !counterparty.includes(cpQ)) {
        return false;
      }
      const d = formatShamsiDisplay(rec.entryDate);
      if (reportStartDate && d < reportStartDate) return false;
      if (reportEndDate && d > reportEndDate) return false;
      return true;
    });
  }, [
    state.stockInRecords,
    reportWarehouseId,
    reportSourceFilter,
    reportProductFilter,
    reportCounterpartyFilter,
    reportStartDate,
    reportEndDate,
  ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setLastCreatedReturn(null);

    // ===== CASE A: OTHER SELLERS =====
    if (source === 'OTHER_SELLERS') {
      const supplierToUse = selectedSupplier.trim();
      if (!supplierToUse) {
        setFeedback({ type: 'error', text: 'لطفاً فروشنده را انتخاب یا ثبت کنید.' });
        return;
      }

      const productName = selectedProduct.trim();
      if (!productName) {
        setFeedback({ type: 'error', text: 'نام محصول را انتخاب یا وارد کنید.' });
        return;
      }

      const qtyNum = Number(quantity);
      if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
        setFeedback({
          type: 'error',
          text: 'تعداد ورود باید عدد صحیح بزرگ‌تر از صفر باشد.',
        });
        return;
      }

      if (!/^\d{4}-\d{2}(-\d{2})?$/.test(expiryDate.trim())) {
        setFeedback({
          type: 'error',
          text: 'تاریخ انقضا (میلادی) را به صورت معتبر YYYY-MM-DD یا YYYY-MM وارد کنید.',
        });
        return;
      }

      let priceVal: number | null = null;
      if (isAdmin) {
        const parsed = Number(purchasePrice);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          setFeedback({
            type: 'error',
            text: 'لطفاً قیمت خرید واحد (تومان) را وارد کنید.',
          });
          return;
        }
        priceVal = parsed;
      }

      const res = submitStockIn({
        warehouseId: activeWarehouse.id,
        entryDate,
        source: 'OTHER_SELLERS',
        supplierName: supplierToUse,
        productName,
        quantity: qtyNum,
        unit,
        expiryDate: expiryDate.trim(),
        purchasePrice: priceVal,
      });

      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: res.error ?? 'خطا در ثبت ورود کالا.',
        });
        return;
      }

      setFeedback({
        type: 'success',
        text: `ورود ${formatNumber(qtyNum)} ${unit} از محصول ${productName} (فروشنده: ${supplierToUse}) در تاریخ ${entryDate} به ${activeWarehouse.name} ثبت و موجودی به‌روزرسانی شد.`,
      });
      setQuantity('10');
      if (isAdmin) {
        setPurchasePrice('');
      }
      return;
    }

    // ===== CASE B: OTHER WAREHOUSES =====
    if (source === 'OTHER_WAREHOUSES') {
      if (!fromWarehouseId) {
        setFeedback({ type: 'error', text: 'انبار مبدا (فرستنده) را انتخاب کنید.' });
        return;
      }
      if (!activeSourceBatchEntry) {
        setFeedback({
          type: 'error',
          text: 'هیچ بچ کالای قابل ارسالی در انبار مبدا انتخاب نشده است.',
        });
        return;
      }
      const qtyNum = Number(transferQty);
      if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
        setFeedback({
          type: 'error',
          text: 'تعداد باید عدد صحیح بزرگ‌تر از صفر باشد.',
        });
        return;
      }
      if (qtyNum > activeSourceBatchEntry.available) {
        setFeedback({
          type: 'error',
          text: `مقدار درخواستی (${qtyNum}) بیشتر از موجودی قابل ارسال (${activeSourceBatchEntry.available}) است.`,
        });
        return;
      }

      const res = submitTransfer({
        sourceWarehouseId: fromWarehouseId,
        destinationWarehouseId: activeWarehouse.id,
        date: entryDate,
        note: transferNote.trim() || `ورود از ${whNameMap.get(fromWarehouseId) ?? ''}`,
        items: [
          {
            sourceBatchId: activeSourceBatchEntry.batch.id,
            quantity: qtyNum,
          },
        ],
        initiatedFromStockIn: true,
      });

      if (!res.ok || !res.voucher) {
        setFeedback({
          type: 'error',
          text: res.error ?? 'خطا در ثبت حواله وارده.',
        });
        return;
      }

      setFeedback({
        type: 'success',
        text: `حواله بین‌انباری ${res.voucher.documentNumber} از ${whNameMap.get(fromWarehouseId)} به ${activeWarehouse.name} ثبت شد و در بخش «کارتابل» در انتظار تایید وصول است.`,
      });
      setTransferQty('1');
      setTransferNote('');
      return;
    }

    // ===== CASE C: CUSTOMER RETURN (Immediate Stock Update + Invoice Amend + Admin Alert) =====
    if (!selectedReturnCustomerKey) {
      setFeedback({ type: 'error', text: 'ابتدا خریدار مورد نظر را انتخاب کنید.' });
      return;
    }
    if (!selectedInvoice) {
      setFeedback({
        type: 'error',
        text: 'لطفاً شماره فاکتور فروش تحویل‌شده را برای این خریدار انتخاب کنید.',
      });
      return;
    }

    const itemsToReturn: Array<{ originalInvoiceItemId: string; quantity: number }> = [];
    for (const invItem of selectedInvoice.items) {
      if (!invItem.delivered || !selectedReturnItems[invItem.id]) continue;
      const qtyNum = Number(returnQuantities[invItem.id]);
      const maxRem = getRemainingReturnableQty(
        selectedInvoice.id,
        invItem,
        state.customerReturns,
      );
      if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
        setFeedback({
          type: 'error',
          text: `تعداد عودتی برای ${invItem.productName} باید عدد صحیح بزرگ‌تر از صفر باشد.`,
        });
        return;
      }
      if (qtyNum > maxRem) {
        setFeedback({
          type: 'error',
          text: `تعداد عودتی ${invItem.productName} نمی‌تواند بیشتر از مانده قابل عودت (${maxRem}) باشد.`,
        });
        return;
      }
      itemsToReturn.push({
        originalInvoiceItemId: invItem.id,
        quantity: qtyNum,
      });
    }

    if (itemsToReturn.length === 0) {
      setFeedback({
        type: 'error',
        text: 'حداقل یک قلم کالا از فاکتور را تیک بزنید و تعداد عودتی آن را مشخص کنید.',
      });
      return;
    }

    const effectiveReason = selectedReason.trim();
    if (!effectiveReason) {
      setFeedback({
        type: 'error',
        text: 'لطفاً دلیل عودت را انتخاب یا اضافه کنید.',
      });
      return;
    }

    const res = submitCustomerReturn({
      receivingWarehouseId: activeWarehouse.id,
      originalInvoiceId: selectedInvoice.id,
      date: entryDate,
      reason: effectiveReason,
      items: itemsToReturn,
    });

    if (!res.ok || !res.returnDoc) {
      setFeedback({
        type: 'error',
        text: res.error ?? 'خطا در ثبت سند عودت از خریدار.',
      });
      return;
    }

    setLastCreatedReturn(res.returnDoc);
    setFeedback({
      type: 'success',
      text: `سند عودت ${res.returnDoc.documentNumber} ثبت شد: موجودی ${activeWarehouse.name} بلافاصله افزایش یافت، فاکتور ${selectedInvoice.documentNumber} اصلاح شد و اعلان هشدار به کارتابل انبار مرکزی (مدیریت) ارسال گردید.`,
    });

    setSelectedReturnItems({});
    setReturnQuantities({});
  };

  return (
    <div className="max-w-3xl mx-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E6E4DD] rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="pb-4 border-b border-[#E6E4DD] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#18181B]">
              فرم هوشمند ورود کالا به {activeWarehouse.name}
            </h2>
            <p className="text-xs text-[#64645F] mt-1">
              با تغییر «مبدا ورود»، فیلدها و گردش‌کار متناسب با خرید مستقیم، انتقال بین‌انباری یا عودت از خریدار نمایش داده می‌شود.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            <span>گزارش ورودی‌ها</span>
          </button>
        </div>

        {/* Common Top Row: Shamsi Entry Date & Entry Source */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="stockin-date"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              ۱. تاریخ ورود (شمسی)
            </label>
            <ShamsiDatePicker
              id="stockin-date"
              value={entryDate}
              onChange={setEntryDate}
              ariaLabel="تاریخ ورود (شمسی)"
            />
          </div>

          <div>
            <label
              htmlFor="stockin-source"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              ۲. مبدا ورود
            </label>
            <select
              id="stockin-source"
              value={source}
              onChange={(e) => {
                setSource(e.target.value as StockInSource);
                setFeedback(null);
                setLastCreatedReturn(null);
              }}
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm font-medium text-[#18181B] focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
            >
              {Object.entries(STOCK_IN_SOURCE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* ============================================================
            CASE A: سایر فروشنده‌ها (External Suppliers)
           ============================================================ */}
        {source === 'OTHER_SELLERS' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-[#E6E4DD]">
            {/* Supplier ManageableSelect */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                ۳. انتخاب یا مدیریت فروشنده
              </label>
              <ManageableSelect
                id="stockin-supplier-select"
                items={state.suppliers}
                value={selectedSupplier}
                onChange={setSelectedSupplier}
                placeholder="جستجو و انتخاب فروشنده..."
                addPlaceholder="نام شرکت یا فروشنده جدید..."
                manageTitle="مدیریت لیست فروشندگان"
                onAdd={(name) => {
                  const res = addSupplier(name);
                  return { ok: res.ok, error: res.error, value: res.supplier };
                }}
                onRename={(o, n) => {
                  const res = renameSupplier(o, n);
                  return { ok: res.ok, error: res.error, value: res.supplier };
                }}
                onDelete={deleteSupplier}
              />
            </div>

            {/* Product ManageableSelect */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                ۴. نام محصول (کاتالوگ {formatNumber(state.productCatalog.length)} محصول)
              </label>
              <ManageableSelect
                id="stockin-product-select"
                items={state.productCatalog}
                value={selectedProduct}
                onChange={setSelectedProduct}
                placeholder="جستجو و انتخاب محصول..."
                addPlaceholder="نام محصول جدید (مثلاً Profhilo)..."
                manageTitle="مدیریت کاتالوگ محصولات"
                dir="ltr"
                onAdd={(name) => {
                  const res = addProduct(name);
                  return { ok: res.ok, error: res.error, value: res.product };
                }}
                onRename={(o, n) => {
                  const res = renameProduct(o, n);
                  return { ok: res.ok, error: res.error, value: res.product };
                }}
                onDelete={deleteProduct}
              />
            </div>

            {/* Quantity */}
            <div>
              <label
                htmlFor="stockin-qty"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                ۵. تعداد
              </label>
              <input
                id="stockin-qty"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            {/* Unit ManageableSelect */}
            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                ۶. واحد شمارش
              </label>
              <ManageableSelect
                id="stockin-unit"
                items={state.units ?? ['عدد', 'بسته', 'سرنگ', 'ویال', 'جعبه']}
                value={unit}
                onChange={setUnit}
                placeholder="انتخاب واحد..."
                addPlaceholder="نام واحد جدید..."
                manageTitle="مدیریت واحدهای شمارش"
                onAdd={(u) => {
                  const res = addUnit(u);
                  return { ok: res.ok, error: res.error, value: res.unit };
                }}
                onRename={(o, n) => {
                  const res = renameUnit(o, n);
                  return { ok: res.ok, error: res.error, value: res.unit };
                }}
                onDelete={deleteUnit}
              />
            </div>

            {/* Medicine Expiry Date: STRICTLY Gregorian! */}
            <div className={isAdmin ? '' : 'sm:col-span-2'}>
              <label
                htmlFor="stockin-expiry"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                ۷. تاریخ انقضا دارو (میلادی)
              </label>
              <input
                id="stockin-expiry"
                type="date"
                dir="ltr"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm font-latin text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            {/* Purchase Price (STRICTLY ADMIN ONLY) */}
            {isAdmin && (
              <div>
                <label
                  htmlFor="stockin-purchase-price"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  ۸. قیمت خرید واحد (تومان)
                </label>
                <input
                  id="stockin-purchase-price"
                  type="number"
                  min={1}
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder="مثلاً 9800000"
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            CASE B: سایر انبارها (Incoming Transfer from Another Warehouse)
           ============================================================ */}
        {source === 'OTHER_WAREHOUSES' && (
          <div className="space-y-5 pt-2 border-t border-[#E6E4DD]">
            <div className="bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] rounded-lg px-4 py-3 text-xs flex items-start gap-2.5 leading-relaxed">
              <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                با ثبت این فرم، یک حواله بین‌انباری با وضعیت «در انتظار وصول» از انبار فرستنده به{' '}
                <strong>{activeWarehouse.name}</strong> ایجاد می‌شود. موجودی انبارها پس از «تایید وصول» در کارتابل به‌روزرسانی می‌گردد.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="sm:col-span-2">
                <label
                  htmlFor="stockin-from-wh"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  ۳. انبار مبدا (فرستنده)
                </label>
                <select
                  id="stockin-from-wh"
                  value={fromWarehouseId}
                  onChange={(e) => {
                    setFromWarehouseId(e.target.value);
                    setBatchQuery('');
                    setFeedback(null);
                  }}
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                >
                  {otherWarehouses.map((wh) => (
                    <option key={wh.id} value={wh.id}>
                      {wh.name} ({wh.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="stockin-source-batch"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  ۴. انتخاب بچ کالای موجود در {whNameMap.get(fromWarehouseId)}
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="search"
                    aria-label="جستجو در موجودی انبار مبدا"
                    value={batchQuery}
                    onChange={(e) => setBatchQuery(e.target.value)}
                    placeholder="جستجوی نام کالا یا تاریخ انقضا..."
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                  <select
                    id="stockin-source-batch"
                    value={selectedSourceBatchId}
                    onChange={(e) => {
                      setSelectedSourceBatchId(e.target.value);
                      setTransferQty('1');
                    }}
                    disabled={sourceWarehouseBatches.length === 0}
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white disabled:opacity-50"
                  >
                    {sourceWarehouseBatches.length === 0 ? (
                      <option value="">موجودی قابل ارسالی یافت نشد</option>
                    ) : (
                      sourceWarehouseBatches.map(({ batch, available }) => (
                        <option key={batch.id} value={batch.id}>
                          {batch.productName} | انقضا: {formatExpiryDisplay(batch.expiryDate)} | قابل ارسال:{' '}
                          {formatNumber(available)} {batch.unit}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="stockin-transfer-qty"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  ۵. تعداد ارسالی{' '}
                  {activeSourceBatchEntry
                    ? `(سقف ${formatNumber(activeSourceBatchEntry.available)} ${activeSourceBatchEntry.batch.unit})`
                    : ''}
                </label>
                <input
                  id="stockin-transfer-qty"
                  type="number"
                  min={1}
                  max={activeSourceBatchEntry?.available ?? 1}
                  disabled={!activeSourceBatchEntry}
                  value={transferQty}
                  onChange={(e) => setTransferQty(e.target.value)}
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white disabled:opacity-50"
                />
              </div>

              <div>
                <label
                  htmlFor="stockin-transfer-note"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  ۶. توضیحات حواله (اختیاری)
                </label>
                <input
                  id="stockin-transfer-note"
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="مثلاً ارسال با پیک بین‌شهری"
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            CASE C: عودت از خریدار (2-Step Customer -> Invoice -> Immediate Stock-In + Admin Alert)
           ============================================================ */}
        {source === 'CUSTOMER_RETURN' && (
          <div className="space-y-5 pt-2 border-t border-[#E6E4DD]">
            <div className="bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded-lg px-4 py-3 text-xs flex items-start gap-2.5 leading-relaxed">
              <RotateCcw className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                با ثبت عودت از خریدار، تعداد عودتی <strong>بلافاصله</strong> به موجودی{' '}
                <strong>{activeWarehouse.name}</strong> اضافه می‌شود، فاکتور فروش مرجع و مانده حساب خریدار اصلاح شده و یک{' '}
                <strong>هشدار عودت</strong> به کارتابل انبار مرکزی (مدیریت) ارسال می‌گردد.
              </span>
            </div>

            {returnCustomerOptions.length === 0 ? (
              <div className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-6 text-center text-xs text-[#64645F]">
                هنوز هیچ فاکتور فروش تحویل‌شده‌ای جهت ثبت عودت وجود ندارد.
              </div>
            ) : (
              <>
                {/* Step 1: Select Customer & Step 2: Select that Customer's Delivered Invoice */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="return-customer-select"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      ۳. مرحله اول: انتخاب خریدار *
                    </label>
                    <select
                      id="return-customer-select"
                      value={selectedReturnCustomerKey}
                      onChange={(e) => handleSelectReturnCustomer(e.target.value)}
                      className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                    >
                      <option value="">-- انتخاب خریدار --</option>
                      {returnCustomerOptions.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.name} {c.shortCode ? `(${c.shortCode})` : ''} —{' '}
                          {formatNumber(c.invoiceCount)} فاکتور
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="stockin-invoice-select"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      ۴. مرحله دوم: انتخاب شماره فاکتور فروش *
                    </label>
                    <select
                      id="stockin-invoice-select"
                      disabled={!selectedReturnCustomerKey}
                      value={selectedInvoiceId}
                      onChange={(e) => handleSelectInvoice(e.target.value)}
                      className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white disabled:opacity-50"
                    >
                      <option value="">
                        {selectedReturnCustomerKey
                          ? '-- انتخاب فاکتور تحویل‌شده خریدار --'
                          : 'ابتدا خریدار را انتخاب کنید'}
                      </option>
                      {invoicesForSelectedCustomer.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.documentNumber} | تاریخ {formatShamsiDisplay(inv.date)} | انبار{' '}
                          {whNameMap.get(inv.sourceWarehouseId)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Step 3: Select Product(s) & Return Qty */}
                {selectedInvoice && (
                  <div className="space-y-4">
                    <div className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#64645F]">
                      <div>
                        شماره فاکتور:{' '}
                        <strong dir="ltr" className="font-mono text-[#1D4ED8]">
                          {selectedInvoice.documentNumber}
                        </strong>
                      </div>
                      <div>
                        خریدار: <strong className="text-[#18181B]">{selectedInvoice.customerName}</strong>
                      </div>
                      <div>
                        تاریخ فاکتور:{' '}
                        <strong dir="ltr" className="font-mono text-[#18181B]">
                          {formatShamsiDisplay(selectedInvoice.date)}
                        </strong>
                      </div>
                      <div>
                        انبار فروشنده:{' '}
                        <strong className="text-[#18181B]">
                          {whNameMap.get(selectedInvoice.sourceWarehouseId)}
                        </strong>
                      </div>
                    </div>

                    <div className="border border-[#E6E4DD] rounded-lg divide-y divide-[#E6E4DD]">
                      {selectedInvoice.items
                        .filter((it) => it.delivered)
                        .map((item) => {
                          const confirmedReturned = item.returnedQty ?? 0;
                          const remaining = getRemainingReturnableQty(
                            selectedInvoice.id,
                            item,
                            state.customerReturns,
                          );
                          const checked = Boolean(selectedReturnItems[item.id]);

                          return (
                            <div
                              key={item.id}
                              className={`p-4 flex flex-wrap items-center justify-between gap-4 ${
                                checked ? 'bg-[#EFF6FF]/60' : 'bg-white'
                              }`}
                            >
                              <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-[220px]">
                                <input
                                  type="checkbox"
                                  disabled={remaining <= 0}
                                  checked={checked}
                                  onChange={(e) => {
                                    const isChecked = e.target.checked;
                                    setSelectedReturnItems((prev) => ({
                                      ...prev,
                                      [item.id]: isChecked,
                                    }));
                                    if (
                                      isChecked &&
                                      (!returnQuantities[item.id] ||
                                        Number(returnQuantities[item.id]) <= 0)
                                    ) {
                                      setReturnQuantities((prev) => ({
                                        ...prev,
                                        [item.id]: '1',
                                      }));
                                    }
                                  }}
                                  className="mt-1 w-4 h-4 accent-[#1D4ED8]"
                                />
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2 text-sm">
                                    <span dir="ltr" className="font-semibold text-[#18181B]">
                                      {item.productName}
                                    </span>
                                    <span className="text-xs text-[#64645F]">
                                      انقضا (میلادی):{' '}
                                      <span dir="ltr" className="font-latin text-[#18181B]">
                                        {formatExpiryDisplay(item.expiryDate)}
                                      </span>
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64645F] tabular-nums">
                                    <span>
                                      تحویل‌شده:{' '}
                                      <strong className="text-[#18181B]">
                                        {formatNumber(item.quantity)}
                                      </strong>{' '}
                                      {item.unit}
                                    </span>
                                    <span>
                                      عودت قبلی:{' '}
                                      <strong className="text-[#18181B]">
                                        {formatNumber(confirmedReturned)}
                                      </strong>
                                    </span>
                                    <span
                                      className={
                                        remaining > 0
                                          ? 'text-[#1D4ED8] font-medium'
                                          : 'text-[#DC2626]'
                                      }
                                    >
                                      مانده قابل عودت: <strong>{formatNumber(remaining)}</strong>{' '}
                                      {item.unit}
                                    </span>
                                  </div>
                                </div>
                              </label>

                              <div className="w-36 shrink-0">
                                {remaining <= 0 ? (
                                  <span className="text-xs text-[#64645F]">عودت کامل شده</span>
                                ) : (
                                  <div>
                                    <label
                                      htmlFor={`ret-qty-${item.id}`}
                                      className="block text-[11px] text-[#64645F] mb-1"
                                    >
                                      تعداد عودتی
                                    </label>
                                    <input
                                      id={`ret-qty-${item.id}`}
                                      type="number"
                                      min={1}
                                      max={remaining}
                                      disabled={!checked}
                                      value={returnQuantities[item.id] ?? '1'}
                                      onChange={(e) =>
                                        setReturnQuantities((prev) => ({
                                          ...prev,
                                          [item.id]: e.target.value,
                                        }))
                                      }
                                      className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-1.5 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8] disabled:bg-[#F8F7F4] disabled:text-[#64645F]"
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>

                    {/* Return Reason ManageableSelect */}
                    <div>
                      <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                        ۵. دلیل عودت *
                      </label>
                      <ManageableSelect
                        id="stockin-return-reason"
                        items={state.returnReasons}
                        value={selectedReason}
                        onChange={setSelectedReason}
                        placeholder="انتخاب یا ثبت دلیل عودت..."
                        addPlaceholder="دلیل جدید عودت..."
                        manageTitle="مدیریت دلایل عودت"
                        onAdd={(r) => {
                          const res = addReturnReason(r);
                          return { ok: res.ok, error: res.error, value: res.reason };
                        }}
                        onRename={(o, n) => {
                          const res = renameReturnReason(o, n);
                          return { ok: res.ok, error: res.error, value: res.reason };
                        }}
                        onDelete={deleteReturnReason}
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Feedback Banner */}
        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3 ${
              feedback.type === 'error'
                ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626]'
                : 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857]'
            }`}
          >
            <div className="flex items-start gap-2">
              {feedback.type === 'success' && (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span className="leading-relaxed font-medium">{feedback.text}</span>
            </div>

            {lastCreatedReturn && (
              <button
                type="button"
                onClick={() => onOpenPrint({ type: 'RETURN', returnDoc: lastCreatedReturn })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>چاپ سند عودت A4</span>
              </button>
            )}
          </div>
        )}

        {/* Submit Footer */}
        <div className="pt-4 border-t border-[#E6E4DD] flex justify-end">
          <button
            type="submit"
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
          >
            {source === 'OTHER_SELLERS'
              ? 'ثبت ورود کالا به انبار'
              : source === 'OTHER_WAREHOUSES'
                ? 'ثبت حواله وارده در کارتابل'
                : 'ثبت عودت و افزودن به انبار'}
          </button>
        </div>
      </form>

      {/* ===================================================================
          STOCK-IN REPORT MODAL ("گزارش ورودی‌ها")
         =================================================================== */}
      {reportOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stockin-report-modal-title"
        >
          <div className="w-full max-w-6xl bg-white border border-[#E6E4DD] rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E6E4DD] bg-[#F8F7F4] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3
                  id="stockin-report-modal-title"
                  className="text-base font-bold text-[#18181B] flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#1D4ED8]" />
                  <span>گزارش ورودی‌های انبار</span>
                </h3>
                <p className="text-xs text-[#64645F] mt-0.5">
                  نمایش و فیلتر کلیه ورودی‌های ثبت‌شده (تعداد نتایج: {formatNumber(filteredReportRecords.length)})
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenPrint({
                      type: 'STOCK_IN_REPORT',
                      warehouseId: reportWarehouseId,
                      records: filteredReportRecords,
                      startDate: reportStartDate,
                      endDate: reportEndDate,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold transition"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>چاپ گزارش A4</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="p-1.5 rounded-lg text-[#64645F] hover:bg-slate-200 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Filter Strip */}
            <div className="p-4 border-b border-[#E6E4DD] bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              {isCentralAdmin && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#64645F] mb-1">
                    انبار مقصد
                  </label>
                  <select
                    value={reportWarehouseId}
                    onChange={(e) => setReportWarehouseId(e.target.value)}
                    className="w-full text-xs bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-2.5 py-2"
                  >
                    <option value="ALL">همه انبارها</option>
                    {state.warehouses.map((wh) => (
                      <option key={wh.id} value={wh.id}>
                        {wh.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#64645F] mb-1">
                  نام محصول
                </label>
                <input
                  type="search"
                  value={reportProductFilter}
                  onChange={(e) => setReportProductFilter(e.target.value)}
                  placeholder="مثلاً Profhilo"
                  className="w-full text-xs bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-2.5 py-2"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#64645F] mb-1">
                  مبدا ورود
                </label>
                <select
                  value={reportSourceFilter}
                  onChange={(e) => setReportSourceFilter(e.target.value)}
                  className="w-full text-xs bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-2.5 py-2"
                >
                  <option value="ALL">همه مبادی</option>
                  {Object.entries(STOCK_IN_SOURCE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#64645F] mb-1">
                  فروشنده / انبار / خریدار
                </label>
                <input
                  type="search"
                  value={reportCounterpartyFilter}
                  onChange={(e) => setReportCounterpartyFilter(e.target.value)}
                  placeholder="جستجو..."
                  className="w-full text-xs bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-2.5 py-2"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#64645F] mb-1">
                  از تاریخ (شمسی)
                </label>
                <ShamsiDatePicker
                  value={reportStartDate}
                  onChange={setReportStartDate}
                  allowClear
                  compact
                  placeholder="از تاریخ..."
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#64645F] mb-1">
                  تا تاریخ (شمسی)
                </label>
                <ShamsiDatePicker
                  value={reportEndDate}
                  onChange={setReportEndDate}
                  allowClear
                  compact
                  placeholder="تا تاریخ..."
                />
              </div>
            </div>

            {/* Report Table */}
            <div className="flex-1 overflow-auto p-4">
              <div className="border border-[#E6E4DD] rounded-xl overflow-hidden">
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8F7F4] border-b border-[#E6E4DD] text-[#64645F] font-bold">
                      <th className="py-3 px-3 whitespace-nowrap">تاریخ ورود (شمسی)</th>
                      <th className="py-3 px-3 whitespace-nowrap">انبار</th>
                      <th className="py-3 px-3 whitespace-nowrap">مبدا ورود</th>
                      <th className="py-3 px-3 whitespace-nowrap">فروشنده / مبدا / خریدار</th>
                      <th className="py-3 px-3 whitespace-nowrap">نام محصول</th>
                      <th className="py-3 px-3 whitespace-nowrap">انقضا (میلادی)</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">تعداد</th>
                      <th className="py-3 px-3 whitespace-nowrap">شماره سند</th>
                      {isAdmin && (
                        <th className="py-3 px-3 whitespace-nowrap">قیمت خرید واحد</th>
                      )}
                      <th className="py-3 px-3 whitespace-nowrap">ثبت‌کننده</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E4DD]">
                    {filteredReportRecords.length === 0 ? (
                      <tr>
                        <td
                          colSpan={isAdmin ? 10 : 9}
                          className="py-12 text-center text-[#64645F]"
                        >
                          هیچ سابقه ورودی با فیلترهای انتخاب‌شده ثبت نشده است.
                        </td>
                      </tr>
                    ) : (
                      filteredReportRecords.map((rec) => (
                        <tr key={rec.id} className="hover:bg-[#F8F7F4]/60">
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap" dir="ltr">
                            {formatShamsiDisplay(rec.entryDate)}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#18181B]">
                            {whNameMap.get(rec.warehouseId) ?? '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                              {STOCK_IN_SOURCE_LABELS[rec.source]}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[#18181B]">
                            {rec.counterpartyName || rec.supplierName || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#18181B]" dir="ltr">
                            {rec.productName}
                          </td>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap" dir="ltr">
                            {formatExpiryDisplay(rec.expiryDate)}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums font-bold text-emerald-700">
                            +{formatNumber(rec.quantity)} {rec.unit}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#1D4ED8]" dir="ltr">
                            {rec.documentNumber || '—'}
                          </td>
                          {isAdmin && (
                            <td className="py-2.5 px-3 tabular-nums">
                              {rec.purchasePrice !== null && rec.purchasePrice > 0
                                ? formatToman(rec.purchasePrice)
                                : '—'}
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-[#64645F]">{rec.createdByName}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[#E6E4DD] bg-[#F8F7F4] flex justify-end">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-5 py-2 rounded-lg bg-[#18181B] hover:bg-slate-800 text-white text-xs font-bold"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
