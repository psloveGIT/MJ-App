import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatNumber, getTodayIsoDate } from '../core/domainLogic';
import {
  STOCK_IN_SOURCE_LABELS,
  type PluginComponentProps,
  type StockInSource,
} from '../core/types';

const UNIT_OPTIONS = ['عدد', 'بسته', 'سرنگ', 'ویال', 'جعبه'];

export const StockInPlugin: React.FC<PluginComponentProps> = ({
  activeWarehouse,
  currentUser,
}) => {
  const { state, submitStockIn } = useApp();
  const isAdmin = currentUser.role === 'ADMIN';

  const [entryDate, setEntryDate] = useState(getTodayIsoDate());
  const [source, setSource] = useState<StockInSource>('OTHER_SELLERS');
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

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const filteredCatalog = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return state.productCatalog;
    return state.productCatalog.filter((name) => name.toLowerCase().includes(q));
  }, [state.productCatalog, productQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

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
      source,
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
      text: `ورود ${qtyNum} ${unit} از محصول ${productName} به ${activeWarehouse.name} ثبت و موجودی به‌روزرسانی شد.`,
    });
    setQuantity('10');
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
    <div className="max-w-3xl mx-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E6E4DD] rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="pb-4 border-b border-[#E6E4DD]">
          <h2 className="text-base font-bold text-[#18181B]">
            فرم ثبت ورود کالا به {activeWarehouse.name}
          </h2>
          <p className="text-xs text-[#64645F] mt-1">
            در صورت وجود بچ با نام محصول و تاریخ انقضای یکسان در این انبار، تعداد جدید به موجودی فعلی افزوده می‌شود.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {/* 1. تاریخ ورود */}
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

          {/* 2. مبدا ورود */}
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
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
            >
              {Object.entries(STOCK_IN_SOURCE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* 3. نام محصول (قابل جستجو از کاتالوگ ۳۷ محصول) */}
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
                ۳. نام محصول (کاتالوگ {formatNumber(state.productCatalog.length)} محصول)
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

          {/* 4. تعداد */}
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
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          {/* 5. واحد شمارش */}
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
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
            >
              {UNIT_OPTIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          {/* 6. تاریخ انقضا */}
          <div className={isAdmin ? '' : 'sm:col-span-2'}>
            <label
              htmlFor="stockin-expiry"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              ۶. تاریخ انقضا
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

          {/* 7. قیمت خرید (فقط برای ادمین، کاملاً مخفی برای سایر کاربران) */}
          {isAdmin && (
            <div>
              <label
                htmlFor="stockin-purchase-price"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                ۷. قیمت خرید (تومان)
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
            ثبت ورود کالا در انبار
          </button>
        </div>
      </form>
    </div>
  );
};
