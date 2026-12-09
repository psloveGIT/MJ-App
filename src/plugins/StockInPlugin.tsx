import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatNumber, formatToman, getTodayIsoDate } from '../core/domainLogic';
import {
  STOCK_IN_SOURCE_LABELS,
  type PluginComponentProps,
  type StockInSource,
} from '../core/types';

const UNIT_OPTIONS = ['سرنگ', 'ویال', 'بسته', 'عدد', 'جعبه'];

export const StockInPlugin: React.FC<PluginComponentProps> = ({
  activeWarehouse,
  currentUser,
}) => {
  const { state, submitStockIn } = useApp();
  const isAdmin = currentUser.role === 'ADMIN';

  const [entryDate, setEntryDate] = useState(getTodayIsoDate());
  const [source, setSource] = useState<StockInSource>('OTHER_SELLERS');
  const [sourceNote, setSourceNote] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState(state.productCatalog[0] ?? 'Profhilo');
  const [customProductMode, setCustomProductMode] = useState(false);
  const [customProductName, setCustomProductName] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [unit, setUnit] = useState('سرنگ');
  const [expiryDate, setExpiryDate] = useState('2028-06-30');
  const [purchasePrice, setPurchasePrice] = useState('');

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const filteredCatalog = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return state.productCatalog;
    return state.productCatalog.filter((name) => name.toLowerCase().includes(q));
  }, [state.productCatalog, productQuery]);

  const warehouseHistory = useMemo(
    () => state.stockInRecords.filter((r) => r.warehouseId === activeWarehouse.id),
    [state.stockInRecords, activeWarehouse.id],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const productName = customProductMode ? customProductName.trim() : selectedProduct;
    if (!productName) {
      setFeedback({ type: 'error', text: 'نام کالا را انتخاب یا وارد کنید.' });
      return;
    }

    const qtyNum = Number(quantity);
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      setFeedback({ type: 'error', text: 'تعداد ورود باید عدد صحیح بزرگ‌تر از صفر باشد.' });
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
      setFeedback({ type: 'error', text: 'تاریخ انقضا را به صورت معتبر انتخاب کنید.' });
      return;
    }

    let priceVal: number | null = null;
    if (isAdmin) {
      const parsed = Number(purchasePrice);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setFeedback({ type: 'error', text: 'لطفاً قیمت خرید واحد (تومان) را وارد کنید.' });
        return;
      }
      priceVal = parsed;
    }

    const res = submitStockIn({
      warehouseId: activeWarehouse.id,
      entryDate,
      source,
      sourceNote,
      productName,
      quantity: qtyNum,
      unit,
      expiryDate,
      purchasePrice: priceVal,
    });

    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error ?? 'خطا در ثبت ورود کالا.' });
      return;
    }

    setFeedback({
      type: 'success',
      text: `ورود ${qtyNum} ${unit} از کالای ${productName} به ${activeWarehouse.name} ثبت و موجودی به‌روزرسانی شد.`,
    });
    setQuantity('10');
    setSourceNote('');
    if (customProductMode) {
      setSelectedProduct(productName);
      setCustomProductName('');
      setCustomProductMode(false);
    }
    if (isAdmin) {
      setPurchasePrice('');
    }
  };

  return (
    <div className="space-y-6">
      {/* 7-Step Structured Intake Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E6E4DD] rounded-xl p-6 space-y-6"
      >
        <div className="pb-4 border-b border-[#E6E4DD]">
          <h2 className="text-base font-bold text-[#18181B]">
            فرم ثبت ورود کالا به {activeWarehouse.name}
          </h2>
          <p className="text-xs text-[#64645F] mt-1">
            در صورت وجود بچ با نام کالا و تاریخ انقضای یکسان در این انبار، تعداد جدید به موجودی فعلی افزوده می‌شود.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Step 1: Entry Date */}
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
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            />
          </div>

          {/* Step 2: Source */}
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
              onChange={(e) => setSource(e.target.value as StockInSource)}
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            >
              {Object.entries(STOCK_IN_SOURCE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* Optional Source Note */}
          <div>
            <label
              htmlFor="stockin-source-note"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              شرح مبدا / شماره سند تامین‌کننده (اختیاری)
            </label>
            <input
              id="stockin-source-note"
              type="text"
              value={sourceNote}
              onChange={(e) => setSourceNote(e.target.value)}
              placeholder="نام فروشنده یا شماره فاکتور"
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            />
          </div>

          {/* Step 3: Searchable Product Catalog + Custom Add */}
          <div className="md:col-span-2 lg:col-span-3">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor={customProductMode ? 'stockin-custom-product' : 'stockin-product-select'}
                className="text-xs font-medium text-[#18181B]"
              >
                ۳. انتخاب کالا (کاتالوگ {formatNumber(state.productCatalog.length)} قلمی)
              </label>
              <button
                type="button"
                onClick={() => setCustomProductMode((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F3D3E] hover:text-[#0A2B2C]"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {customProductMode ? 'بازگشت به انتخاب از کاتالوگ' : 'افزودن کالای جدید به کاتالوگ'}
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
                placeholder="Enter new product name (e.g. Revofil Plus)"
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="search"
                  aria-label="فیلتر لیست کالاها"
                  value={productQuery}
                  onChange={(e) => {
                    const q = e.target.value;
                    setProductQuery(q);
                    const match = state.productCatalog.find((p) =>
                      p.toLowerCase().includes(q.trim().toLowerCase()),
                    );
                    if (match) setSelectedProduct(match);
                  }}
                  placeholder="جستجو در نام کالا (مثلاً Profhilo)..."
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
                />
                <select
                  id="stockin-product-select"
                  dir="ltr"
                  value={selectedProduct}
                  onChange={(e) => setSelectedProduct(e.target.value)}
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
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

          {/* Step 4: Quantity */}
          <div>
            <label
              htmlFor="stockin-qty"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              ۴. تعداد
            </label>
            <input
              id="stockin-qty"
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            />
          </div>

          {/* Step 5: Unit */}
          <div>
            <label
              htmlFor="stockin-unit"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              ۵. واحد شمارش
            </label>
            <select
              id="stockin-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            >
              {UNIT_OPTIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          {/* Step 6: Expiry Date */}
          <div>
            <label
              htmlFor="stockin-expiry"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              ۶. تاریخ انقضا (میلادی)
            </label>
            <input
              id="stockin-expiry"
              type="date"
              dir="ltr"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            />
          </div>

          {/* Step 7: Purchase Price (ADMIN ONLY — strictly omitted for BRANCH_USER) */}
          {isAdmin && (
            <div className="md:col-span-2 lg:col-span-3">
              <label
                htmlFor="stockin-purchase-price"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                ۷. قیمت خرید واحد (تومان — فقط قابل مشاهده برای مدیر کل)
              </label>
              <input
                id="stockin-purchase-price"
                type="number"
                min={1}
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                placeholder="مثلاً 9800000"
                className="w-full max-w-md bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
              />
            </div>
          )}
        </div>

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
            className="px-6 py-2.5 text-sm font-medium text-white bg-[#0F3D3E] hover:bg-[#0A2B2C] rounded-lg transition-colors"
          >
            ثبت ورود کالا در انبار
          </button>
        </div>
      </form>

      {/* Recent Stock-In History for Active Warehouse */}
      <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6E4DD] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#18181B]">
            سوابق اخیر ورود کالا در {activeWarehouse.name}
          </h3>
          <span className="text-xs text-[#64645F] tabular-nums">
            {formatNumber(warehouseHistory.length)} سند
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-[#E6E4DD] bg-[#F8F7F4] text-xs font-semibold text-[#64645F]">
                <th className="py-3 px-4">تاریخ ورود</th>
                <th className="py-3 px-4">نام کالا</th>
                <th className="py-3 px-4">تعداد</th>
                <th className="py-3 px-4">تاریخ انقضا</th>
                <th className="py-3 px-4">مبدا</th>
                {isAdmin && <th className="py-3 px-4">قیمت خرید واحد</th>}
                <th className="py-3 px-4">ثبت‌کننده</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E4DD] text-sm">
              {warehouseHistory.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 7 : 6}
                    className="py-10 text-center text-xs text-[#64645F]"
                  >
                    هنوز سند ورودی برای این انبار ثبت نشده است.
                  </td>
                </tr>
              ) : (
                warehouseHistory.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#F8F7F4]/60">
                    <td className="py-3 px-4 font-latin text-xs" dir="ltr">
                      {rec.entryDate}
                    </td>
                    <td className="py-3 px-4 font-medium" dir="ltr">
                      {rec.productName}
                    </td>
                    <td className="py-3 px-4 tabular-nums">
                      {formatNumber(rec.quantity)} {rec.unit}
                    </td>
                    <td className="py-3 px-4 font-latin text-xs" dir="ltr">
                      {rec.expiryDate}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64645F]">
                      {STOCK_IN_SOURCE_LABELS[rec.source]}
                      {rec.sourceNote ? ` · ${rec.sourceNote}` : ''}
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-xs tabular-nums">
                        {rec.purchasePrice !== null ? formatToman(rec.purchasePrice) : '—'}
                      </td>
                    )}
                    <td className="py-3 px-4 text-xs text-[#64645F]">{rec.createdByName}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
