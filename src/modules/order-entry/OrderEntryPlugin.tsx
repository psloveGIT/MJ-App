import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatNumber } from '../../core/domainLogic';
import type { GlobalPluginComponentProps } from '../../core/types';

interface OrderBasketRow {
  productName: string;
  quantity: string;
}

/**
 * Blind-Inventory Order Entry Plugin ("ثبت سفارش"):
 * Accessible ONLY to MARKETER and ADMIN.
 * Strictly renders product names ONLY from the 37-product catalog —
 * ZERO stock quantities, ZERO expiry dates, ZERO warehouse details, ZERO prices.
 */
export const OrderEntryPlugin: React.FC<GlobalPluginComponentProps> = ({
  currentUser,
}) => {
  const { state, submitCustomerOrder } = useApp();

  const [productSearch, setProductSearch] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [basket, setBasket] = useState<OrderBasketRow[]>([]);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  if (currentUser.role !== 'MARKETER' && currentUser.role !== 'ADMIN') {
    return (
      <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-center text-sm text-[#DC2626]">
        دسترسی به بخش ثبت سفارش فقط برای بازاریاب و مدیر کل مجاز است.
      </div>
    );
  }

  const filteredCatalog = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return state.productCatalog;
    return state.productCatalog.filter((name) => name.toLowerCase().includes(q));
  }, [state.productCatalog, productSearch]);

  const basketSet = useMemo(
    () => new Set(basket.map((b) => b.productName)),
    [basket],
  );

  // Recent orders submitted by the current user (strictly blind — no prices, no warehouses, no batches)
  const myRecentOrders = useMemo(() => {
    return state.customerOrders.filter(
      (ord) => ord.createdByUserId === currentUser.id,
    );
  }, [state.customerOrders, currentUser.id]);

  const handleAddProduct = (productName: string) => {
    setFeedback(null);
    setBasket((prev) => {
      const existing = prev.find((row) => row.productName === productName);
      if (existing) {
        const nextQty = Math.max(1, (Number(existing.quantity) || 0) + 1);
        return prev.map((row) =>
          row.productName === productName
            ? { ...row, quantity: String(nextQty) }
            : row,
        );
      }
      return [...prev, { productName, quantity: '1' }];
    });
  };

  const handleQtyChange = (productName: string, value: string) => {
    setBasket((prev) =>
      prev.map((row) =>
        row.productName === productName ? { ...row, quantity: value } : row,
      ),
    );
  };

  const handleRemoveProduct = (productName: string) => {
    setBasket((prev) => prev.filter((row) => row.productName !== productName));
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!customerName.trim()) {
      setFeedback({
        type: 'error',
        text: 'لطفاً نام خریدار / کلینیک / پزشک را وارد کنید.',
      });
      return;
    }

    if (basket.length === 0) {
      setFeedback({
        type: 'error',
        text: 'حداقل یک محصول از فهرست محصولات برای ثبت سفارش انتخاب کنید.',
      });
      return;
    }

    const parsedItems: Array<{ productName: string; requestedQty: number }> = [];
    for (const row of basket) {
      const qtyNum = Number(row.quantity);
      if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
        setFeedback({
          type: 'error',
          text: `تعداد درخواستی برای ${row.productName} باید عدد صحیح بزرگ‌تر از صفر باشد.`,
        });
        return;
      }
      parsedItems.push({
        productName: row.productName,
        requestedQty: qtyNum,
      });
    }

    const res = submitCustomerOrder({
      customerName: customerName.trim(),
      items: parsedItems,
    });

    if (!res.ok || !res.order) {
      setFeedback({
        type: 'error',
        text: res.error ?? 'خطا در ثبت سفارش.',
      });
      return;
    }

    setFeedback({
      type: 'success',
      text: `سفارش فروش ${res.order.orderNumber} برای «${res.order.customerName}» با موفقیت ثبت شد و جهت تایید مدیریت ارسال گردید.`,
    });
    setCustomerName('');
    setBasket([]);
  };

  return (
    <main className="no-print max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Page Title */}
      <div className="pb-4 border-b border-[#E6E4DD]">
        <div className="text-xs text-[#64645F]">فروش و بازاریابی</div>
        <h1 className="text-xl font-bold text-[#18181B] mt-0.5">ثبت سفارش</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column (RTL start): Searchable 37-Product Catalog (Names ONLY) */}
        <section className="lg:col-span-6 bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#E6E4DD] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#18181B]">
                فهرست محصولات قابل سفارش
              </h2>
              <span className="text-xs text-[#64645F] tabular-nums">
                {formatNumber(filteredCatalog.length)} محصول
              </span>
            </div>

            <div className="relative">
              <Search
                className="w-4 h-4 text-[#64645F] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="جستجوی نام محصول"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="جستجوی نام محصول (مثلاً Profhilo)..."
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg pr-9 pl-3 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>
          </div>

          <div className="max-h-[520px] overflow-y-auto divide-y divide-[#E6E4DD]">
            {filteredCatalog.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#64645F]">
                محصولی با این نام یافت نشد.
              </div>
            ) : (
              filteredCatalog.map((productName) => {
                const isAdded = basketSet.has(productName);
                return (
                  <div
                    key={productName}
                    className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-3 transition-colors ${
                      isAdded ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F8F7F4]/70'
                    }`}
                  >
                    <span
                      dir="ltr"
                      className="text-sm font-medium text-[#18181B] text-left"
                    >
                      {productName}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleAddProduct(productName)}
                      aria-label={`افزودن ${productName} به سفارش`}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        isAdded
                          ? 'bg-[#EFF6FF] border border-[#1D4ED8] text-[#1D4ED8] hover:bg-[#DBEAFE]'
                          : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isAdded ? 'افزایش تعداد' : 'افزودن به سفارش'}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Left Column (RTL end): Order Form & Selected Items */}
        <section className="lg:col-span-6 space-y-6">
          <form
            onSubmit={handleSubmitOrder}
            className="bg-white border border-[#E6E4DD] rounded-xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#E6E4DD]">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#18181B]">
                  اقلام سفارش و مشخصات خریدار
                </h2>
              </div>
              <span className="text-xs text-[#64645F] tabular-nums">
                {formatNumber(basket.length)} قلم انتخاب‌شده
              </span>
            </div>

            {/* Customer Name */}
            <div>
              <label
                htmlFor="order-customer-name"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                نام خریدار / کلینیک / پزشک
              </label>
              <input
                id="order-customer-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="مثلاً: کلینیک تخصصی زیبایی نیلوفر"
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            {/* Selected Items */}
            <div className="space-y-2.5">
              <div className="text-xs font-medium text-[#18181B]">
                محصولات انتخاب‌شده و تعداد درخواستی
              </div>

              {basket.length === 0 ? (
                <div className="bg-[#F8F7F4] border border-dashed border-[#E6E4DD] rounded-lg p-6 text-center text-xs text-[#64645F]">
                  از فهرست سمت راست، محصولات مورد نظر را انتخاب کنید تا به این لیست اضافه شوند.
                </div>
              ) : (
                <div className="divide-y divide-[#E6E4DD] border border-[#E6E4DD] rounded-lg">
                  {basket.map((row) => (
                    <div
                      key={row.productName}
                      className="px-4 py-3 flex items-center justify-between gap-3 bg-white"
                    >
                      <span
                        dir="ltr"
                        className="text-sm font-semibold text-[#18181B] flex-1 text-left"
                      >
                        {row.productName}
                      </span>

                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`order-qty-${row.productName}`}
                          className="text-xs text-[#64645F]"
                        >
                          تعداد:
                        </label>
                        <input
                          id={`order-qty-${row.productName}`}
                          type="number"
                          min={1}
                          value={row.quantity}
                          onChange={(e) =>
                            handleQtyChange(row.productName, e.target.value)
                          }
                          className="w-20 bg-[#F8F7F4] border border-[#E6E4DD] rounded-md px-2.5 py-1.5 text-sm text-center tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveProduct(row.productName)}
                          aria-label={`حذف ${row.productName} از سفارش`}
                          className="p-1.5 text-[#64645F] hover:text-[#DC2626] rounded-md"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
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

            <div className="pt-2">
              <button
                type="submit"
                className="w-full py-3 px-6 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors shadow-sm"
              >
                ثبت سفارش
              </button>
            </div>
          </form>

          {/* Blind Recent Orders Status List (NO stock, NO warehouse, NO expiry, NO price) */}
          {myRecentOrders.length > 0 && (
            <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E6E4DD] flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#64645F]" aria-hidden="true" />
                <h3 className="text-xs font-bold text-[#18181B]">
                  سفارش‌های ثبت‌شده توسط شما ({formatNumber(myRecentOrders.length)})
                </h3>
              </div>
              <div className="divide-y divide-[#E6E4DD]">
                {myRecentOrders.slice(0, 6).map((ord) => (
                  <div key={ord.id} className="px-5 py-3.5 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span dir="ltr" className="font-latin font-bold text-[#18181B]">
                          {ord.orderNumber}
                        </span>
                        <span className="text-[#64645F]">·</span>
                        <span className="font-medium text-[#18181B]">
                          {ord.customerName}
                        </span>
                      </div>
                      {ord.status === 'PENDING_REVIEW' ? (
                        <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>در انتظار تایید مدیریت</span>
                        </span>
                      ) : ord.status === 'PROCESSED' ? (
                        <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>بررسی و ثبت شد</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#DC2626] font-medium">
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>رد شد</span>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#64645F]">
                      {ord.items.map((it) => (
                        <span key={it.id} className="tabular-nums">
                          <span dir="ltr" className="font-medium text-[#18181B] inline-block">
                            {it.productName}
                          </span>{' '}
                          ({formatNumber(it.requestedQty)} عدد)
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
};
