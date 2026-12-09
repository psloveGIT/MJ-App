import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Printer,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  formatNumber,
  formatToman,
  getAvailableQty,
  type OrderItemReviewDecision,
} from '../core/domainLogic';
import type {
  AppState,
  CustomerOrder,
  PluginComponentProps,
  PrintDocument,
  SalesInvoice,
} from '../core/types';

type CartableTab = 'PENDING' | 'COMPLETED';

interface ItemDraftDecision {
  decision: 'APPROVE' | 'REJECT';
  warehouseId: string;
  batchId: string;
  approvedQty: string;
  unitSalePrice: string;
}

interface PendingOrderReviewCardProps {
  order: CustomerOrder;
  state: AppState;
  whNameMap: Map<string, string>;
  onReviewed: (
    orderId: string,
    decisions: OrderItemReviewDecision[],
  ) => { ok: boolean; error?: string; generatedInvoices?: SalesInvoice[] };
  onInvoicesIssued: (orderNumber: string, invoices: SalesInvoice[]) => void;
}

const PendingOrderReviewCard: React.FC<PendingOrderReviewCardProps> = ({
  order,
  state,
  whNameMap,
  onReviewed,
  onInvoicesIssued,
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

  const selectApprove = (itemId: string, productName: string, requestedQty: number) => {
    setCardError(null);
    // Pick the first warehouse with available stock (or first warehouse if none)
    const bestWh =
      state.warehouses.find(
        (wh) => getWarehouseTotalAvailableForProduct(productName, wh.id) > 0,
      ) ?? state.warehouses[0];
    const whId = bestWh?.id ?? '';
    const batches = whId ? getProductBatchesInWarehouse(productName, whId) : [];
    const firstBatch = batches[0];
    const defaultQty = firstBatch
      ? String(Math.min(requestedQty, firstBatch.available))
      : String(requestedQty);

    setDrafts((prev) => ({
      ...prev,
      [itemId]: {
        decision: 'APPROVE',
        warehouseId: whId,
        batchId: firstBatch?.batch.id ?? '',
        approvedQty: defaultQty,
        unitSalePrice: prev[itemId]?.unitSalePrice ?? '',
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
        unitSalePrice: '',
      },
    }));
  };

  const handleWarehouseChange = (
    itemId: string,
    productName: string,
    requestedQty: number,
    nextWhId: string,
  ) => {
    setCardError(null);
    const batches = getProductBatchesInWarehouse(productName, nextWhId);
    const firstBatch = batches[0];
    setDrafts((prev) => ({
      ...prev,
      [itemId]: {
        ...(prev[itemId] ?? {
          decision: 'APPROVE',
          warehouseId: nextWhId,
          batchId: '',
          approvedQty: String(requestedQty),
          unitSalePrice: '',
        }),
        decision: 'APPROVE',
        warehouseId: nextWhId,
        batchId: firstBatch?.batch.id ?? '',
        approvedQty: firstBatch
          ? String(Math.min(requestedQty, firstBatch.available))
          : String(requestedQty),
      },
    }));
  };

  const handleBatchChange = (
    itemId: string,
    productName: string,
    requestedQty: number,
    nextBatchId: string,
  ) => {
    setCardError(null);
    const current = drafts[itemId];
    if (!current) return;
    const batches = getProductBatchesInWarehouse(productName, current.warehouseId);
    const matched = batches.find((b) => b.batch.id === nextBatchId);
    setDrafts((prev) => ({
      ...prev,
      [itemId]: {
        ...current,
        batchId: nextBatchId,
        approvedQty: matched
          ? String(Math.min(requestedQty, matched.available))
          : current.approvedQty,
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
    for (const item of order.items) {
      const draft = drafts[item.id];
      if (!draft || draft.decision === 'REJECT') {
        decisions.push({ orderItemId: item.id, decision: 'REJECT' });
        continue;
      }
      if (!draft.warehouseId || !draft.batchId) {
        setCardError(
          `برای قلم تاییدشده «${item.productName}» انبار و بچ معتبر با موجودی قابل ارسال انتخاب کنید.`,
        );
        return;
      }
      const qtyNum = Number(draft.approvedQty);
      if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
        setCardError(`تعداد تاییدشده برای «${item.productName}» باید عدد صحیح مثبت باشد.`);
        return;
      }
      const priceNum = Number(draft.unitSalePrice);
      if (!Number.isFinite(priceNum) || priceNum <= 0) {
        setCardError(
          `لطفاً قیمت فروش واحد (تومان) را برای «${item.productName}» وارد کنید.`,
        );
        return;
      }
      decisions.push({
        orderItemId: item.id,
        decision: 'APPROVE',
        warehouseId: draft.warehouseId,
        batchId: draft.batchId,
        approvedQty: qtyNum,
        unitSalePrice: priceNum,
      });
    }

    const res = onReviewed(order.id, decisions);
    if (!res.ok) {
      setCardError(res.error ?? 'خطا در نهایی‌سازی سفارش.');
      return;
    }
    onInvoicesIssued(order.orderNumber, res.generatedInvoices ?? []);
  };

  return (
    <div className="bg-white border-2 border-[#1D4ED8]/25 rounded-xl overflow-hidden shadow-xs">
      {/* Order Card Header */}
      <div className="px-5 py-4 bg-[#EFF6FF]/60 border-b border-[#E6E4DD] flex flex-wrap items-center justify-between gap-3">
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
            ثبت‌کننده: <strong className="text-[#18181B]">{order.createdByName}</strong>
          </span>
          <span aria-hidden="true" className="text-[#64645F]">·</span>
          <span className="font-latin text-[#64645F]" dir="ltr">
            {order.date}
          </span>
          <span aria-hidden="true" className="text-[#64645F]">·</span>
          <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>در انتظار تایید مدیریت</span>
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

          return (
            <div key={item.id} className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span dir="ltr" className="font-bold text-[#18181B]">
                    {item.productName}
                  </span>
                  <span className="text-xs text-[#64645F] tabular-nums">
                    تعداد درخواستی:{' '}
                    <strong className="text-[#18181B]">
                      {formatNumber(item.requestedQty)}
                    </strong>{' '}
                    عدد
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      selectApprove(item.id, item.productName, item.requestedQty)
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

              {isRejected && (
                <div className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2">
                  این قلم رد شد و در فاکتور فروش لحاظ نخواهد شد.
                </div>
              )}

              {/* Inline Fulfillment Controls when Approved */}
              {isApproved && draft && (
                <div className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-4 grid grid-cols-1 md:grid-cols-12 gap-3.5">
                  {/* 1. Warehouse Selector showing available stock per warehouse */}
                  <div className="md:col-span-4">
                    <label
                      htmlFor={`ord-wh-${item.id}`}
                      className="block text-[11px] font-medium text-[#18181B] mb-1"
                    >
                      انتخاب انبار
                    </label>
                    <select
                      id={`ord-wh-${item.id}`}
                      value={draft.warehouseId}
                      onChange={(e) =>
                        handleWarehouseChange(
                          item.id,
                          item.productName,
                          item.requestedQty,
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

                  {/* 2. Batch & Expiry Selector with Admin purchase price reference */}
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
                      onChange={(e) =>
                        handleBatchChange(
                          item.id,
                          item.productName,
                          item.requestedQty,
                          e.target.value,
                        )
                      }
                      className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] disabled:bg-[#F3F4F6] disabled:text-[#9CA3AF]"
                    >
                      {availableBatches.length === 0 ? (
                        <option value="">
                          موجودی قابل ارسالی در {whNameMap.get(draft.warehouseId)} یافت نشد
                        </option>
                      ) : (
                        availableBatches.map(({ batch, available }) => (
                          <option key={batch.id} value={batch.id}>
                            انقضا: {batch.expiryDate} | قابل ارسال:{' '}
                            {formatNumber(available)} {batch.unit} | خرید:{' '}
                            {formatToman(batch.purchasePrice)}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {/* 3. Approved Qty */}
                  <div className="md:col-span-2">
                    <label
                      htmlFor={`ord-qty-${item.id}`}
                      className="block text-[11px] font-medium text-[#18181B] mb-1"
                    >
                      تعداد تاییدشده{' '}
                      {selectedBatchEntry
                        ? `(سقف ${formatNumber(selectedBatchEntry.available)})`
                        : ''}
                    </label>
                    <input
                      id={`ord-qty-${item.id}`}
                      type="number"
                      min={1}
                      max={selectedBatchEntry?.available ?? 1}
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

                  {/* 4. Unit Sale Price (Toman) */}
                  <div className="md:col-span-2">
                    <label
                      htmlFor={`ord-price-${item.id}`}
                      className="block text-[11px] font-medium text-[#18181B] mb-1"
                    >
                      قیمت فروش واحد (تومان)
                    </label>
                    <input
                      id={`ord-price-${item.id}`}
                      type="number"
                      min={1}
                      disabled={!selectedBatchEntry}
                      value={draft.unitSalePrice}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [item.id]: { ...draft, unitSalePrice: e.target.value },
                        }))
                      }
                      placeholder="مثلاً 12500000"
                      className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-2 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8] disabled:bg-[#F3F4F6]"
                    />
                  </div>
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
            <span>همه اقلام بررسی شده‌اند. آماده ثبت نهایی و صدور فاکتور فروش است.</span>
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
          ثبت و صدور فاکتور فروش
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
    confirmReturnItemAction,
    reviewCustomerOrderAction,
  } = useApp();
  const isAdmin = currentUser.role === 'ADMIN';
  const showMarketerOrdersSection = activeWarehouse.isCentral && isAdmin;

  const [tab, setTab] = useState<CartableTab>('PENDING');
  const [actionError, setActionError] = useState<string | null>(null);
  const [issuedBanner, setIssuedBanner] = useState<{
    orderNumber: string;
    invoices: SalesInvoice[];
  } | null>(null);

  const whNameMap = useMemo(
    () => new Map(state.warehouses.map((w) => [w.id, w.name])),
    [state.warehouses],
  );

  const invoiceById = useMemo(
    () => new Map(state.salesInvoices.map((inv) => [inv.id, inv])),
    [state.salesInvoices],
  );

  const marketerOrders = useMemo(() => {
    if (!showMarketerOrdersSection) return [];
    return state.customerOrders.filter((ord) =>
      tab === 'PENDING'
        ? ord.status === 'PENDING_REVIEW'
        : ord.status !== 'PENDING_REVIEW',
    );
  }, [state.customerOrders, showMarketerOrdersSection, tab]);

  const incomingTransfers = useMemo(() => {
    return state.transferVouchers.filter(
      (v) =>
        v.destinationWarehouseId === activeWarehouse.id &&
        (tab === 'PENDING' ? v.status === 'PENDING' : v.status === 'COMPLETED'),
    );
  }, [state.transferVouchers, activeWarehouse.id, tab]);

  const outgoingSales = useMemo(() => {
    return state.salesInvoices.filter(
      (inv) =>
        inv.sourceWarehouseId === activeWarehouse.id &&
        (tab === 'PENDING'
          ? inv.status === 'PENDING_DELIVERY'
          : inv.status === 'COMPLETED'),
    );
  }, [state.salesInvoices, activeWarehouse.id, tab]);

  const incomingReturns = useMemo(() => {
    return state.customerReturns.filter(
      (ret) =>
        ret.receivingWarehouseId === activeWarehouse.id &&
        (tab === 'PENDING' ? ret.status === 'PENDING' : ret.status === 'COMPLETED'),
    );
  }, [state.customerReturns, activeWarehouse.id, tab]);

  const outgoingPendingTransfers = useMemo(() => {
    return state.transferVouchers.filter(
      (v) => v.sourceWarehouseId === activeWarehouse.id && v.status === 'PENDING',
    );
  }, [state.transferVouchers, activeWarehouse.id]);

  const handleConfirmTransferItem = (voucherId: string, itemId: string) => {
    setActionError(null);
    const res = confirmTransferItemAction(voucherId, itemId);
    if (!res.ok) {
      setActionError(res.error ?? 'خطا در تایید وصول کالا.');
    }
  };

  const handleConfirmSaleItem = (invoiceId: string, itemId: string) => {
    setActionError(null);
    const res = confirmSaleDeliveryAction(invoiceId, itemId);
    if (!res.ok) {
      setActionError(res.error ?? 'خطا در تایید تحویل به مشتری.');
    }
  };

  const handleConfirmReturnItem = (returnDocId: string, itemId: string) => {
    setActionError(null);
    const res = confirmReturnItemAction(returnDocId, itemId);
    if (!res.ok) {
      setActionError(res.error ?? 'خطا در تایید وصول عودتی.');
    }
  };

  const handleOpenInvoicePrint = (doc: PrintDocument) => {
    onOpenPrint(doc);
  };

  return (
    <div className="space-y-6">
      {/* Segmented filter header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-[#E6E4DD] rounded-xl p-4">
        <div>
          <h2 className="text-base font-bold text-[#18181B]">
            کارتابل عملیات {activeWarehouse.name}
          </h2>
          <p className="text-xs text-[#64645F] mt-0.5">
            {showMarketerOrdersSection
              ? 'بررسی سفارش‌های بازاریاب‌ها، تایید وصول حواله‌های وارده، تایید تحویل فاکتورهای فروش و تایید وصول اقلام عودتی'
              : 'تایید وصول حواله‌های وارده، تایید تحویل فاکتورهای فروش به مشتری و تایید وصول اقلام عودتی به صورت ردیف به ردیف'}
          </p>
        </div>

        <div
          role="group"
          aria-label="فیلتر وضعیت کارتابل"
          className="flex items-center gap-1 p-1 bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg"
        >
          <button
            type="button"
            onClick={() => setTab('PENDING')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'PENDING'
                ? 'bg-[#0F3D3E] text-white'
                : 'text-[#64645F] hover:text-[#18181B]'
            }`}
          >
            در انتظار اقدام
          </button>
          <button
            type="button"
            onClick={() => setTab('COMPLETED')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'COMPLETED'
                ? 'bg-[#0F3D3E] text-white'
                : 'text-[#64645F] hover:text-[#18181B]'
            }`}
          >
            تکمیل شده
          </button>
        </div>
      </div>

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
              {issuedBanner.invoices.length > 0 ? (
                <>
                  سفارش <strong dir="ltr" className="font-latin">{issuedBanner.orderNumber}</strong> تایید و{' '}
                  <strong>{formatNumber(issuedBanner.invoices.length)} فاکتور فروش</strong> صادر و به کارتابل انبار(های) انتخاب‌شده ارسال شد.
                </>
              ) : (
                <>
                  سفارش <strong dir="ltr" className="font-latin">{issuedBanner.orderNumber}</strong> با وضعیت «رد شده» ثبت و بسته شد.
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

      {/* TOP SECTION (Central Warehouse + Admin ONLY): Marketer Orders */}
      {showMarketerOrdersSection && (
        <section className="space-y-4">
          <h3 className="text-sm font-bold text-[#1D4ED8]">
            {tab === 'PENDING'
              ? `سفارش‌های ثبت‌شده توسط بازاریاب‌ها (در انتظار تایید مدیریت) (${formatNumber(marketerOrders.length)})`
              : `سفارش‌های بررسی‌شده بازاریاب‌ها (${formatNumber(marketerOrders.length)})`}
          </h3>

          {marketerOrders.length === 0 ? (
            <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-center text-xs text-[#64645F]">
              {tab === 'PENDING'
                ? 'سفارش جدیدی از سوی بازاریاب‌ها در انتظار تایید مدیریت نیست.'
                : 'هنوز سفارش بررسی‌شده‌ای ثبت نشده است.'}
            </div>
          ) : tab === 'PENDING' ? (
            marketerOrders.map((order) => (
              <PendingOrderReviewCard
                key={order.id}
                order={order}
                state={state}
                whNameMap={whNameMap}
                onReviewed={(orderId, decisions) =>
                  reviewCustomerOrderAction({ orderId, decisions })
                }
                onInvoicesIssued={(orderNumber, invoices) =>
                  setIssuedBanner({ orderNumber, invoices })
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
                            درخواستی: {formatNumber(item.requestedQty)}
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
                                  {item.fulfilledExpiryDate}
                                </span>
                              </span>
                              <span className="text-[#64645F] tabular-nums">
                                تاییدشده:{' '}
                                <strong className="text-[#18181B]">
                                  {formatNumber(item.approvedQty ?? 0)} عدد
                                </strong>
                              </span>
                              {item.unitSalePrice !== undefined && (
                                <span className="text-[#64645F] tabular-nums">
                                  قیمت فروش:{' '}
                                  <strong className="text-[#18181B]">
                                    {formatToman(item.unitSalePrice)}
                                  </strong>
                                </span>
                              )}
                            </>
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

      {/* Section 1: Incoming Transfer Vouchers */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-[#18181B]">
          ۱. حواله‌های بین‌انباری وارده ({formatNumber(incomingTransfers.length)})
        </h3>

        {incomingTransfers.length === 0 ? (
          <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-center text-xs text-[#64645F]">
            {tab === 'PENDING'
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F3D3E] border border-[#E6E4DD] hover:border-[#0F3D3E] rounded-lg transition-colors whitespace-nowrap"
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
                        انقضا: <span dir="ltr" className="font-latin text-[#18181B]">{item.expiryDate}</span>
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
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F3D3E] hover:bg-[#0A2B2C] rounded-lg transition-colors"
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

      {/* Section 2: Sales Invoices Ready for Delivery */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-[#18181B]">
          ۲. فاکتورهای فروش آماده تحویل ({formatNumber(outgoingSales.length)})
        </h3>

        {outgoingSales.length === 0 ? (
          <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-center text-xs text-[#64645F]">
            {tab === 'PENDING'
              ? 'فاکتور فروشی در انتظار تحویل به مشتری در این انبار وجود ندارد.'
              : 'هنوز فاکتور فروش تحویل‌شده‌ای ثبت نشده است.'}
          </div>
        ) : (
          outgoingSales.map((invoice) => (
            <div
              key={invoice.id}
              className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[#E6E4DD] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-bold text-sm text-[#18181B] font-latin" dir="ltr">
                    {invoice.documentNumber}
                  </span>
                  <span aria-hidden="true" className="text-[#E6E4DD]">|</span>
                  <span className="text-[#64645F]">
                    مشتری: <strong className="text-[#18181B]">{invoice.customerName}</strong>
                  </span>
                  <span aria-hidden="true" className="text-[#64645F]">·</span>
                  <span className="font-latin text-[#64645F]" dir="ltr">
                    {invoice.date}
                  </span>
                  {invoice.note && (
                    <>
                      <span aria-hidden="true" className="text-[#64645F]">·</span>
                      <span className="text-[#64645F]">{invoice.note}</span>
                    </>
                  )}
                  <span aria-hidden="true" className="text-[#64645F]">·</span>
                  {invoice.status === 'PENDING_DELIVERY' ? (
                    <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>در انتظار تحویل به مشتری</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>تحویل شده</span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onOpenPrint({ type: 'SALE', invoice })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F3D3E] border border-[#E6E4DD] hover:border-[#0F3D3E] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>چاپ فاکتور A4</span>
                </button>
              </div>

              <div className="divide-y divide-[#E6E4DD]">
                {invoice.items.map((item) => (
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
                        انقضا: <span dir="ltr" className="font-latin text-[#18181B]">{item.expiryDate}</span>
                      </span>
                      {/* Sale price strictly ADMIN ONLY */}
                      {isAdmin && (
                        <span className="text-xs text-[#64645F] tabular-nums">
                          قیمت فروش واحد:{' '}
                          <strong className="text-[#18181B]">
                            {item.salePrice !== null
                              ? formatToman(item.salePrice)
                              : 'در انتظار ثبت قیمت فروش'}
                          </strong>
                        </span>
                      )}
                    </div>

                    <div>
                      {item.delivered ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1.5 rounded-lg">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تحویل شد ({item.deliveredAt})</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConfirmSaleItem(invoice.id, item.id)}
                          aria-label={`تایید تحویل به مشتری ${item.productName}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F3D3E] hover:bg-[#0A2B2C] rounded-lg transition-colors"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تایید تحویل به مشتری</span>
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

      {/* Section 3: Customer Returns Pending Confirmation */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-[#18181B]">
          ۳. اقلام عودتی از خریدار{' '}
          {tab === 'PENDING' ? '(در انتظار تایید وصول)' : '(وصول‌شده)'} (
          {formatNumber(incomingReturns.length)})
        </h3>

        {incomingReturns.length === 0 ? (
          <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-center text-xs text-[#64645F]">
            {tab === 'PENDING'
              ? 'سند عودتی از خریدار در انتظار تایید وصول برای این انبار وجود ندارد.'
              : 'هنوز سند عودتی تکمیل‌شده‌ای برای این انبار ثبت نشده است.'}
          </div>
        ) : (
          incomingReturns.map((ret) => (
            <div
              key={ret.id}
              className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[#E6E4DD] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span
                    className="inline-flex items-center gap-1.5 font-bold text-sm text-[#18181B] font-latin"
                    dir="ltr"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                    <span>{ret.documentNumber}</span>
                  </span>
                  <span aria-hidden="true" className="text-[#E6E4DD]">|</span>
                  <span className="text-[#64645F]">
                    مرجع فاکتور:{' '}
                    <strong dir="ltr" className="font-latin text-[#18181B]">
                      {ret.originalInvoiceNumber}
                    </strong>
                  </span>
                  <span aria-hidden="true" className="text-[#64645F]">·</span>
                  <span className="text-[#64645F]">
                    خریدار: <strong className="text-[#18181B]">{ret.customerName}</strong>
                  </span>
                  <span aria-hidden="true" className="text-[#64645F]">·</span>
                  <span className="text-[#64645F]">
                    دلیل عودت: <strong className="text-[#B45309]">{ret.reason}</strong>
                  </span>
                  <span aria-hidden="true" className="text-[#64645F]">·</span>
                  <span className="font-latin text-[#64645F]" dir="ltr">
                    {ret.date}
                  </span>
                  <span aria-hidden="true" className="text-[#64645F]">·</span>
                  {ret.status === 'PENDING' ? (
                    <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>در انتظار تایید وصول</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>وصول کامل عودتی</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="divide-y divide-[#E6E4DD]">
                {ret.items.map((item) => (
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
                        انقضا:{' '}
                        <span dir="ltr" className="font-latin text-[#18181B]">
                          {item.expiryDate}
                        </span>
                      </span>
                    </div>

                    <div>
                      {item.confirmed ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1.5 rounded-lg">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>وصول عودتی شد ({item.confirmedAt})</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConfirmReturnItem(ret.id, item.id)}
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
          ))
        )}
      </section>

      {/* Section 4: Outgoing Pending Transfers (Read-Only Visibility for Source Warehouse) */}
      {tab === 'PENDING' && outgoingPendingTransfers.length > 0 && (
        <section className="space-y-3 pt-2">
          <h3 className="text-sm font-semibold text-[#64645F]">
            حواله‌های ارسالی از این انبار (در انتظار تایید مقصد)
          </h3>
          {outgoingPendingTransfers.map((voucher) => (
            <div
              key={voucher.id}
              className="bg-white border border-[#E6E4DD] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold text-[#18181B] font-latin" dir="ltr">
                  {voucher.documentNumber}
                </span>
                <span className="text-[#64645F]">
                  مقصد: <strong className="text-[#18181B]">{whNameMap.get(voucher.destinationWarehouseId)}</strong>
                </span>
                <span className="text-[#64645F]">·</span>
                <span className="text-[#B45309]">
                  {voucher.items.filter((i) => !i.confirmed).length} قلم در انتظار وصول در مقصد
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenPrint({ type: 'TRANSFER', voucher })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F3D3E] border border-[#E6E4DD] hover:border-[#0F3D3E] rounded-lg"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>چاپ حواله A4</span>
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
