import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { CustomerManageableSelect } from '../../components/ManageableSelect';
import { ShamsiDatePicker } from '../../components/ShamsiDatePicker';
import { useApp } from '../../context/AppContext';
import {
  formatNumber,
  formatToman,
  getTodayShamsiDate,
} from '../../core/domainLogic';
import {
  DELIVERY_TIME_WINDOWS,
  type Customer,
  type GlobalPluginComponentProps,
} from '../../core/types';
import { formatShamsiDisplay } from '../../utils/jalali';

interface OrderBasketRow {
  productName: string;
  quantity: string;
  bonusQty: string;
  unitSalePrice: string;
}

const CUSTOM_WINDOW_VALUE = '__CUSTOM__';

/**
 * Blind-Inventory Order Entry Plugin ("ثبت سفارش"):
 * Accessible ONLY to MARKETER and ADMIN.
 * Strictly renders product names ONLY from the canonical 38-product catalog —
 * ZERO stock quantities, ZERO expiry dates, ZERO warehouse details, ZERO purchase prices.
 */
export const OrderEntryPlugin: React.FC<GlobalPluginComponentProps> = ({
  currentUser,
}) => {
  const {
    state,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    submitCustomerOrder,
  } = useApp();

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');

  // Delivery & payment terms (100% Shamsi date)
  const [paymentTermDays, setPaymentTermDays] = useState('0');
  const [requestedDeliveryDate, setRequestedDeliveryDate] = useState(
    getTodayShamsiDate(),
  );
  const [deliveryWindowOption, setDeliveryWindowOption] = useState(
    DELIVERY_TIME_WINDOWS[0],
  );
  const [customDeliveryWindow, setCustomDeliveryWindow] = useState('');

  // Product catalog search & basket
  const [productSearch, setProductSearch] = useState('');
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

  const selectedCustomer: Customer | undefined = useMemo(
    () => state.customers.find((c) => c.id === selectedCustomerId),
    [state.customers, selectedCustomerId],
  );

  const filteredCatalog = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return state.productCatalog;
    return state.productCatalog.filter((name) => name.toLowerCase().includes(q));
  }, [state.productCatalog, productSearch]);

  const basketSet = useMemo(
    () => new Set(basket.map((b) => b.productName)),
    [basket],
  );

  const myRecentOrders = useMemo(() => {
    return state.customerOrders.filter(
      (ord) => ord.createdByUserId === currentUser.id,
    );
  }, [state.customerOrders, currentUser.id]);

  const basketGrandTotal = useMemo(() => {
    return basket.reduce((sum, row) => {
      const qty = Number(row.quantity) || 0;
      const price = Number(row.unitSalePrice) || 0;
      if (qty > 0 && price > 0) return sum + qty * price;
      return sum;
    }, 0);
  }, [basket]);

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
      return [
        ...prev,
        { productName, quantity: '1', bonusQty: '0', unitSalePrice: '' },
      ];
    });
  };

  const handleRowChange = (
    productName: string,
    field: 'quantity' | 'bonusQty' | 'unitSalePrice',
    value: string,
  ) => {
    setBasket((prev) =>
      prev.map((row) =>
        row.productName === productName ? { ...row, [field]: value } : row,
      ),
    );
  };

  const handleRemoveProduct = (productName: string) => {
    setBasket((prev) => prev.filter((row) => row.productName !== productName));
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!selectedCustomer) {
      setFeedback({
        type: 'error',
        text: 'لطفاً ابتدا خریدار را انتخاب یا خریدار جدید اضافه کنید.',
      });
      return;
    }

    const termDays = Number(paymentTermDays);
    if (!Number.isInteger(termDays) || termDays < 0) {
      setFeedback({
        type: 'error',
        text: 'مهلت پرداخت (به روز) باید عدد صحیح و نامنفی باشد.',
      });
      return;
    }

    if (!requestedDeliveryDate.trim()) {
      setFeedback({
        type: 'error',
        text: 'لطفاً تاریخ شمسی تحویل محصول را مشخص کنید.',
      });
      return;
    }

    const finalDeliveryWindow =
      deliveryWindowOption === CUSTOM_WINDOW_VALUE
        ? customDeliveryWindow.trim()
        : deliveryWindowOption;

    if (!finalDeliveryWindow) {
      setFeedback({
        type: 'error',
        text: 'لطفاً بازه زمانی تحویل را مشخص کنید.',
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

    const parsedItems: Array<{
      productName: string;
      requestedQty: number;
      bonusQty: number;
      unitSalePrice: number;
    }> = [];

    for (const row of basket) {
      const qtyNum = Number(row.quantity);
      const bonusNum = row.bonusQty.trim() === '' ? 0 : Number(row.bonusQty);
      const priceNum = Number(row.unitSalePrice);

      if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
        setFeedback({
          type: 'error',
          text: `تعداد درخواستی برای ${row.productName} باید عدد صحیح بزرگ‌تر از صفر باشد.`,
        });
        return;
      }
      if (!Number.isInteger(bonusNum) || bonusNum < 0) {
        setFeedback({
          type: 'error',
          text: `تعداد اشانتیون برای ${row.productName} باید عدد صحیح نامنفی باشد.`,
        });
        return;
      }
      if (!Number.isFinite(priceNum) || priceNum <= 0) {
        setFeedback({
          type: 'error',
          text: `لطفاً قیمت فروش واحد معتبر (تومان) برای ${row.productName} وارد کنید.`,
        });
        return;
      }

      parsedItems.push({
        productName: row.productName,
        requestedQty: qtyNum,
        bonusQty: bonusNum,
        unitSalePrice: priceNum,
      });
    }

    const res = submitCustomerOrder({
      customerId: selectedCustomer.id,
      customerName: selectedCustomer.name,
      customerPhone: selectedCustomer.phone,
      customerAddress: selectedCustomer.address,
      paymentTermDays: termDays,
      requestedDeliveryDate,
      deliveryTimeWindow: finalDeliveryWindow,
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
      text: `سفارش فروش ${res.order.orderNumber} برای «${res.order.customerName}» با موفقیت ثبت شد و به کارتابل مدیریت ارسال گردید.`,
    });
    setBasket([]);
    setPaymentTermDays('0');
    setRequestedDeliveryDate(getTodayShamsiDate());
    setDeliveryWindowOption(DELIVERY_TIME_WINDOWS[0]);
    setCustomDeliveryWindow('');
  };

  return (
    <main className="no-print max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Page Title */}
      <div className="pb-4 border-b border-[#E6E4DD]">
        <div className="text-xs text-[#64645F]">فروش و بازاریابی</div>
        <h1 className="text-xl font-bold text-[#18181B] mt-0.5">ثبت سفارش</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column (RTL start): Searchable Canonical Product Catalog (Names ONLY) */}
        <section className="lg:col-span-5 bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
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

          <div className="max-h-[580px] overflow-y-auto divide-y divide-[#E6E4DD]">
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

        {/* Left Column (RTL end): Customer Directory, Delivery/Payment Terms & Line Items */}
        <section className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleSubmitOrder}
            className="bg-white border border-[#E6E4DD] rounded-xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#E6E4DD]">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#18181B]">
                  مشخصات خریدار، شرایط تحویل و اقلام سفارش
                </h2>
              </div>
              <span className="text-xs text-[#64645F] tabular-nums">
                {formatNumber(basket.length)} قلم انتخاب‌شده
              </span>
            </div>

            {/* 1. Searchable & Manageable Customer Directory (with Latin Short Code) */}
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-[#18181B]">
                انتخاب یا مدیریت خریدار
              </label>

              <CustomerManageableSelect
                customers={state.customers}
                selectedCustomerId={selectedCustomerId}
                onSelect={(cust) => {
                  setSelectedCustomerId(cust?.id ?? '');
                  setFeedback(null);
                }}
                onAdd={addCustomer}
                onUpdate={updateCustomer}
                onDelete={deleteCustomer}
              />

              {selectedCustomer && (
                <div className="bg-[#EFF6FF]/60 border border-[#1D4ED8]/20 rounded-lg px-4 py-3 text-xs space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#18181B]">
                      {selectedCustomer.name}
                    </span>
                    <span
                      dir="ltr"
                      className="font-latin text-[11px] font-bold px-1.5 py-0.5 rounded bg-white border border-[#1D4ED8]/25 text-[#1D4ED8]"
                    >
                      {selectedCustomer.shortCode}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-[#64645F]">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                      <span dir="ltr" className="font-latin">
                        {selectedCustomer.phone}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                      <span>{selectedCustomer.address}</span>
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Delivery & Payment Terms (Shamsi Date Picker) */}
            {selectedCustomer && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 p-4 bg-[#F8F7F4] border border-[#E6E4DD] rounded-xl">
                <div>
                  <label
                    htmlFor="order-payment-term"
                    className="block text-[11px] font-semibold text-[#18181B] mb-1"
                  >
                    مهلت پرداخت (به روز)
                  </label>
                  <input
                    id="order-payment-term"
                    type="number"
                    min={0}
                    step={1}
                    value={paymentTermDays}
                    onChange={(e) => setPaymentTermDays(e.target.value)}
                    placeholder="مثلاً 0، 15 یا 30"
                    className="w-full bg-white border border-[#E6E4DD] rounded-lg px-3 py-2 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-delivery-date"
                    className="block text-[11px] font-semibold text-[#18181B] mb-1"
                  >
                    تاریخ تحویل محصول (شمسی)
                  </label>
                  <ShamsiDatePicker
                    id="order-delivery-date"
                    value={requestedDeliveryDate}
                    onChange={setRequestedDeliveryDate}
                    compact
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-delivery-window"
                    className="block text-[11px] font-semibold text-[#18181B] mb-1"
                  >
                    بازه زمانی تحویل
                  </label>
                  <select
                    id="order-delivery-window"
                    value={deliveryWindowOption}
                    onChange={(e) => setDeliveryWindowOption(e.target.value)}
                    className="w-full bg-white border border-[#E6E4DD] rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#1D4ED8]"
                  >
                    {DELIVERY_TIME_WINDOWS.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                    <option value={CUSTOM_WINDOW_VALUE}>بازه دلخواه...</option>
                  </select>
                  {deliveryWindowOption === CUSTOM_WINDOW_VALUE && (
                    <input
                      type="text"
                      aria-label="بازه زمانی تحویل دلخواه"
                      value={customDeliveryWindow}
                      onChange={(e) => setCustomDeliveryWindow(e.target.value)}
                      placeholder="مثلاً ۹ تا ۱۱ صبح"
                      className="mt-1.5 w-full bg-white border border-[#E6E4DD] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#1D4ED8]"
                    />
                  )}
                </div>
              </div>
            )}

            {/* 3. Selected Product Line Items (Qty + Bonus + Unit Sale Price) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-[#18181B]">
                  اقلام سفارش (تعداد، اشانتیون و قیمت فروش واحد)
                </div>
                <span className="text-[11px] text-[#64645F]">
                  قیمت اشانتیون همواره ۰ تومان محاسبه می‌شود
                </span>
              </div>

              {basket.length === 0 ? (
                <div className="bg-[#F8F7F4] border border-dashed border-[#E6E4DD] rounded-lg p-6 text-center text-xs text-[#64645F]">
                  از فهرست سمت راست، محصولات مورد نظر را انتخاب کنید تا به این لیست اضافه شوند.
                </div>
              ) : (
                <div className="divide-y divide-[#E6E4DD] border border-[#E6E4DD] rounded-xl overflow-hidden">
                  {basket.map((row) => {
                    const lineTotal =
                      (Number(row.quantity) || 0) * (Number(row.unitSalePrice) || 0);
                    return (
                      <div
                        key={row.productName}
                        className="p-3.5 bg-white space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            dir="ltr"
                            className="text-sm font-bold text-[#18181B] text-left"
                          >
                            {row.productName}
                          </span>
                          <div className="flex items-center gap-3">
                            {lineTotal > 0 && (
                              <span className="text-xs font-semibold text-[#1D4ED8] tabular-nums">
                                جمع ردیف: {formatToman(lineTotal)}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveProduct(row.productName)}
                              aria-label={`حذف ${row.productName} از سفارش`}
                              className="p-1 text-[#64645F] hover:text-[#DC2626] rounded"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <div className="sm:col-span-3">
                            <label
                              htmlFor={`order-qty-${row.productName}`}
                              className="block text-[11px] text-[#64645F] mb-1"
                            >
                              تعداد
                            </label>
                            <input
                              id={`order-qty-${row.productName}`}
                              type="number"
                              min={1}
                              step={1}
                              value={row.quantity}
                              onChange={(e) =>
                                handleRowChange(
                                  row.productName,
                                  'quantity',
                                  e.target.value,
                                )
                              }
                              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-md px-2.5 py-1.5 text-xs text-center tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label
                              htmlFor={`order-bonus-${row.productName}`}
                              className="block text-[11px] text-[#64645F] mb-1"
                            >
                              اشانتیون
                            </label>
                            <input
                              id={`order-bonus-${row.productName}`}
                              type="number"
                              min={0}
                              step={1}
                              value={row.bonusQty}
                              onChange={(e) =>
                                handleRowChange(
                                  row.productName,
                                  'bonusQty',
                                  e.target.value,
                                )
                              }
                              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-md px-2.5 py-1.5 text-xs text-center tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                            />
                          </div>

                          <div className="sm:col-span-6">
                            <label
                              htmlFor={`order-price-${row.productName}`}
                              className="block text-[11px] text-[#64645F] mb-1"
                            >
                              قیمت فروش واحد (تومان)
                            </label>
                            <input
                              id={`order-price-${row.productName}`}
                              type="number"
                              min={1}
                              value={row.unitSalePrice}
                              onChange={(e) =>
                                handleRowChange(
                                  row.productName,
                                  'unitSalePrice',
                                  e.target.value,
                                )
                              }
                              placeholder="مثلاً 12000000"
                              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-md px-2.5 py-1.5 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {basketGrandTotal > 0 && (
                <div className="flex items-center justify-between bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-4 py-2.5 text-xs">
                  <span className="text-[#64645F]">
                    جمع کل مبلغ سفارش (بدون اشانتیون):
                  </span>
                  <strong className="text-sm text-[#18181B] tabular-nums">
                    {formatToman(basketGrandTotal)}
                  </strong>
                </div>
              )}
            </div>

            {feedback && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`rounded-lg px-4 py-3 text-xs flex items-center gap-2 border ${
                  feedback.type === 'error'
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                    : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                }`}
              >
                {feedback.type === 'success' && (
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold rounded-xl transition-colors"
            >
              ثبت سفارش
            </button>
          </form>

          {/* Blind Recent Orders Status */}
          <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E6E4DD] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                <h2 className="text-xs font-bold text-[#18181B]">
                  سفارش‌های ثبت‌شده توسط شما ({formatNumber(myRecentOrders.length)})
                </h2>
              </div>
            </div>

            {myRecentOrders.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#64645F]">
                هنوز سفارشی ثبت نکرده‌اید.
              </div>
            ) : (
              <div className="divide-y divide-[#E6E4DD]">
                {myRecentOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          dir="ltr"
                          className="font-latin font-semibold text-[#18181B]"
                        >
                          {ord.orderNumber}
                        </span>
                        <span className="text-[#64645F]">·</span>
                        <span className="font-medium text-[#18181B]">
                          {ord.customerName}
                        </span>
                        <span className="text-[#64645F]">·</span>
                        <span className="text-[#64645F]">
                          تحویل:{' '}
                          <span dir="ltr" className="font-latin">
                            {formatShamsiDisplay(ord.requestedDeliveryDate)}
                          </span>{' '}
                          ({ord.deliveryTimeWindow})
                        </span>
                      </div>
                      <div className="text-[11px] text-[#64645F] flex flex-wrap gap-x-3 gap-y-0.5">
                        {ord.items.map((it) => (
                          <span key={it.id}>
                            <strong dir="ltr" className="inline-block text-[#18181B]">
                              {it.productName}
                            </strong>{' '}
                            ({formatNumber(it.requestedQty)} عدد
                            {it.bonusQty > 0
                              ? ` + ${formatNumber(it.bonusQty)} اشانتیون`
                              : ''}
                            )
                          </span>
                        ))}
                      </div>
                    </div>

                    <div>
                      {ord.status === 'PENDING_REVIEW' ? (
                        <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>در انتظار تایید مدیریت</span>
                        </span>
                      ) : ord.status === 'PROCESSED' ? (
                        <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تایید و فاکتور صادر شد</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#DC2626] font-medium">
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {ord.status === 'PARTIALLY_REJECTED'
                              ? 'دارای قلم ردشده (کارتابل بازاریاب)'
                              : 'رد شده (کارتابل بازاریاب)'}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};
