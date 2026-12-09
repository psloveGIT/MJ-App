import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  Filter,
  MapPin,
  Phone,
  Printer,
  ReceiptText,
  RotateCcw,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { ShamsiDatePicker } from '../components/ShamsiDatePicker';
import { useApp } from '../context/AppContext';
import {
  computePaymentOverdueStatus,
  formatExpiryDisplay,
  formatNumber,
  formatToman,
  getAvailableQty,
  getCartableSubTabCounts,
  getCurrentTimeHHMM,
  getTodayShamsiDate,
  type OrderItemReviewDecision,
} from '../core/domainLogic';
import { formatShamsiDisplay } from '../utils/jalali';
import {
  DELIVERY_TIME_WINDOWS,
  type AppState,
  type CheckDocType,
  type CustomerOrder,
  type PluginComponentProps,
  type PrintDocument,
  type SalesInvoice,
} from '../core/types';

const CHECK_DOC_TYPE_LABELS: Record<CheckDocType, string> = {
  CHECK: 'چک',
  DOCUMENT: 'سند',
};

type CartableStatusTab = 'PENDING' | 'COMPLETED';
type CartableCategory = 'ORDERS' | 'INVOICES' | 'TRANSFERS' | 'RETURNS' | 'CHECKS';

interface ItemDraftDecision {
  decision: 'APPROVE' | 'REJECT';
  warehouseId: string;
  batchId: string;
  approvedQty: string;
  approvedBonusQty: string;
  rejectionReason: string;
}

interface PendingOrderReviewCardProps {
  order: CustomerOrder;
  state: AppState;
  whNameMap: Map<string, string>;
  onReviewed: (
    orderId: string,
    decisions: OrderItemReviewDecision[],
  ) => { ok: boolean; error?: string; order?: CustomerOrder; generatedInvoices?: SalesInvoice[] };
  onReviewCompleted: (
    orderNumber: string,
    invoices: SalesInvoice[],
    rejectedCount: number,
  ) => void;
}

const PendingOrderReviewCard: React.FC<PendingOrderReviewCardProps> = ({
  order,
  state,
  whNameMap,
  onReviewed,
  onReviewCompleted,
}) => {
  const [drafts, setDrafts] = useState<Record<string, ItemDraftDecision>>({});
  const [cardError, setCardError] = useState<string | null>(null);

  const getProductBatchesInWarehouse = (productName: string, warehouseId: string) => {
    return state.batches
      .filter(
        (b) =>
          b.warehouseId === warehouseId &&
          b.productName.toLowerCase() === productName.toLowerCase(),
      )
      .map((b) => ({
        batch: b,
        available: getAvailableQty(b, state.transferVouchers, state.salesInvoices),
      }))
      .filter((entry) => entry.available > 0)
      .sort((a, b) => a.batch.expiryDate.localeCompare(b.batch.expiryDate));
  };

  const getWarehouseTotalAvailableForProduct = (
    productName: string,
    warehouseId: string,
  ): number => {
    return getProductBatchesInWarehouse(productName, warehouseId).reduce(
      (sum, entry) => sum + entry.available,
      0,
    );
  };

  const selectApprove = (
    itemId: string,
    productName: string,
    requestedQty: number,
    bonusQty: number,
  ) => {
    setCardError(null);
    const totalNeed = requestedQty + bonusQty;
    const bestWh =
      state.warehouses.find(
        (wh) => getWarehouseTotalAvailableForProduct(productName, wh.id) >= totalNeed,
      ) ??
      state.warehouses.find(
        (wh) => getWarehouseTotalAvailableForProduct(productName, wh.id) > 0,
      ) ??
      state.warehouses[0];

    const whId = bestWh?.id ?? '';
    const batches = whId ? getProductBatchesInWarehouse(productName, whId) : [];
    const firstBatch =
      batches.find((b) => b.available >= totalNeed) ?? batches[0];

    setDrafts((prev) => ({
      ...prev,
      [itemId]: {
        decision: 'APPROVE',
        warehouseId: whId,
        batchId: firstBatch?.batch.id ?? '',
        approvedQty: String(requestedQty),
        approvedBonusQty: String(bonusQty),
        rejectionReason: '',
      },
    }));
  };

  const selectReject = (itemId: string) => {
    setCardError(null);
    setDrafts((prev) => ({
      ...prev,
      [itemId]: {
        decision: 'REJECT',
        warehouseId: '',
        batchId: '',
        approvedQty: '0',
        approvedBonusQty: '0',
        rejectionReason: prev[itemId]?.rejectionReason ?? '',
      },
    }));
  };

  const handleWarehouseChange = (
    itemId: string,
    productName: string,
    requestedQty: number,
    bonusQty: number,
    nextWhId: string,
  ) => {
    setCardError(null);
    const totalNeed = requestedQty + bonusQty;
    const batches = getProductBatchesInWarehouse(productName, nextWhId);
    const bestBatch =
      batches.find((b) => b.available >= totalNeed) ?? batches[0];
    setDrafts((prev) => ({
      ...prev,
      [itemId]: {
        ...(prev[itemId] ?? {
          decision: 'APPROVE',
          warehouseId: nextWhId,
          batchId: '',
          approvedQty: String(requestedQty),
          approvedBonusQty: String(bonusQty),
          rejectionReason: '',
        }),
        decision: 'APPROVE',
        warehouseId: nextWhId,
        batchId: bestBatch?.batch.id ?? '',
      },
    }));
  };

  const handleBatchChange = (itemId: string, nextBatchId: string) => {
    setCardError(null);
    const current = drafts[itemId];
    if (!current) return;
    setDrafts((prev) => ({
      ...prev,
      [itemId]: {
        ...current,
        batchId: nextBatchId,
      },
    }));
  };

  const allDecided = order.items.every((it) => Boolean(drafts[it.id]));

  const handleFinalize = () => {
    setCardError(null);
    if (!allDecided) {
      setCardError('لطفاً وضعیت تایید یا رد را برای تمام اقلام سفارش مشخص کنید.');
      return;
    }

    const decisions: OrderItemReviewDecision[] = [];
    let rejectedCount = 0;

    for (const item of order.items) {
      const draft = drafts[item.id];
      if (!draft || draft.decision === 'REJECT') {
        const reason = (draft?.rejectionReason ?? '').trim();
        if (!reason) {
          setCardError(
            `لطفاً «دلیل رد درخواست» را برای قلم «${item.productName}» وارد کنید.`,
          );
          return;
        }
        rejectedCount += 1;
        decisions.push({
          orderItemId: item.id,
          decision: 'REJECT',
          rejectionReason: reason,
        });
        continue;
      }

      if (!draft.warehouseId || !draft.batchId) {
        setCardError(
          `برای قلم تاییدشده «${item.productName}» انبار و بچ معتبر با موجودی قابل ارسال انتخاب کنید.`,
        );
        return;
      }
      const qtyNum = Number(draft.approvedQty);
      const bonusNum = Number(draft.approvedBonusQty);
      if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
        setCardError(`تعداد تاییدشده برای «${item.productName}» باید عدد صحیح مثبت باشد.`);
        return;
      }
      if (!Number.isInteger(bonusNum) || bonusNum < 0) {
        setCardError(`تعداد اشانتیون تاییدشده برای «${item.productName}» نامعتبر است.`);
        return;
      }
      decisions.push({
        orderItemId: item.id,
        decision: 'APPROVE',
        warehouseId: draft.warehouseId,
        batchId: draft.batchId,
        approvedQty: qtyNum,
        approvedBonusQty: bonusNum,
      });
    }

    const res = onReviewed(order.id, decisions);
    if (!res.ok) {
      setCardError(res.error ?? 'خطا در نهایی‌سازی سفارش.');
      return;
    }
    onReviewCompleted(order.orderNumber, res.generatedInvoices ?? [], rejectedCount);
  };

  const orderTotalAmount = order.items.reduce(
    (sum, it) => sum + it.requestedQty * it.unitSalePrice,
    0,
  );

  return (
    <div className="bg-white border-2 border-[#1D4ED8]/25 rounded-xl overflow-hidden shadow-xs">
      {/* Order Card Header */}
      <div className="px-5 py-4 bg-[#EFF6FF]/70 border-b border-[#E6E4DD] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span
              className="inline-flex items-center gap-1.5 font-bold text-sm text-[#18181B] font-latin"
              dir="ltr"
            >
              <ClipboardList className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              <span>{order.orderNumber}</span>
            </span>
            <span aria-hidden="true" className="text-[#E6E4DD]">|</span>
            <span className="text-[#64645F]">
              خریدار: <strong className="text-[#18181B]">{order.customerName}</strong>
            </span>
            <span aria-hidden="true" className="text-[#64645F]">·</span>
            <span className="text-[#64645F]">
              بازاریاب: <strong className="text-[#18181B]">{order.createdByName}</strong>
            </span>
            <span aria-hidden="true" className="text-[#64645F]">·</span>
            <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>در انتظار بررسی مدیریت</span>
            </span>
          </div>

          <div className="text-xs font-bold text-[#1D4ED8] tabular-nums">
            جمع سفارش: {formatToman(orderTotalAmount)}
          </div>
        </div>

        {/* Customer Contact & Delivery Terms Strip */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-[#4B5563]">
          {order.customerPhone && (
            <span className="inline-flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
              <span dir="ltr" className="font-latin font-medium">
                {order.customerPhone}
              </span>
            </span>
          )}
          {order.customerAddress && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
              <span>{order.customerAddress}</span>
            </span>
          )}
          <span>
            مهلت پرداخت:{' '}
            <strong className="text-[#18181B] tabular-nums">
              {formatNumber(order.paymentTermDays)} روز
            </strong>
          </span>
          <span>
            تاریخ تحویل:{' '}
            <strong dir="ltr" className="font-latin text-[#18181B]">
              {order.requestedDeliveryDate}
            </strong>
          </span>
          <span>
            بازه تحویل:{' '}
            <strong className="text-[#18181B]">{order.deliveryTimeWindow}</strong>
          </span>
        </div>
      </div>

      {/* Requested Items */}
      <div className="divide-y divide-[#E6E4DD]">
        {order.items.map((item) => {
          const draft = drafts[item.id];
          const isApproved = draft?.decision === 'APPROVE';
          const isRejected = draft?.decision === 'REJECT';

          const availableBatches =
            isApproved && draft.warehouseId
              ? getProductBatchesInWarehouse(item.productName, draft.warehouseId)
              : [];
          const selectedBatchEntry = availableBatches.find(
            (e) => e.batch.id === draft?.batchId,
          );
          const draftTotalNeed =
            (Number(draft?.approvedQty) || 0) + (Number(draft?.approvedBonusQty) || 0);
          const exceedsStock =
            Boolean(selectedBatchEntry) && draftTotalNeed > selectedBatchEntry!.available;

          return (
            <div key={item.id} className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
                  <span dir="ltr" className="font-bold text-[#18181B]">
                    {item.productName}
                  </span>
                  <span className="text-xs text-[#64645F] tabular-nums">
                    تعداد فروش:{' '}
                    <strong className="text-[#18181B]">
                      {formatNumber(item.requestedQty)}
                    </strong>{' '}
                    عدد
                  </span>
                  {item.bonusQty > 0 && (
                    <span className="text-xs font-medium text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded-md tabular-nums">
                      + {formatNumber(item.bonusQty)} اشانتیون (بدون قیمت)
                    </span>
                  )}
                  <span className="text-xs text-[#64645F] tabular-nums">
                    قیمت فروش بازاریاب:{' '}
                    <strong className="text-[#1D4ED8]">
                      {formatToman(item.unitSalePrice)}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      selectApprove(
                        item.id,
                        item.productName,
                        item.requestedQty,
                        item.bonusQty,
                      )
                    }
                    aria-label={`تایید ${item.productName}`}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      isApproved
                        ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                        : 'bg-white border-[#E6E4DD] text-[#18181B] hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>تایید</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectReject(item.id)}
                    aria-label={`رد ${item.productName}`}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      isRejected
                        ? 'bg-[#DC2626] border-[#DC2626] text-white'
                        : 'bg-white border-[#E6E4DD] text-[#64645F] hover:border-[#DC2626] hover:text-[#DC2626]'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>رد</span>
                  </button>
                </div>
              </div>

              {/* Required Rejection Reason Box */}
              {isRejected && draft && (
                <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3.5 space-y-2">
                  <label
                    htmlFor={`ord-reject-reason-${item.id}`}
                    className="block text-xs font-semibold text-[#DC2626]"
                  >
                    دلیل رد درخواست (الزامی — به کارتابل بازاریاب ارسال می‌شود) *
                  </label>
                  <textarea
                    id={`ord-reject-reason-${item.id}`}
                    rows={2}
                    value={draft.rejectionReason}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [item.id]: { ...draft, rejectionReason: e.target.value },
                      }))
                    }
                    placeholder="مثلاً قیمت فروش کمتر از کف مصوب است یا موجودی این محصول ناکافی است..."
                    className="w-full bg-white border border-[#FECACA] rounded-md px-3 py-2 text-xs text-[#18181B] focus:outline-none focus:border-[#DC2626]"
                  />
                </div>
              )}

              {/* Inline Fulfillment Controls when Approved (NO sale price re-entry!) */}
              {isApproved && draft && (
                <div className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-4 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                    {/* 1. Warehouse Selector */}
                    <div className="md:col-span-4">
                      <label
                        htmlFor={`ord-wh-${item.id}`}
                        className="block text-[11px] font-medium text-[#18181B] mb-1"
                      >
                        انتخاب انبار ارسال
                      </label>
                      <select
                        id={`ord-wh-${item.id}`}
                        value={draft.warehouseId}
                        onChange={(e) =>
                          handleWarehouseChange(
                            item.id,
                            item.productName,
                            item.requestedQty,
                            item.bonusQty,
                            e.target.value,
                          )
                        }
                        className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-2 text-xs focus:outline-none focus:border-[#1D4ED8]"
                      >
                        {state.warehouses.map((wh) => {
                          const whStock = getWarehouseTotalAvailableForProduct(
                            item.productName,
                            wh.id,
                          );
                          return (
                            <option key={wh.id} value={wh.id}>
                              {wh.name} — موجودی قابل ارسال: {formatNumber(whStock)} عدد
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {/* 2. Batch & Expiry Selector */}
                    <div className="md:col-span-4">
                      <label
                        htmlFor={`ord-batch-${item.id}`}
                        className="block text-[11px] font-medium text-[#18181B] mb-1"
                      >
                        انتخاب موجودی و تاریخ انقضا
                      </label>
                      <select
                        id={`ord-batch-${item.id}`}
                        value={draft.batchId}
                        disabled={availableBatches.length === 0}
                        onChange={(e) => handleBatchChange(item.id, e.target.value)}
                        className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] disabled:bg-[#F3F4F6] disabled:text-[#9CA3AF]"
                      >
                        {availableBatches.length === 0 ? (
                          <option value="">
                            موجودی قابل ارسالی در {whNameMap.get(draft.warehouseId)} یافت نشد
                          </option>
                        ) : (
                          availableBatches.map(({ batch, available }) => (
                            <option key={batch.id} value={batch.id}>
                              انقضا: {formatExpiryDisplay(batch.expiryDate)} | قابل ارسال:{' '}
                              {formatNumber(available)} {batch.unit}
                              {batch.purchasePrice > 0
                                ? ` | خرید: ${formatToman(batch.purchasePrice)}`
                                : ''}
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    {/* 3. Approved Paid Qty */}
                    <div className="md:col-span-2">
                      <label
                        htmlFor={`ord-qty-${item.id}`}
                        className="block text-[11px] font-medium text-[#18181B] mb-1"
                      >
                        تعداد فروش
                      </label>
                      <input
                        id={`ord-qty-${item.id}`}
                        type="number"
                        min={1}
                        disabled={!selectedBatchEntry}
                        value={draft.approvedQty}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, approvedQty: e.target.value },
                          }))
                        }
                        className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-2 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8] disabled:bg-[#F3F4F6]"
                      />
                    </div>

                    {/* 4. Approved Bonus Qty */}
                    <div className="md:col-span-2">
                      <label
                        htmlFor={`ord-bonus-${item.id}`}
                        className="block text-[11px] font-medium text-[#18181B] mb-1"
                      >
                        اشانتیون
                      </label>
                      <input
                        id={`ord-bonus-${item.id}`}
                        type="number"
                        min={0}
                        disabled={!selectedBatchEntry}
                        value={draft.approvedBonusQty}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, approvedBonusQty: e.target.value },
                          }))
                        }
                        className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-2 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8] disabled:bg-[#F3F4F6]"
                      />
                    </div>
                  </div>

                  {selectedBatchEntry && (
                    <div
                      className={`text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                        exceedsStock ? 'text-[#DC2626] font-semibold' : 'text-[#64645F]'
                      }`}
                    >
                      <span>
                        مجموع خروج فیزیکی (فروش + اشانتیون):{' '}
                        <strong className="tabular-nums">{formatNumber(draftTotalNeed)}</strong> از{' '}
                        <strong className="tabular-nums">
                          {formatNumber(selectedBatchEntry.available)}
                        </strong>{' '}
                        عدد موجودی قابل ارسال
                      </span>
                      <span>
                        قیمت واحد ثبت‌شده توسط بازاریاب:{' '}
                        <strong className="text-[#18181B] tabular-nums">
                          {formatToman(item.unitSalePrice)}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer: Error & Finalize CTA */}
      <div className="px-5 py-4 bg-[#F8F7F4] border-t border-[#E6E4DD] flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#64645F]">
          {cardError ? (
            <span role="alert" className="text-[#DC2626] font-medium">
              {cardError}
            </span>
          ) : allDecided ? (
            <span>همه اقلام بررسی شده‌اند. آماده ثبت نهایی است.</span>
          ) : (
            <span>برای فعال شدن ثبت نهایی، وضعیت هر قلم را (تایید یا رد) مشخص کنید.</span>
          )}
        </div>

        <button
          type="button"
          disabled={!allDecided}
          onClick={handleFinalize}
          className={`px-5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            allDecided
              ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
              : 'bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed'
          }`}
        >
          ثبت نهایی و صدور فاکتور
        </button>
      </div>
    </div>
  );
};

export const CartablePlugin: React.FC<PluginComponentProps> = ({
  activeWarehouse,
  currentUser,
  onOpenPrint,
}) => {
  const {
    state,
    confirmTransferItemAction,
    confirmSaleDeliveryAction,
    confirmInvoiceCashCollectedAction,
    confirmReturnItemAction,
    acknowledgeCustomerReturnAction,
    reviewCustomerOrderAction,
    confirmCheckDocReceiptAction,
  } = useApp();

  const isAdmin = currentUser.role === 'ADMIN';
  const isCentralAdmin = activeWarehouse.isCentral && isAdmin;

  const [statusTab, setStatusTab] = useState<CartableStatusTab>('PENDING');
  const [activeCategory, setActiveCategory] = useState<CartableCategory>(
    isCentralAdmin ? 'ORDERS' : 'INVOICES',
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [issuedBanner, setIssuedBanner] = useState<{
    orderNumber: string;
    invoices: SalesInvoice[];
    rejectedCount: number;
  } | null>(null);

  // Live clock for overdue payment alarms (updates every 60 seconds)
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Multi-criteria Cartable Filter Bar
  const [filterCustomer, setFilterCustomer] = useState('');
  const [filterWarehouseId, setFilterWarehouseId] = useState('');
  const [filterTimeWindow, setFilterTimeWindow] = useState('');
  const [filterDeliveryDate, setFilterDeliveryDate] = useState('');

  // Per-invoice-item Actual Delivery Date & Time inputs
  const [deliveryDateDrafts, setDeliveryDateDrafts] = useState<Record<string, string>>({});
  const [deliveryTimeDrafts, setDeliveryTimeDrafts] = useState<Record<string, string>>({});

  // Sync default active category when switching between Central and Branch warehouses
  useEffect(() => {
    if (!isCentralAdmin && activeCategory === 'ORDERS') {
      setActiveCategory('INVOICES');
    }
  }, [isCentralAdmin, activeCategory]);

  const counts = useMemo(
    () => getCartableSubTabCounts(state, activeWarehouse.id),
    [state, activeWarehouse.id],
  );

  const whNameMap = useMemo(
    () => new Map(state.warehouses.map((w) => [w.id, w.name])),
    [state.warehouses],
  );

  const invoiceById = useMemo(
    () => new Map(state.salesInvoices.map((inv) => [inv.id, inv])),
    [state.salesInvoices],
  );

  const hasActiveFilters = Boolean(
    filterCustomer.trim() || filterWarehouseId || filterTimeWindow || filterDeliveryDate,
  );

  const clearFilters = () => {
    setFilterCustomer('');
    setFilterWarehouseId('');
    setFilterTimeWindow('');
    setFilterDeliveryDate('');
  };

  // 1. Marketer Orders (Central Admin ONLY)
  const marketerOrders = useMemo(() => {
    if (!isCentralAdmin) return [];
    const custQ = filterCustomer.trim().toLowerCase();
    return state.customerOrders.filter((ord) => {
      const statusMatch =
        statusTab === 'PENDING'
          ? ord.status === 'PENDING_REVIEW'
          : ord.status !== 'PENDING_REVIEW';
      if (!statusMatch) return false;
      if (custQ && !ord.customerName.toLowerCase().includes(custQ)) return false;
      if (filterTimeWindow && ord.deliveryTimeWindow !== filterTimeWindow) return false;
      if (filterDeliveryDate && ord.requestedDeliveryDate !== filterDeliveryDate) return false;
      if (filterWarehouseId) {
        const matchedWh = ord.items.some((it) => it.fulfilledWarehouseId === filterWarehouseId);
        if (!matchedWh) return false;
      }
      return true;
    });
  }, [
    state.customerOrders,
    isCentralAdmin,
    statusTab,
    filterCustomer,
    filterTimeWindow,
    filterDeliveryDate,
    filterWarehouseId,
  ]);

  // 2. Sales Invoices & Cash Collection
  const visibleInvoices = useMemo(() => {
    const custQ = filterCustomer.trim().toLowerCase();
    return state.salesInvoices.filter((inv) => {
      if (isCentralAdmin) {
        const isPendingForAdmin =
          (inv.sourceWarehouseId === activeWarehouse.id && inv.status === 'PENDING_DELIVERY') ||
          !inv.cashCollected;
        if (statusTab === 'PENDING' ? !isPendingForAdmin : isPendingForAdmin) {
          return false;
        }
      } else {
        if (inv.sourceWarehouseId !== activeWarehouse.id) return false;
        const isPendingForBranch = inv.status === 'PENDING_DELIVERY';
        if (statusTab === 'PENDING' ? !isPendingForBranch : isPendingForBranch) {
          return false;
        }
      }

      if (custQ && !inv.customerName.toLowerCase().includes(custQ)) return false;
      if (filterWarehouseId && inv.sourceWarehouseId !== filterWarehouseId) return false;
      if (filterTimeWindow && inv.deliveryTimeWindow !== filterTimeWindow) return false;
      if (filterDeliveryDate) {
        const matchReq = inv.requestedDeliveryDate === filterDeliveryDate;
        const matchAct = inv.actualDeliveryDate === filterDeliveryDate;
        const matchDate = inv.date === filterDeliveryDate;
        if (!matchReq && !matchAct && !matchDate) return false;
      }
      return true;
    });
  }, [
    state.salesInvoices,
    isCentralAdmin,
    activeWarehouse.id,
    statusTab,
    filterCustomer,
    filterWarehouseId,
    filterTimeWindow,
    filterDeliveryDate,
  ]);

  // 3. Incoming Inter-Warehouse Transfers
  const incomingTransfers = useMemo(() => {
    return state.transferVouchers.filter(
      (v) =>
        v.destinationWarehouseId === activeWarehouse.id &&
        (statusTab === 'PENDING' ? v.status === 'PENDING' : v.status === 'COMPLETED'),
    );
  }, [state.transferVouchers, activeWarehouse.id, statusTab]);

  // 4. Customer Returns (Central Admin sees ALL return alerts across all warehouses; Branch sees its own received returns)
  const incomingReturns = useMemo(() => {
    if (isCentralAdmin) {
      return state.customerReturns.filter((ret) =>
        statusTab === 'PENDING' ? !ret.adminAcknowledged : ret.adminAcknowledged,
      );
    }
    return state.customerReturns.filter(
      (ret) =>
        ret.receivingWarehouseId === activeWarehouse.id &&
        (statusTab === 'PENDING' ? ret.status === 'PENDING' : ret.status === 'COMPLETED'),
    );
  }, [state.customerReturns, isCentralAdmin, activeWarehouse.id, statusTab]);

  // 5. Checks & Documents
  const visibleChecksDocs = useMemo(() => {
    return state.checksDocs.filter((doc) => {
      const scopeMatch = isCentralAdmin
        ? true
        : doc.destinationWarehouseId === activeWarehouse.id ||
          doc.senderUserId === currentUser.id;
      if (!scopeMatch) return false;
      return statusTab === 'PENDING' ? doc.status === 'PENDING' : doc.status === 'RECEIVED';
    });
  }, [state.checksDocs, isCentralAdmin, activeWarehouse.id, currentUser.id, statusTab]);

  const handleConfirmTransferItem = (voucherId: string, itemId: string) => {
    setActionError(null);
    const res = confirmTransferItemAction(voucherId, itemId);
    if (!res.ok) {
      setActionError(res.error ?? 'خطا در تایید وصول کالا.');
    }
  };

  const handleConfirmSaleItem = (invoiceId: string, itemId: string) => {
    setActionError(null);
    const actualDate = deliveryDateDrafts[itemId] || getTodayShamsiDate();
    const actualTime = deliveryTimeDrafts[itemId] || getCurrentTimeHHMM();
    const res = confirmSaleDeliveryAction(invoiceId, itemId, actualDate, actualTime);
    if (!res.ok) {
      setActionError(res.error ?? 'خطا در تایید تحویل به مشتری.');
    }
  };

  const handleConfirmCashCollected = (invoiceId: string) => {
    setActionError(null);
    const res = confirmInvoiceCashCollectedAction(invoiceId);
    if (!res.ok) {
      setActionError(res.error ?? 'خطا در تایید وصول نقدینگی.');
    }
  };

  const handleConfirmReturnItem = (returnDocId: string, itemId: string) => {
    setActionError(null);
    const res = confirmReturnItemAction(returnDocId, itemId);
    if (!res.ok) {
      setActionError(res.error ?? 'خطا در تایید وصول عودتی.');
    }
  };

  const handleAcknowledgeReturn = (returnDocId: string) => {
    setActionError(null);
    const res = acknowledgeCustomerReturnAction(returnDocId);
    if (!res.ok) {
      setActionError(res.error ?? 'خطا در تایید مشاهده عودت.');
    }
  };

  const handleConfirmCheckReceipt = (docId: string) => {
    setActionError(null);
    const res = confirmCheckDocReceiptAction(docId);
    if (!res.ok) {
      setActionError(res.error ?? 'خطا در تایید وصول سند.');
    }
  };

  const handleOpenInvoicePrint = (doc: PrintDocument) => {
    onOpenPrint(doc);
  };

  const subTabs: Array<{
    id: CartableCategory;
    label: string;
    badge: number;
    icon: React.ReactNode;
  }> = isCentralAdmin
    ? [
        {
          id: 'ORDERS',
          label: 'سفارش‌های بازاریاب',
          badge: counts.orders,
          icon: <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: 'INVOICES',
          label: 'فاکتورها و وصول نقدینگی',
          badge: counts.invoices,
          icon: <ReceiptText className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: 'TRANSFERS',
          label: 'حواله‌های بین‌انباری',
          badge: counts.transfers,
          icon: <ArrowLeftRight className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: 'RETURNS',
          label: 'عودت از خریدار',
          badge: counts.returns,
          icon: <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: 'CHECKS',
          label: 'چک و اسناد',
          badge: counts.checks,
          icon: <FileCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
      ]
    : [
        {
          id: 'INVOICES',
          label: 'فاکتورهای فروش',
          badge: counts.invoices,
          icon: <ReceiptText className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: 'TRANSFERS',
          label: 'حواله‌های بین‌انباری',
          badge: counts.transfers,
          icon: <ArrowLeftRight className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: 'RETURNS',
          label: 'عودت از خریدار',
          badge: counts.returns,
          icon: <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: 'CHECKS',
          label: 'چک و اسناد',
          badge: counts.checks,
          icon: <FileCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
      ];

  const showFilterBar = activeCategory === 'ORDERS' || activeCategory === 'INVOICES';

  return (
    <div className="space-y-5">
      {/* Header + Pending/Completed Toggle */}
      <div className="bg-white border border-[#E6E4DD] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#18181B]">
            کارتابل عملیات {activeWarehouse.name}
          </h2>
          <p className="text-xs text-[#64645F] mt-0.5">
            {isCentralAdmin
              ? 'مدیریت دسته‌بندی‌شده سفارش‌های بازاریاب، وصول نقدینگی و آلارم تاخیر، حواله‌های بین‌انباری، عودت‌ها و چک و اسناد'
              : 'مدیریت دسته‌بندی‌شده تحویل فاکتورهای فروش، حواله‌های بین‌انباری، اقلام عودتی و اسناد ارسالی'}
          </p>
        </div>

        <div
          role="group"
          aria-label="فیلتر وضعیت کارتابل"
          className="flex items-center gap-1 p-1 bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg"
        >
          <button
            type="button"
            onClick={() => setStatusTab('PENDING')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              statusTab === 'PENDING'
                ? 'bg-[#1D4ED8] text-white'
                : 'text-[#64645F] hover:text-[#18181B]'
            }`}
          >
            در انتظار اقدام
          </button>
          <button
            type="button"
            onClick={() => setStatusTab('COMPLETED')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              statusTab === 'COMPLETED'
                ? 'bg-[#1D4ED8] text-white'
                : 'text-[#64645F] hover:text-[#18181B]'
            }`}
          >
            تکمیل شده
          </button>
        </div>
      </div>

      {/* Categorized Sub-Tabs Bar */}
      <div
        role="tablist"
        aria-label="دسته‌بندی کارتابل"
        className="flex flex-wrap items-center gap-2 bg-white border border-[#E6E4DD] rounded-xl p-2"
      >
        {subTabs.map((tabItem) => {
          const isActive = activeCategory === tabItem.id;
          return (
            <button
              key={tabItem.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveCategory(tabItem.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#1D4ED8] text-white shadow-xs'
                  : 'text-[#4B5563] hover:bg-[#F8F7F4] hover:text-[#18181B]'
              }`}
            >
              {tabItem.icon}
              <span>{tabItem.label}</span>
              {tabItem.badge > 0 && (
                <span
                  aria-label={`${tabItem.badge} مورد در انتظار`}
                  className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                    isActive
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-[#DC2626] text-white'
                  }`}
                >
                  {formatNumber(tabItem.badge)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Multi-Criteria Filter Bar for Orders & Invoices */}
      {showFilterBar && (
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B]">
              <Filter className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
              <span>فیلتر کارتابل</span>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-[#DC2626] hover:underline"
              >
                پاک کردن فیلترها
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="cartable-filter-customer"
                className="block text-[11px] font-medium text-[#64645F] mb-1"
              >
                خریدار
              </label>
              <input
                id="cartable-filter-customer"
                type="search"
                value={filterCustomer}
                onChange={(e) => setFilterCustomer(e.target.value)}
                placeholder="جستجوی نام خریدار..."
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="cartable-filter-warehouse"
                className="block text-[11px] font-medium text-[#64645F] mb-1"
              >
                محل ارسال / انبار
              </label>
              <select
                id="cartable-filter-warehouse"
                value={filterWarehouseId}
                onChange={(e) => setFilterWarehouseId(e.target.value)}
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              >
                <option value="">همه انبارها</option>
                {state.warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="cartable-filter-window"
                className="block text-[11px] font-medium text-[#64645F] mb-1"
              >
                بازه زمانی تحویل
              </label>
              <select
                id="cartable-filter-window"
                value={filterTimeWindow}
                onChange={(e) => setFilterTimeWindow(e.target.value)}
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              >
                <option value="">همه بازه‌های زمانی</option>
                {DELIVERY_TIME_WINDOWS.map((win) => (
                  <option key={win} value={win}>
                    {win}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="cartable-filter-date"
                className="block text-[11px] font-medium text-[#64645F] mb-1"
              >
                تاریخ تحویل (شمسی)
              </label>
              <ShamsiDatePicker
                id="cartable-filter-date"
                value={filterDeliveryDate}
                onChange={setFilterDeliveryDate}
                allowClear
                compact
                placeholder="1405/09/18"
                ariaLabel="تاریخ تحویل (شمسی)"
              />
            </div>
          </div>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs rounded-lg px-4 py-3"
        >
          {actionError}
        </div>
      )}

      {/* Post-Review Confirmation Banner with Instant A4 Print Actions */}
      {issuedBanner && (
        <div
          role="status"
          className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#047857]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              سفارش <strong dir="ltr" className="font-latin">{issuedBanner.orderNumber}</strong>{' '}
              بررسی شد:
              {issuedBanner.invoices.length > 0 && (
                <>
                  {' '}
                  <strong>{formatNumber(issuedBanner.invoices.length)} فاکتور فروش</strong> صادر و
                  به کارتابل انبار(های) انتخاب‌شده ارسال شد.
                </>
              )}
              {issuedBanner.rejectedCount > 0 && (
                <>
                  {' '}
                  <strong className="text-[#DC2626]">
                    {formatNumber(issuedBanner.rejectedCount)} قلم ردشده
                  </strong>{' '}
                  با دلیل رد به «کارتابل بازاریاب» بازگشت داده شد.
                </>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {issuedBanner.invoices.map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => handleOpenInvoicePrint({ type: 'SALE', invoice: inv })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  چاپ فاکتور A4 ({inv.documentNumber} · {whNameMap.get(inv.sourceWarehouseId)})
                </span>
              </button>
            ))}
            <button
              type="button"
              aria-label="بستن پیام صدور فاکتور"
              onClick={() => setIssuedBanner(null)}
              className="p-1 text-[#047857] hover:text-[#18181B]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================
          SUB-TAB 1 (Central Admin): سفارش‌های بازاریاب
         =================================================================== */}
      {activeCategory === 'ORDERS' && isCentralAdmin && (
        <section className="space-y-4">
          {marketerOrders.length === 0 ? (
            <div className="bg-white border border-[#E6E4DD] rounded-xl p-10 text-center text-xs text-[#64645F]">
              {statusTab === 'PENDING'
                ? 'سفارش جدیدی از سوی بازاریاب‌ها در انتظار بررسی مدیریت نیست.'
                : 'هنوز سفارش بررسی‌شده‌ای با این فیلتر یافت نشد.'}
            </div>
          ) : statusTab === 'PENDING' ? (
            marketerOrders.map((order) => (
              <PendingOrderReviewCard
                key={order.id}
                order={order}
                state={state}
                whNameMap={whNameMap}
                onReviewed={(orderId, decisions) =>
                  reviewCustomerOrderAction({ orderId, decisions })
                }
                onReviewCompleted={(orderNumber, invoices, rejectedCount) =>
                  setIssuedBanner({ orderNumber, invoices, rejectedCount })
                }
              />
            ))
          ) : (
            marketerOrders.map((order) => {
              const linkedInvoices = (order.generatedInvoiceIds ?? [])
                .map((id) => invoiceById.get(id))
                .filter((inv): inv is SalesInvoice => Boolean(inv));

              return (
                <div
                  key={order.id}
                  className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden"
                >
                  <div className="px-5 py-4 border-b border-[#E6E4DD] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-bold text-sm text-[#18181B] font-latin" dir="ltr">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true" className="text-[#E6E4DD]">|</span>
                      <span className="text-[#64645F]">
                        خریدار: <strong className="text-[#18181B]">{order.customerName}</strong>
                      </span>
                      <span aria-hidden="true" className="text-[#64645F]">·</span>
                      <span className="text-[#64645F]">
                        بازاریاب: <strong className="text-[#18181B]">{order.createdByName}</strong>
                      </span>
                      <span aria-hidden="true" className="text-[#64645F]">·</span>
                      {order.status === 'PROCESSED' ? (
                        <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تایید و صدور فاکتور ({order.reviewedAt})</span>
                        </span>
                      ) : order.status === 'PARTIALLY_REJECTED' ? (
                        <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تایید جزئی / بخشی ردشده ({order.reviewedAt})</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#DC2626] font-medium">
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>رد شده ({order.reviewedAt})</span>
                        </span>
                      )}
                    </div>

                    {linkedInvoices.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {linkedInvoices.map((inv) => (
                          <button
                            key={inv.id}
                            type="button"
                            onClick={() => handleOpenInvoicePrint({ type: 'SALE', invoice: inv })}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] border border-[#E6E4DD] hover:border-[#1D4ED8] rounded-lg whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>چاپ فاکتور A4 ({inv.documentNumber})</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="divide-y divide-[#E6E4DD]">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <span dir="ltr" className="font-semibold text-sm text-[#18181B]">
                            {item.productName}
                          </span>
                          <span className="text-[#64645F] tabular-nums">
                            فروش: {formatNumber(item.approvedQty ?? item.requestedQty)}
                          </span>
                          {(item.approvedBonusQty ?? item.bonusQty) > 0 && (
                            <span className="text-[#047857] tabular-nums">
                              + {formatNumber(item.approvedBonusQty ?? item.bonusQty)} اشانتیون
                            </span>
                          )}
                          <span className="text-[#64645F] tabular-nums">
                            قیمت: <strong className="text-[#18181B]">{formatToman(item.unitSalePrice)}</strong>
                          </span>
                          {item.status === 'APPROVED' && (
                            <>
                              <span className="text-[#64645F]">
                                انبار ارسال:{' '}
                                <strong className="text-[#18181B]">
                                  {whNameMap.get(item.fulfilledWarehouseId ?? '')}
                                </strong>
                              </span>
                              <span className="text-[#64645F]">
                                انقضا:{' '}
                                <span dir="ltr" className="font-latin text-[#18181B]">
                                  {formatExpiryDisplay(item.fulfilledExpiryDate ?? '')}
                                </span>
                              </span>
                            </>
                          )}
                          {item.status === 'REJECTED' && item.rejectionReason && (
                            <span className="text-[#DC2626]">
                              دلیل رد: {item.rejectionReason}
                            </span>
                          )}
                        </div>

                        {item.status === 'APPROVED' ? (
                          <span className="text-[#047857] font-medium">
                            تایید شده ({item.generatedInvoiceNumber})
                          </span>
                        ) : (
                          <span className="text-[#DC2626] font-medium">رد شده</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {/* ===================================================================
          SUB-TAB 2: فاکتورها و وصول نقدینگی (Admin) / فاکتورهای فروش (Branch)
         =================================================================== */}
      {activeCategory === 'INVOICES' && (
        <section className="space-y-4">
          {visibleInvoices.length === 0 ? (
            <div className="bg-white border border-[#E6E4DD] rounded-xl p-10 text-center text-xs text-[#64645F]">
              {statusTab === 'PENDING'
                ? isCentralAdmin
                  ? 'فاکتور فروش آماده تحویل یا فاکتور وصول‌نشده‌ای در کارتابل وجود ندارد.'
                  : 'فاکتور فروشی در انتظار تحویل به مشتری در این انبار وجود ندارد.'
                : 'هنوز فاکتور تکمیل‌شده‌ای با این فیلتر وجود ندارد.'}
            </div>
          ) : (
            visibleInvoices.map((invoice) => {
              const paymentStatus = isCentralAdmin
                ? computePaymentOverdueStatus(invoice, nowMs)
                : null;
              const highlightRed = Boolean(isCentralAdmin && !invoice.cashCollected);
              const isOwnWarehouseInvoice = invoice.sourceWarehouseId === activeWarehouse.id;
              const invoiceTotal = invoice.items.reduce(
                (sum, it) => sum + (it.salePrice !== null ? it.salePrice * it.quantity : 0),
                0,
              );

              return (
                <div
                  key={invoice.id}
                  className={`bg-white rounded-xl overflow-hidden ${
                    highlightRed
                      ? 'border-2 border-[#DC2626]/60 shadow-xs'
                      : 'border border-[#E6E4DD]'
                  }`}
                >
                  {/* Admin Unpaid / Overdue Alarm Top Ribbon */}
                  {highlightRed && paymentStatus && (
                    <div
                      className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 text-xs ${
                        paymentStatus.isOverdue
                          ? 'bg-[#DC2626] text-white border-[#B91C1C]'
                          : 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold">
                        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{paymentStatus.label}</span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="tabular-nums font-semibold">
                          مبلغ فاکتور: {formatToman(invoiceTotal)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleConfirmCashCollected(invoice.id)}
                          aria-label={`تایید وصول نقدینگی ${invoice.documentNumber}`}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                            paymentStatus.isOverdue
                              ? 'bg-white text-[#DC2626] hover:bg-[#FEE2E2]'
                              : 'bg-[#047857] text-white hover:bg-[#065F46]'
                          }`}
                        >
                          <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تایید وصول نقدینگی</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Invoice Card Header */}
                  <div className="px-5 py-4 border-b border-[#E6E4DD] flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-bold text-sm text-[#18181B] font-latin" dir="ltr">
                          {invoice.documentNumber}
                        </span>
                        <span aria-hidden="true" className="text-[#E6E4DD]">|</span>
                        <span className="text-[#64645F]">
                          خریدار: <strong className="text-[#18181B]">{invoice.customerName}</strong>
                        </span>
                        <span aria-hidden="true" className="text-[#64645F]">·</span>
                        <span className="text-[#64645F]">
                          انبار ارسال:{' '}
                          <strong className="text-[#18181B]">
                            {whNameMap.get(invoice.sourceWarehouseId)}
                          </strong>
                        </span>
                        <span aria-hidden="true" className="text-[#64645F]">·</span>
                        {invoice.status === 'PENDING_DELIVERY' ? (
                          <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>در انتظار تحویل به مشتری</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              تحویل شده
                              {invoice.actualDeliveryDate
                                ? ` (${invoice.actualDeliveryDate}${
                                    invoice.actualDeliveryTime
                                      ? ` ساعت ${invoice.actualDeliveryTime}`
                                      : ''
                                  })`
                                : ''}
                            </span>
                          </span>
                        )}
                        {isCentralAdmin && invoice.cashCollected && (
                          <span className="inline-flex items-center gap-1 text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded-md font-medium">
                            <Wallet className="w-3 h-3" aria-hidden="true" />
                            <span>وصول نقدینگی تایید شد</span>
                          </span>
                        )}
                      </div>

                      {/* Delivery & Customer Info Strip */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64645F]">
                        {invoice.customerPhone && (
                          <span dir="ltr" className="font-latin">
                            تلفن: {invoice.customerPhone}
                          </span>
                        )}
                        {invoice.customerAddress && (
                          <span>آدرس: {invoice.customerAddress}</span>
                        )}
                        <span>
                          مهلت پرداخت:{' '}
                          <strong className="text-[#18181B] tabular-nums">
                            {formatNumber(invoice.paymentTermDays ?? 0)} روز
                          </strong>
                        </span>
                        {invoice.requestedDeliveryDate && (
                          <span>
                            تحویل درخواستی:{' '}
                            <strong dir="ltr" className="font-latin text-[#18181B]">
                              {invoice.requestedDeliveryDate}
                            </strong>
                            {invoice.deliveryTimeWindow ? ` (${invoice.deliveryTimeWindow})` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenPrint({ type: 'SALE', invoice })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] border border-[#E6E4DD] hover:border-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>چاپ فاکتور A4</span>
                    </button>
                  </div>

                  {/* Invoice Line Items */}
                  <div className="divide-y divide-[#E6E4DD]">
                    {invoice.items.map((item) => {
                      const draftDate = deliveryDateDrafts[item.id] ?? getTodayShamsiDate();
                      const draftTime = deliveryTimeDrafts[item.id] ?? getCurrentTimeHHMM();
                      const bonusQty = item.bonusQty ?? 0;

                      return (
                        <div
                          key={item.id}
                          className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
                        >
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
                            <span dir="ltr" className="font-semibold text-[#18181B]">
                              {item.productName}
                            </span>
                            <span className="text-xs text-[#64645F] tabular-nums">
                              تعداد:{' '}
                              <strong className="text-[#18181B]">
                                {formatNumber(item.quantity)}
                              </strong>{' '}
                              {item.unit}
                            </span>
                            {bonusQty > 0 && (
                              <span className="text-xs font-medium text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded-md tabular-nums">
                                + {formatNumber(bonusQty)} اشانتیون (بدون قیمت)
                              </span>
                            )}
                            <span className="text-xs text-[#64645F]">
                              انقضا (میلادی):{' '}
                              <span dir="ltr" className="font-latin text-[#18181B]">
                                {formatExpiryDisplay(item.expiryDate)}
                              </span>
                            </span>
                            {isAdmin && (
                              <span className="text-xs text-[#64645F] tabular-nums">
                                قیمت واحد:{' '}
                                <strong className="text-[#18181B]">
                                  {item.salePrice !== null
                                    ? formatToman(item.salePrice)
                                    : 'در انتظار ثبت قیمت فروش'}
                                </strong>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {item.delivered ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1.5 rounded-lg">
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  تحویل شد ({formatShamsiDisplay(item.actualDeliveryDate || item.deliveredAt)}
                                  {item.actualDeliveryTime ? ` · ${item.actualDeliveryTime}` : ''})
                                </span>
                              </span>
                            ) : isOwnWarehouseInvoice || isAdmin ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="w-36">
                                  <ShamsiDatePicker
                                    compact
                                    value={draftDate}
                                    onChange={(val) =>
                                      setDeliveryDateDrafts((prev) => ({
                                        ...prev,
                                        [item.id]: val,
                                      }))
                                    }
                                    ariaLabel={`تاریخ تحویل واقعی ${item.productName}`}
                                  />
                                </div>
                                <input
                                  type="time"
                                  dir="ltr"
                                  aria-label={`ساعت تحویل واقعی ${item.productName}`}
                                  value={draftTime}
                                  onChange={(e) =>
                                    setDeliveryTimeDrafts((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-md px-2 py-1.5 text-xs font-latin focus:outline-none focus:border-[#1D4ED8]"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleConfirmSaleItem(invoice.id, item.id)}
                                  aria-label={`تایید تحویل به مشتری ${item.productName}`}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
                                >
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>تایید تحویل به مشتری</span>
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-[#B45309] font-medium">
                                در انتظار تحویل توسط {whNameMap.get(invoice.sourceWarehouseId)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {/* ===================================================================
          SUB-TAB 3: حواله‌های بین‌انباری
         =================================================================== */}
      {activeCategory === 'TRANSFERS' && (
        <section className="space-y-4">
          {incomingTransfers.length === 0 ? (
            <div className="bg-white border border-[#E6E4DD] rounded-xl p-10 text-center text-xs text-[#64645F]">
              {statusTab === 'PENDING'
                ? 'حواله وارده در انتظار وصول برای این انبار وجود ندارد.'
                : 'هنوز حواله وارده تکمیل‌شده‌ای ثبت نشده است.'}
            </div>
          ) : (
            incomingTransfers.map((voucher) => (
              <div
                key={voucher.id}
                className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-[#E6E4DD] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-bold text-sm text-[#18181B] font-latin" dir="ltr">
                      {voucher.documentNumber}
                    </span>
                    <span aria-hidden="true" className="text-[#E6E4DD]">|</span>
                    <span className="text-[#64645F]">
                      از: <strong className="text-[#18181B]">{whNameMap.get(voucher.sourceWarehouseId)}</strong>
                    </span>
                    <span aria-hidden="true" className="text-[#64645F]">·</span>
                    <span className="font-latin text-[#64645F]" dir="ltr">
                      {voucher.date}
                    </span>
                    <span aria-hidden="true" className="text-[#64645F]">·</span>
                    {voucher.status === 'PENDING' ? (
                      <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>در انتظار وصول</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>وصول کامل</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenPrint({ type: 'TRANSFER', voucher })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] border border-[#E6E4DD] hover:border-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>چاپ حواله A4</span>
                  </button>
                </div>

                <div className="divide-y divide-[#E6E4DD]">
                  {voucher.items.map((item) => (
                    <div
                      key={item.id}
                      className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex flex-wrap items-center gap-3 text-sm">
                        <span dir="ltr" className="font-medium text-[#18181B]">
                          {item.productName}
                        </span>
                        <span className="text-xs text-[#64645F] tabular-nums">
                          تعداد: <strong className="text-[#18181B]">{formatNumber(item.quantity)}</strong> {item.unit}
                        </span>
                        <span className="text-xs text-[#64645F]">
                          انقضا:{' '}
                          <span dir="ltr" className="font-latin text-[#18181B]">
                            {formatExpiryDisplay(item.expiryDate)}
                          </span>
                        </span>
                      </div>

                      <div>
                        {item.confirmed ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1.5 rounded-lg">
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>وصول شد ({item.confirmedAt})</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleConfirmTransferItem(voucher.id, item.id)}
                            aria-label={`تایید وصول ${item.productName}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تایید وصول</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* ===================================================================
          SUB-TAB 4: عودت از خریدار (Return Alert Notifications for Admin + Return Logs)
         =================================================================== */}
      {activeCategory === 'RETURNS' && (
        <section className="space-y-4">
          {incomingReturns.length === 0 ? (
            <div className="bg-white border border-[#E6E4DD] rounded-xl p-10 text-center text-xs text-[#64645F]">
              {isCentralAdmin
                ? statusTab === 'PENDING'
                  ? 'هشدار عودت جدیدی در انتظار مشاهده و تایید مدیریت نیست.'
                  : 'هنوز سند عودت مشاهده‌شده‌ای ثبت نشده است.'
                : statusTab === 'PENDING'
                  ? 'سند عودت در انتظار تایید برای این انبار وجود ندارد.'
                  : 'هنوز سند عودتی برای این انبار ثبت نشده است.'}
            </div>
          ) : (
            incomingReturns.map((retDoc) => {
              const showAlertRibbon = isCentralAdmin && !retDoc.adminAcknowledged;
              return (
                <div
                  key={retDoc.id}
                  className={`bg-white rounded-xl overflow-hidden ${
                    showAlertRibbon
                      ? 'border-2 border-[#DC2626]/65 shadow-xs'
                      : 'border border-[#E6E4DD]'
                  }`}
                >
                  {showAlertRibbon && (
                    <div className="px-5 py-2.5 bg-[#FEF2F2] border-b border-[#FECACA] text-[#DC2626] flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 font-bold">
                        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          هشدار عودت از خریدار — موجودی {whNameMap.get(retDoc.receivingWarehouseId)} افزایش یافت و فاکتور {retDoc.originalInvoiceNumber} اصلاح شد
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAcknowledgeReturn(retDoc.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold transition whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>تایید و مشاهده شد</span>
                      </button>
                    </div>
                  )}

                  <div className="px-5 py-4 border-b border-[#E6E4DD] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span
                        className="inline-flex items-center gap-1.5 font-bold text-sm text-[#18181B] font-latin"
                        dir="ltr"
                      >
                        <RotateCcw className="w-4 h-4 text-[#B45309]" aria-hidden="true" />
                        <span>{retDoc.documentNumber}</span>
                      </span>
                      <span aria-hidden="true" className="text-[#E6E4DD]">|</span>
                      <span className="text-[#64645F]">
                        مرجع فاکتور:{' '}
                        <strong dir="ltr" className="font-latin text-[#1D4ED8]">
                          {retDoc.originalInvoiceNumber}
                        </strong>
                      </span>
                      <span aria-hidden="true" className="text-[#64645F]">·</span>
                      <span className="text-[#64645F]">
                        خریدار: <strong className="text-[#18181B]">{retDoc.customerName}</strong>
                      </span>
                      <span aria-hidden="true" className="text-[#64645F]">·</span>
                      <span className="text-[#64645F]">
                        انبار دریافت‌کننده:{' '}
                        <strong className="text-[#18181B]">
                          {whNameMap.get(retDoc.receivingWarehouseId)}
                        </strong>
                      </span>
                      <span aria-hidden="true" className="text-[#64645F]">·</span>
                      <span className="font-mono text-[#64645F]" dir="ltr">
                        {formatShamsiDisplay(retDoc.date)}
                      </span>
                      <span aria-hidden="true" className="text-[#64645F]">·</span>
                      <span className="text-[#B45309] font-medium">دلیل: {retDoc.reason}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isCentralAdmin && retDoc.adminAcknowledged && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 rounded-lg">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>مشاهده شد ({formatShamsiDisplay(retDoc.adminAcknowledgedAt)})</span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenPrint({ type: 'RETURN', returnDoc: retDoc })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] border border-[#E6E4DD] hover:border-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>چاپ سند عودت A4</span>
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-[#E6E4DD]">
                    {retDoc.items.map((item) => (
                      <div
                        key={item.id}
                        className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="flex flex-wrap items-center gap-3 text-sm">
                          <span dir="ltr" className="font-medium text-[#18181B]">
                            {item.productName}
                          </span>
                          <span className="text-xs text-[#64645F] tabular-nums">
                            تعداد عودتی:{' '}
                            <strong className="text-[#18181B]">{formatNumber(item.quantity)}</strong>{' '}
                            {item.unit}
                          </span>
                          <span className="text-xs text-[#64645F]">
                            انقضا (میلادی):{' '}
                            <span dir="ltr" className="font-latin text-[#18181B]">
                              {formatExpiryDisplay(item.expiryDate)}
                            </span>
                          </span>
                        </div>

                        <div>
                          {item.confirmed ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1.5 rounded-lg">
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                به موجودی انبار اضافه شد ({formatShamsiDisplay(item.confirmedAt)})
                              </span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleConfirmReturnItem(retDoc.id, item.id)}
                              aria-label={`تایید وصول عودتی ${item.productName}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>تایید وصول عودتی</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {/* ===================================================================
          SUB-TAB 5: چک و اسناد
         =================================================================== */}
      {activeCategory === 'CHECKS' && (
        <section className="space-y-4">
          {visibleChecksDocs.length === 0 ? (
            <div className="bg-white border border-[#E6E4DD] rounded-xl p-10 text-center text-xs text-[#64645F]">
              {statusTab === 'PENDING'
                ? 'چک یا سندی در انتظار تایید وصول وجود ندارد.'
                : 'هنوز چک یا سند وصول‌شده‌ای ثبت نشده است.'}
            </div>
          ) : (
            <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden divide-y divide-[#E6E4DD]">
              {visibleChecksDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-md font-semibold ${
                          doc.type === 'CHECK'
                            ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]'
                            : 'bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]'
                        }`}
                      >
                        {CHECK_DOC_TYPE_LABELS[doc.type]}
                      </span>
                      <span className="font-bold text-sm text-[#18181B]">
                        {doc.description}
                      </span>
                      {doc.documentNumber && (
                        <span className="text-[#64645F]">
                          شماره:{' '}
                          <strong dir="ltr" className="font-latin text-[#18181B]">
                            {doc.documentNumber}
                          </strong>
                        </span>
                      )}
                      {doc.amount !== null && doc.amount !== undefined && (
                        <span className="font-semibold text-[#1D4ED8] tabular-nums">
                          {formatToman(doc.amount)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64645F]">
                      <span>
                        ارسال‌کننده: <strong className="text-[#18181B]">{doc.senderName}</strong>
                      </span>
                      <span>
                        محل ارسال:{' '}
                        <strong className="text-[#18181B]">
                          {whNameMap.get(doc.destinationWarehouseId) ?? '—'}
                        </strong>
                      </span>
                      <span>
                        تاریخ ارسال:{' '}
                        <strong dir="ltr" className="font-latin text-[#18181B]">
                          {doc.sentDate}
                        </strong>
                      </span>
                      {doc.docDate && (
                        <span>
                          تاریخ سند/سررسید:{' '}
                          <strong dir="ltr" className="font-latin text-[#18181B]">
                            {doc.docDate}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    {doc.status === 'RECEIVED' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1.5 rounded-lg">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>وصول شد ({doc.receivedAt})</span>
                      </span>
                    ) : isCentralAdmin ? (
                      <button
                        type="button"
                        onClick={() => handleConfirmCheckReceipt(doc.id)}
                        aria-label={`تایید وصول سند ${doc.description}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>تایید وصول</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] px-3 py-1.5 rounded-lg">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>در انتظار تایید وصول مدیریت</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
