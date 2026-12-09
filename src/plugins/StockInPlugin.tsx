import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Info, Plus, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  formatExpiryDisplay,
  formatNumber,
  getAvailableQty,
  getPendingReturnQtyForInvoiceItem,
  getRemainingReturnableQty,
  getTodayIsoDate,
} from '../core/domainLogic';
import {
  STOCK_IN_SOURCE_LABELS,
  type PluginComponentProps,
  type StockInSource,
} from '../core/types';

const UNIT_OPTIONS = ['عدد', 'بسته', 'سرنگ', 'ویال', 'جعبه'];
const CUSTOM_REASON_VALUE = '__CUSTOM_REASON__';

export const StockInPlugin: React.FC<PluginComponentProps> = ({
  activeWarehouse,
  currentUser,
}) => {
  const {
    state,
    addSupplier,
    addReturnReason,
    submitStockIn,
    submitTransfer,
    submitCustomerReturn,
  } = useApp();
  const isAdmin = currentUser.role === 'ADMIN';

  const [entryDate, setEntryDate] = useState(getTodayIsoDate());
  const [source, setSource] = useState<StockInSource>('OTHER_SELLERS');

  // --- CASE A: OTHER_SELLERS state ---
  const [supplierQuery, setSupplierQuery] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState(
    state.suppliers[0] ?? '',
  );
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState('');

  const [productQuery, setProductQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState(
    state.productCatalog[0] ?? 'Profhilo',
  );
  const [customProductMode, setCustomProductMode] = useState(false);
  const [customProductName, setCustomProductName] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [unit, setUnit] = useState('عدد');
  const [expiryDate, setExpiryDate] = useState('2028-02-01');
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

  // --- CASE C: CUSTOMER_RETURN state ---
  const [invoiceQuery, setInvoiceQuery] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [returnQuantities, setReturnQuantities] = useState<Record<string, string>>({});
  const [selectedReturnItems, setSelectedReturnItems] = useState<Record<string, boolean>>({});
  const [selectedReason, setSelectedReason] = useState<string>(
    state.returnReasons[0] ?? 'انصراف از خرید',
  );
  const [customReasonText, setCustomReasonText] = useState('');

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const whNameMap = useMemo(
    () => new Map(state.warehouses.map((w) => [w.id, w.name])),
    [state.warehouses],
  );

  // Sync fromWarehouseId if activeWarehouse changes
  useEffect(() => {
    if (!otherWarehouses.some((w) => w.id === fromWarehouseId)) {
      setFromWarehouseId(otherWarehouses[0]?.id ?? '');
    }
  }, [otherWarehouses, fromWarehouseId]);

  // --- CASE A memos ---
  const filteredSuppliers = useMemo(() => {
    const q = supplierQuery.trim().toLowerCase();
    if (!q) return state.suppliers;
    return state.suppliers.filter((s) => s.toLowerCase().includes(q));
  }, [state.suppliers, supplierQuery]);

  const filteredCatalog = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return state.productCatalog;
    return state.productCatalog.filter((name) => name.toLowerCase().includes(q));
  }, [state.productCatalog, productQuery]);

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

  // --- CASE C memos ---
  const deliveredInvoices = useMemo(() => {
    return state.salesInvoices.filter((inv) => inv.items.some((it) => it.delivered));
  }, [state.salesInvoices]);

  const filteredInvoices = useMemo(() => {
    const q = invoiceQuery.trim().toLowerCase();
    if (!q) return deliveredInvoices;
    return deliveredInvoices.filter(
      (inv) =>
        inv.documentNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.items.some((it) => it.productName.toLowerCase().includes(q)),
    );
  }, [deliveredInvoices, invoiceQuery]);

  const selectedInvoice = useMemo(
    () => deliveredInvoices.find((inv) => inv.id === selectedInvoiceId) ?? null,
    [deliveredInvoices, selectedInvoiceId],
  );

  const handleSelectInvoice = (invId: string) => {
    setSelectedInvoiceId(invId);
    setFeedback(null);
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
      nextSel[item.id] = false;
    }
    setReturnQuantities(nextQty);
    setSelectedReturnItems(nextSel);
  };

  const handleAddNewSupplier = () => {
    setFeedback(null);
    const res = addSupplier(newSupplierName);
    if (!res.ok || !res.supplier) {
      setFeedback({ type: 'error', text: res.error ?? 'خطا در افزودن فروشنده.' });
      return;
    }
    setSelectedSupplier(res.supplier);
    setSupplierQuery('');
    setNewSupplierName('');
    setAddingSupplier(false);
    setFeedback({
      type: 'success',
      text: `فروشنده «${res.supplier}» به لیست اضافه و انتخاب شد.`,
    });
  };

  const handleSaveCustomReason = () => {
    setFeedback(null);
    const res = addReturnReason(customReasonText);
    if (!res.ok || !res.reason) {
      setFeedback({ type: 'error', text: res.error ?? 'خطا در ثبت دلیل عودت.' });
      return;
    }
    setSelectedReason(res.reason);
    setCustomReasonText('');
    setFeedback({
      type: 'success',
      text: `دلیل عودت «${res.reason}» ذخیره و انتخاب شد.`,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    // ===== CASE A: OTHER SELLERS =====
    if (source === 'OTHER_SELLERS') {
      const supplierToUse = addingSupplier
        ? newSupplierName.trim()
        : selectedSupplier.trim();
      if (!supplierToUse) {
        setFeedback({ type: 'error', text: 'لطفاً فروشنده را انتخاب یا ثبت کنید.' });
        return;
      }

      const productName = customProductMode
        ? customProductName.trim()
        : selectedProduct;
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

      if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
        setFeedback({
          type: 'error',
          text: 'تاریخ انقضا را به صورت معتبر انتخاب کنید.',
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
        expiryDate,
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
        text: `ورود ${formatNumber(qtyNum)} ${unit} از محصول ${productName} (فروشنده: ${supplierToUse}) به ${activeWarehouse.name} ثبت و موجودی به‌روزرسانی شد.`,
      });
      setSelectedSupplier(supplierToUse);
      setAddingSupplier(false);
      setNewSupplierName('');
      setQuantity('10');
      if (customProductMode) {
        setSelectedProduct(productName);
        setCustomProductName('');
        setCustomProductMode(false);
      }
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

    // ===== CASE C: CUSTOMER RETURN =====
    if (!selectedInvoice) {
      setFeedback({
        type: 'error',
        text: 'لطفاً شماره فاکتور فروش تحویل‌شده را جستجو و انتخاب کنید.',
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

    const effectiveReason =
      selectedReason === CUSTOM_REASON_VALUE
        ? customReasonText.trim()
        : selectedReason.trim();
    if (!effectiveReason) {
      setFeedback({
        type: 'error',
        text: 'لطفاً دلیل عودت را انتخاب یا وارد کنید.',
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

    setFeedback({
      type: 'success',
      text: `سند عودت ${res.returnDoc.documentNumber} (مرجع فاکتور ${selectedInvoice.documentNumber}) ثبت شد و در «کارتابل» ${activeWarehouse.name} در انتظار تایید وصول است.`,
    });

    if (selectedReason === CUSTOM_REASON_VALUE) {
      setSelectedReason(res.returnDoc.reason);
      setCustomReasonText('');
    }
    setSelectedReturnItems({});
    setReturnQuantities({});
  };

  return (
    <div className="max-w-3xl mx-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E6E4DD] rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="pb-4 border-b border-[#E6E4DD]">
          <h2 className="text-base font-bold text-[#18181B]">
            فرم هوشمند ورود کالا به {activeWarehouse.name}
          </h2>
          <p className="text-xs text-[#64645F] mt-1">
            با تغییر «مبدا ورود»، فیلدها و گردش‌کار متناسب با خرید مستقیم، انتقال بین‌انباری یا عودت از خریدار نمایش داده می‌شود.
          </p>
        </div>

        {/* Common Top Row: Entry Date & Entry Source */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="stockin-date"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              ۱. تاریخ ورود
            </label>
            <input
              id="stockin-date"
              type="date"
              dir="ltr"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm font-latin text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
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
              }}
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm font-medium text-[#18181B] focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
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
            {/* Supplier searchable selector + inline add */}
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor={addingSupplier ? 'stockin-new-supplier' : 'stockin-supplier-select'}
                  className="text-xs font-medium text-[#18181B]"
                >
                  ۳. انتخاب فروشنده
                </label>
                <button
                  type="button"
                  onClick={() => setAddingSupplier((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {addingSupplier ? 'بازگشت به لیست فروشنده‌ها' : 'افزودن فروشنده جدید'}
                  </span>
                </button>
              </div>

              {addingSupplier ? (
                <div className="flex items-center gap-2">
                  <input
                    id="stockin-new-supplier"
                    type="text"
                    value={newSupplierName}
                    onChange={(e) => setNewSupplierName(e.target.value)}
                    placeholder="نام شرکت یا فروشنده جدید را وارد کنید..."
                    className="flex-1 bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddNewSupplier}
                    className="px-4 py-2.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap"
                  >
                    ذخیره و انتخاب
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="search"
                    aria-label="جستجو در لیست فروشنده‌ها"
                    value={supplierQuery}
                    onChange={(e) => {
                      const q = e.target.value;
                      setSupplierQuery(q);
                      const match = state.suppliers.find((s) =>
                        s.toLowerCase().includes(q.trim().toLowerCase()),
                      );
                      if (match) setSelectedSupplier(match);
                    }}
                    placeholder="جستجوی نام فروشنده..."
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                  <select
                    id="stockin-supplier-select"
                    value={selectedSupplier}
                    onChange={(e) => setSelectedSupplier(e.target.value)}
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  >
                    {filteredSuppliers.map((sup) => (
                      <option key={sup} value={sup}>
                        {sup}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Product searchable catalog */}
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor={
                    customProductMode
                      ? 'stockin-custom-product'
                      : 'stockin-product-select'
                  }
                  className="text-xs font-medium text-[#18181B]"
                >
                  ۴. نام محصول (کاتالوگ {formatNumber(state.productCatalog.length)} محصول)
                </label>
                <button
                  type="button"
                  onClick={() => setCustomProductMode((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {customProductMode
                      ? 'بازگشت به لیست کاتالوگ'
                      : 'افزودن محصول جدید'}
                  </span>
                </button>
              </div>

              {customProductMode ? (
                <input
                  id="stockin-custom-product"
                  type="text"
                  dir="ltr"
                  value={customProductName}
                  onChange={(e) => setCustomProductName(e.target.value)}
                  placeholder="Enter product name"
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm font-latin text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="search"
                    aria-label="جستجو در کاتالوگ محصولات"
                    value={productQuery}
                    onChange={(e) => {
                      const q = e.target.value;
                      setProductQuery(q);
                      const match = state.productCatalog.find((p) =>
                        p.toLowerCase().includes(q.trim().toLowerCase()),
                      );
                      if (match) setSelectedProduct(match);
                    }}
                    placeholder="جستجوی نام محصول (مثلاً Profhilo)..."
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                  <select
                    id="stockin-product-select"
                    dir="ltr"
                    value={selectedProduct}
                    onChange={(e) => setSelectedProduct(e.target.value)}
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  >
                    {filteredCatalog.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
              )}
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
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            {/* Unit */}
            <div>
              <label
                htmlFor="stockin-unit"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                ۶. واحد شمارش
              </label>
              <select
                id="stockin-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            {/* Expiry Date */}
            <div className={isAdmin ? '' : 'sm:col-span-2'}>
              <label
                htmlFor="stockin-expiry"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                ۷. تاریخ انقضا
              </label>
              <input
                id="stockin-expiry"
                type="date"
                dir="ltr"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm font-latin text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            {/* Purchase Price (STRICTLY ADMIN ONLY) */}
            {isAdmin && (
              <div>
                <label
                  htmlFor="stockin-purchase-price"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  ۸. قیمت خرید (تومان)
                </label>
                <input
                  id="stockin-purchase-price"
                  type="number"
                  min={1}
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder="مثلاً 9800000"
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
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
                <strong>{activeWarehouse.name}</strong> ایجاد می‌شود. موجودی انبارها تا زمان «تایید وصول» در کارتابل تغییر نمی‌کند.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Source Warehouse (all warehouses except activeWarehouse) */}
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
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                >
                  {otherWarehouses.map((wh) => (
                    <option key={wh.id} value={wh.id}>
                      {wh.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Available Batches in Source Warehouse (NO price exposed) */}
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
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                  <select
                    id="stockin-source-batch"
                    value={selectedSourceBatchId}
                    onChange={(e) => {
                      setSelectedSourceBatchId(e.target.value);
                      setTransferQty('1');
                    }}
                    disabled={sourceWarehouseBatches.length === 0}
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white disabled:opacity-50"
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

                {activeSourceBatchEntry && (
                  <div className="mt-3 bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#64645F]">
                    <div>
                      کالا:{' '}
                      <strong dir="ltr" className="text-[#18181B] inline-block">
                        {activeSourceBatchEntry.batch.productName}
                      </strong>
                    </div>
                    <div>
                      تاریخ انقضا:{' '}
                      <strong dir="ltr" className="font-latin text-[#18181B]">
                        {formatExpiryDisplay(activeSourceBatchEntry.batch.expiryDate)}
                      </strong>
                    </div>
                    <div>
                      واحد: <strong className="text-[#18181B]">{activeSourceBatchEntry.batch.unit}</strong>
                    </div>
                    <div>
                      موجودی قابل ارسال:{' '}
                      <strong className="text-[#1D4ED8] tabular-nums">
                        {formatNumber(activeSourceBatchEntry.available)} {activeSourceBatchEntry.batch.unit}
                      </strong>
                    </div>
                  </div>
                )}
              </div>

              {/* Requested Transfer Quantity */}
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
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white disabled:opacity-50"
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
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            CASE C: عودت از خریدار (Customer Return linked to Sales Invoice)
           ============================================================ */}
        {source === 'CUSTOMER_RETURN' && (
          <div className="space-y-5 pt-2 border-t border-[#E6E4DD]">
            <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] rounded-lg px-4 py-3 text-xs flex items-start gap-2.5 leading-relaxed">
              <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                سند عودت از خریدار به کارتابل <strong>{activeWarehouse.name}</strong> ارسال می‌شود. بازگشت کالا به موجودی و اصلاح گزارش سود و زیان تنها پس از «تایید وصول عودتی» در کارتابل انجام خواهد شد.
              </span>
            </div>

            {/* Invoice Lookup */}
            <div>
              <label
                htmlFor="stockin-invoice-select"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                ۳. شماره فاکتور / حواله فروش
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[#64645F] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="جستجوی شماره فاکتور یا نام مشتری"
                    value={invoiceQuery}
                    onChange={(e) => {
                      const q = e.target.value;
                      setInvoiceQuery(q);
                      const exact = deliveredInvoices.find(
                        (inv) =>
                          inv.documentNumber.toLowerCase() === q.trim().toLowerCase(),
                      );
                      if (exact) {
                        handleSelectInvoice(exact.id);
                      }
                    }}
                    placeholder="جستجوی شماره فاکتور (مثلاً FA-1405-2001)..."
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg pr-9 pl-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
                <select
                  id="stockin-invoice-select"
                  value={selectedInvoiceId}
                  onChange={(e) => handleSelectInvoice(e.target.value)}
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                >
                  <option value="">-- انتخاب فاکتور فروش تحویل‌شده --</option>
                  {filteredInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.documentNumber} | {inv.customerName} ({inv.date})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Loaded Invoice Items */}
            {selectedInvoice && (
              <div className="space-y-3">
                <div className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#64645F]">
                  <div>
                    شماره فاکتور:{' '}
                    <strong dir="ltr" className="font-latin text-[#18181B]">
                      {selectedInvoice.documentNumber}
                    </strong>
                  </div>
                  <div>
                    خریدار: <strong className="text-[#18181B]">{selectedInvoice.customerName}</strong>
                  </div>
                  <div>
                    تاریخ فروش:{' '}
                    <strong dir="ltr" className="font-latin text-[#18181B]">
                      {selectedInvoice.date}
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
                      const pendingReturned = getPendingReturnQtyForInvoiceItem(
                        selectedInvoice.id,
                        item.id,
                        state.customerReturns,
                      );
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
                                if (isChecked && (!returnQuantities[item.id] || Number(returnQuantities[item.id]) <= 0)) {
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
                                  انقضا:{' '}
                                  <span dir="ltr" className="font-latin text-[#18181B]">
                                    {formatExpiryDisplay(item.expiryDate)}
                                  </span>
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64645F] tabular-nums">
                                <span>
                                  تحویل‌شده: <strong className="text-[#18181B]">{formatNumber(item.quantity)}</strong> {item.unit}
                                </span>
                                <span>
                                  عودت قبلی: <strong className="text-[#18181B]">{formatNumber(confirmedReturned)}</strong>
                                </span>
                                {pendingReturned > 0 && (
                                  <span className="text-[#B45309]">
                                    در انتظار تایید: <strong>{formatNumber(pendingReturned)}</strong>
                                  </span>
                                )}
                                <span className={remaining > 0 ? 'text-[#1D4ED8] font-medium' : 'text-[#DC2626]'}>
                                  مانده قابل عودت: <strong>{formatNumber(remaining)}</strong> {item.unit}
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
              </div>
            )}

            {/* Required Return Reason Dropdown + Dynamic Custom Reason */}
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="stockin-return-reason"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  ۴. دلیل عودت
                </label>
                <select
                  id="stockin-return-reason"
                  value={selectedReason}
                  onChange={(e) => setSelectedReason(e.target.value)}
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                >
                  {state.returnReasons.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                  <option value={CUSTOM_REASON_VALUE}>
                    سایر موارد (ثبت مورد جدید)
                  </option>
                </select>
              </div>

              {selectedReason === CUSTOM_REASON_VALUE && (
                <div className="flex items-center gap-2">
                  <input
                    id="stockin-custom-reason"
                    type="text"
                    aria-label="ثبت دلیل جدید عودت"
                    value={customReasonText}
                    onChange={(e) => setCustomReasonText(e.target.value)}
                    placeholder="دلیل جدید عودت را بنویسید (در لیست دلایل ذخیره می‌شود)..."
                    className="flex-1 bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomReason}
                    className="px-4 py-2.5 text-xs font-medium text-[#1D4ED8] border border-[#1D4ED8] hover:bg-[#EFF6FF] rounded-lg whitespace-nowrap"
                  >
                    ذخیره در لیست
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`text-xs rounded-lg px-4 py-3 border flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
            }`}
          >
            {feedback.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            className="px-6 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
          >
            {source === 'OTHER_SELLERS'
              ? 'ثبت ورود کالا در انبار'
              : source === 'OTHER_WAREHOUSES'
                ? 'ثبت حواله وارده (ارسال به کارتابل)'
                : 'ثبت سند عودت (ارسال به کارتابل)'}
          </button>
        </div>
      </form>
    </div>
  );
};
