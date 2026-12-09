import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  MessageSquareText,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildInventoryMatrixRows,
  evaluateExpiryStatus,
  formatExpiryDisplay,
  formatNumber,
  formatToman,
  getAllowedSourceWarehouses,
  getAvailableQty,
  getMatrixCellDisplay,
  getTodayIsoDate,
  LOW_STOCK_THRESHOLD,
  type InventoryMatrixRow,
} from '../core/domainLogic';
import type { PluginComponentProps, ProductBatch } from '../core/types';

type OutMode = 'TRANSFER' | 'SALE';

interface OutDraftItem {
  batchId: string;
  quantity: string;
  salePrice: string;
}

export const InventoryOutPlugin: React.FC<PluginComponentProps> = ({
  activeWarehouse,
  currentUser,
  onOpenPrint,
}) => {
  const { state, submitTransfer, submitSale } = useApp();
  const isAdmin = currentUser.role === 'ADMIN';
  const isCentralActive = activeWarehouse.isCentral;

  const [searchQuery, setSearchQuery] = useState('');
  const [notesModalRow, setNotesModalRow] = useState<InventoryMatrixRow | null>(null);

  // Stock-Out modal state
  const [outModalOpen, setOutModalOpen] = useState(false);
  const [outMode, setOutMode] = useState<OutMode>('TRANSFER');
  const effectiveOutMode: OutMode = isCentralActive ? 'TRANSFER' : outMode;

  // Refinement #1: Source Warehouse strictly guarded
  const allowedSourceWarehouses = useMemo(
    () => getAllowedSourceWarehouses(currentUser, state.warehouses),
    [currentUser, state.warehouses],
  );

  const defaultSourceWarehouseId = useMemo(() => {
    if (allowedSourceWarehouses.some((w) => w.id === activeWarehouse.id)) {
      return activeWarehouse.id;
    }
    return allowedSourceWarehouses[0]?.id ?? '';
  }, [allowedSourceWarehouses, activeWarehouse.id]);

  const [sourceWarehouseId, setSourceWarehouseId] = useState<string>(defaultSourceWarehouseId);
  const [destinationWarehouseId, setDestinationWarehouseId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [outDate, setOutDate] = useState(getTodayIsoDate());
  const [outNote, setOutNote] = useState('');
  const [draftItems, setDraftItems] = useState<OutDraftItem[]>([]);
  const [outError, setOutError] = useState<string | null>(null);

  const allMatrixRows = useMemo(
    () => buildInventoryMatrixRows(state, activeWarehouse.id),
    [state, activeWarehouse.id],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allMatrixRows;
    return allMatrixRows.filter(
      (row) =>
        row.productName.toLowerCase().includes(q) || row.expiryDate.includes(q),
    );
  }, [allMatrixRows, searchQuery]);

  // Available batches in the currently selected source warehouse for the Stock-Out form
  const sourceBatches = useMemo(() => {
    return state.batches
      .filter((b) => b.warehouseId === sourceWarehouseId)
      .map((b) => ({
        batch: b,
        available: getAvailableQty(b, state.transferVouchers, state.salesInvoices),
      }))
      .filter((entry) => entry.available > 0)
      .sort((a, b) => a.batch.productName.localeCompare(b.batch.productName, 'en'));
  }, [state.batches, state.transferVouchers, state.salesInvoices, sourceWarehouseId]);

  const destinationOptions = useMemo(
    () => state.warehouses.filter((w) => w.id !== sourceWarehouseId),
    [state.warehouses, sourceWarehouseId],
  );

  const openStockOutModal = (preselectedBatch?: ProductBatch) => {
    setOutError(null);
    const chosenSource =
      preselectedBatch &&
      allowedSourceWarehouses.some((w) => w.id === preselectedBatch.warehouseId)
        ? preselectedBatch.warehouseId
        : defaultSourceWarehouseId;

    setSourceWarehouseId(chosenSource);
    const destCandidates = state.warehouses.filter((w) => w.id !== chosenSource);
    setDestinationWarehouseId(destCandidates[0]?.id ?? '');
    setCustomerName('');
    setOutDate(getTodayIsoDate());
    setOutNote('');
    setOutMode('TRANSFER');

    if (preselectedBatch && preselectedBatch.warehouseId === chosenSource) {
      setDraftItems([
        {
          batchId: preselectedBatch.id,
          quantity: '1',
          salePrice: '',
        },
      ]);
    } else {
      const firstAvail = state.batches.find(
        (b) =>
          b.warehouseId === chosenSource &&
          getAvailableQty(b, state.transferVouchers, state.salesInvoices) > 0,
      );
      setDraftItems(
        firstAvail
          ? [{ batchId: firstAvail.id, quantity: '1', salePrice: '' }]
          : [],
      );
    }
    setOutModalOpen(true);
  };

  const handleSourceWarehouseChange = (nextWhId: string) => {
    setSourceWarehouseId(nextWhId);
    const destCandidates = state.warehouses.filter((w) => w.id !== nextWhId);
    setDestinationWarehouseId(destCandidates[0]?.id ?? '');
    const firstAvail = state.batches.find(
      (b) =>
        b.warehouseId === nextWhId &&
        getAvailableQty(b, state.transferVouchers, state.salesInvoices) > 0,
    );
    setDraftItems(
      firstAvail ? [{ batchId: firstAvail.id, quantity: '1', salePrice: '' }] : [],
    );
    setOutError(null);
  };

  const handleAddDraftRow = () => {
    const usedIds = new Set(draftItems.map((d) => d.batchId));
    const nextCandidate =
      sourceBatches.find((entry) => !usedIds.has(entry.batch.id)) ?? sourceBatches[0];
    if (!nextCandidate) return;
    setDraftItems((prev) => [
      ...prev,
      { batchId: nextCandidate.batch.id, quantity: '1', salePrice: '' },
    ]);
  };

  const handleSubmitOut = (e: React.FormEvent) => {
    e.preventDefault();
    setOutError(null);

    if (!sourceWarehouseId) {
      setOutError('انبار مبدا خروج معتبر نیست.');
      return;
    }
    if (draftItems.length === 0) {
      setOutError('حداقل یک قلم کالا جهت خروج انتخاب کنید.');
      return;
    }

    const seenBatches = new Set<string>();
    for (const row of draftItems) {
      if (seenBatches.has(row.batchId)) {
        setOutError('هر بچ کالا را فقط یک بار در سند انتخاب کرده و تعداد کل آن را وارد کنید.');
        return;
      }
      seenBatches.add(row.batchId);
      const qtyNum = Number(row.quantity);
      if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
        setOutError('تعداد خروج باید عدد صحیح بزرگ‌تر از صفر باشد.');
        return;
      }
    }

    if (effectiveOutMode === 'TRANSFER') {
      if (!destinationWarehouseId) {
        setOutError('انبار مقصد را انتخاب کنید.');
        return;
      }
      const res = submitTransfer({
        sourceWarehouseId,
        destinationWarehouseId,
        date: outDate,
        note: outNote,
        items: draftItems.map((d) => ({
          sourceBatchId: d.batchId,
          quantity: Number(d.quantity),
        })),
      });
      if (!res.ok || !res.voucher) {
        setOutError(res.error ?? 'خطا در ثبت حواله.');
        return;
      }
      setOutModalOpen(false);
      onOpenPrint({ type: 'TRANSFER', voucher: res.voucher });
    } else {
      if (!customerName.trim()) {
        setOutError('نام مشتری را وارد کنید.');
        return;
      }
      const saleItems = draftItems.map((d) => ({
        sourceBatchId: d.batchId,
        quantity: Number(d.quantity),
        // Refinement #2: BRANCH_USER always submits null (not 0)
        salePrice: isAdmin ? Number(d.salePrice) : null,
      }));
      if (isAdmin) {
        for (const si of saleItems) {
          if (si.salePrice === null || !Number.isFinite(si.salePrice) || si.salePrice <= 0) {
            setOutError('برای تمام ردیف‌ها قیمت فروش واحد معتبر (تومان) وارد کنید.');
            return;
          }
        }
      }
      const res = submitSale({
        sourceWarehouseId,
        customerName,
        date: outDate,
        note: outNote,
        items: saleItems,
      });
      if (!res.ok || !res.invoice) {
        setOutError(res.error ?? 'خطا در ثبت فاکتور فروش.');
        return;
      }
      setOutModalOpen(false);
      onOpenPrint({ type: 'SALE', invoice: res.invoice });
    }
  };

  return (
    <div className="space-y-5">
      {/* Ultra-clean Toolbar: Search Input + Stock-Out CTA only */}
      <div className="bg-white border border-[#E6E4DD] rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md min-w-0">
          <Search
            className="w-4 h-4 text-[#64645F] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="جستجوی نام کالا یا تاریخ انقضا"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی نام کالا یا تاریخ انقضا..."
            className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg pr-9 pl-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
          />
        </div>

        <button
          type="button"
          onClick={() => openStockOutModal()}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          <span>ثبت خروج کالا</span>
        </button>
      </div>

      {/* Inventory Matrix Table */}
      <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-[#E6E4DD] bg-[#F8F7F4] text-xs font-semibold text-[#64645F]">
                <th className="py-3 px-4 whitespace-nowrap">نام کالا</th>
                <th className="py-3 px-4 whitespace-nowrap">تاریخ انقضا</th>
                {state.warehouses.map((wh) => {
                  const isCurrent = wh.id === activeWarehouse.id;
                  return (
                    <th
                      key={wh.id}
                      className={`py-3 px-3 text-center whitespace-nowrap ${
                        isCurrent ? 'text-[#1D4ED8] bg-[#1D4ED8]/5' : ''
                      }`}
                    >
                      {wh.name}
                    </th>
                  );
                })}
                <th className="py-3 px-3 text-center whitespace-nowrap">مجموع کل</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">در انتظار وصول</th>
                {isAdmin && (
                  <th className="py-3 px-4 whitespace-nowrap">قیمت خرید واحد</th>
                )}
                <th className="py-3 px-3 text-center whitespace-nowrap">توضیحات</th>
                <th className="py-3 px-4 text-left whitespace-nowrap">اقدام</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E4DD] text-sm">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={state.warehouses.length + (isAdmin ? 7 : 6)}
                    className="py-12 text-center text-sm text-[#64645F]"
                  >
                    هیچ کالایی با عبارت جستجو‌شده یافت نشد.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const expiryEval = evaluateExpiryStatus(row.expiryDate);
                  const activeBatch = row.batchesByWarehouse[activeWarehouse.id];
                  const activeAvailable = activeBatch
                    ? getAvailableQty(activeBatch, state.transferVouchers, state.salesInvoices)
                    : 0;
                  const canExitFromActive =
                    Boolean(activeBatch) &&
                    activeAvailable > 0 &&
                    allowedSourceWarehouses.some((w) => w.id === activeWarehouse.id);

                  return (
                    <tr
                      key={row.key}
                      className="hover:bg-[#F8F7F4]/70 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span
                            dir="ltr"
                            className="font-medium text-[#18181B] text-left inline-block"
                          >
                            {row.productName}
                          </span>
                          <span className="text-xs text-[#64645F]">({row.unit})</span>
                        </div>
                      </td>

                      {/* Expiry Date with crimson near-expiry alert */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {expiryEval.isAlert ? (
                          <div className="inline-flex items-center gap-1.5 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-2 py-0.5 rounded-md text-xs">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span dir="ltr" className="font-latin font-medium">
                              {formatExpiryDisplay(row.expiryDate)}
                            </span>
                            <span>· {expiryEval.label}</span>
                          </div>
                        ) : (
                          <span
                            dir="ltr"
                            className="font-latin text-xs text-[#18181B] inline-block"
                          >
                            {formatExpiryDisplay(row.expiryDate)}
                          </span>
                        )}
                      </td>

                      {/* Per-warehouse columns (Refinement #3 clean highlighting) */}
                      {state.warehouses.map((wh) => {
                        const isCurrent = wh.id === activeWarehouse.id;
                        const batch = row.batchesByWarehouse[wh.id];
                        const cell = getMatrixCellDisplay({
                          batch,
                          isActiveWarehouse: isCurrent,
                          rowTotalStock: row.totalStock,
                        });

                        return (
                          <td
                            key={wh.id}
                            className={`py-3 px-3 text-center tabular-nums whitespace-nowrap ${
                              isCurrent ? 'bg-[#1D4ED8]/[0.03]' : ''
                            }`}
                          >
                            {cell.tone === 'NEVER_HELD' ? (
                              <span
                                className="text-[#64645F]/45 select-none"
                                aria-label="فاقد سابقه در این انبار"
                              >
                                —
                              </span>
                            ) : cell.isRed ? (
                              <span className="inline-flex items-center justify-center gap-1 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-2 py-0.5 rounded-md text-xs font-semibold">
                                <span>{cell.text}</span>
                                <span className="text-[10px] font-normal">
                                  {cell.quantity === 0 ? 'ناموجود' : 'کم'}
                                </span>
                              </span>
                            ) : (
                              <span
                                className={`text-sm ${
                                  cell.tone === 'MUTED_ZERO'
                                    ? 'text-[#64645F]'
                                    : isCurrent
                                      ? 'font-semibold text-[#18181B]'
                                      : 'text-[#18181B]'
                                }`}
                              >
                                {cell.text}
                              </span>
                            )}
                          </td>
                        );
                      })}

                      {/* Total stock */}
                      <td className="py-3 px-3 text-center tabular-nums whitespace-nowrap">
                        {row.totalStock < LOW_STOCK_THRESHOLD ? (
                          <span className="font-semibold text-[#DC2626]">
                            {formatNumber(row.totalStock)}
                          </span>
                        ) : (
                          <span className="font-semibold text-[#18181B]">
                            {formatNumber(row.totalStock)}
                          </span>
                        )}
                      </td>

                      {/* Pending in transit */}
                      <td className="py-3 px-3 text-center tabular-nums whitespace-nowrap">
                        {row.pendingInTransitAll > 0 ? (
                          <span className="inline-flex items-center gap-1 bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] px-2 py-0.5 rounded-md text-xs font-medium">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>{formatNumber(row.pendingInTransitAll)} در انتظار وصول</span>
                          </span>
                        ) : (
                          <span className="text-[#64645F]/50 text-xs">—</span>
                        )}
                      </td>

                      {/* Admin-only purchase price */}
                      {isAdmin && (
                        <td className="py-3 px-4 whitespace-nowrap text-xs text-[#18181B] tabular-nums">
                          {row.purchasePrice > 0 ? formatToman(row.purchasePrice) : '—'}
                        </td>
                      )}

                      {/* Batch Return Notes (توضیحات) */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {row.returnNotes.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setNotesModalRow(row)}
                            aria-label={`مشاهده توضیحات عودت برای ${row.productName}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] bg-[#EFF6FF] border border-[#BFDBFE] px-2 py-0.5 rounded-md transition-colors"
                          >
                            <MessageSquareText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>یادداشت ({formatNumber(row.returnNotes.length)})</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#64645F]/45 select-none">—</span>
                        )}
                      </td>

                      {/* Action button */}
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        {canExitFromActive ? (
                          <button
                            type="button"
                            onClick={() => openStockOutModal(activeBatch)}
                            aria-label={`ثبت خروج برای ${row.productName}`}
                            className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4"
                          >
                            خروج کالا
                          </button>
                        ) : (
                          <span className="text-xs text-[#64645F]/50">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock-Out Modal (Inter-Warehouse Transfer or Customer Sale) */}
      {outModalOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stock-out-modal-title"
        >
          <div className="w-full max-w-2xl bg-white border border-[#E6E4DD] rounded-xl max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#E6E4DD] flex items-center justify-between">
              <h2 id="stock-out-modal-title" className="text-base font-bold text-[#18181B]">
                {isCentralActive
                  ? 'ثبت خروج کالا — حواله بین‌انباری (انبار مرکزی)'
                  : 'ثبت خروج کالا (حواله بین‌انباری / فاکتور فروش)'}
              </h2>
              <button
                type="button"
                aria-label="بستن فرم خروج کالا"
                onClick={() => setOutModalOpen(false)}
                className="text-[#64645F] hover:text-[#18181B] p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitOut}
              className="p-6 overflow-y-auto space-y-5 flex-1"
            >
              {/* Mode selector: completely removed in Central Warehouse (transfers only) */}
              {!isCentralActive && (
                <div>
                  <span className="block text-xs font-medium text-[#64645F] mb-2">
                    نوع عملیات خروج
                  </span>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setOutMode('TRANSFER');
                        setOutError(null);
                      }}
                      className={`py-2 px-3 text-xs font-medium rounded-md transition-colors ${
                        effectiveOutMode === 'TRANSFER'
                          ? 'bg-[#1D4ED8] text-white'
                          : 'text-[#64645F] hover:text-[#18181B]'
                      }`}
                    >
                      ارسال به سایر انبارها (حواله)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOutMode('SALE');
                        setOutError(null);
                      }}
                      className={`py-2 px-3 text-xs font-medium rounded-md transition-colors ${
                        effectiveOutMode === 'SALE'
                          ? 'bg-[#1D4ED8] text-white'
                          : 'text-[#64645F] hover:text-[#18181B]'
                      }`}
                    >
                      فروش به مشتری (فاکتور فروش)
                    </button>
                  </div>
                </div>
              )}

              {/* Source Warehouse (Refinement #1: strictly restricted to assigned warehouses for BRANCH_USER) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="out-source-wh"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    انبار مبدا خروج
                  </label>
                  <select
                    id="out-source-wh"
                    value={sourceWarehouseId}
                    onChange={(e) => handleSourceWarehouseChange(e.target.value)}
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  >
                    {allowedSourceWarehouses.map((wh) => (
                      <option key={wh.id} value={wh.id}>
                        {wh.name}
                      </option>
                    ))}
                  </select>
                </div>

                {effectiveOutMode === 'TRANSFER' ? (
                  <div>
                    <label
                      htmlFor="out-dest-wh"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      انبار مقصد
                    </label>
                    <select
                      id="out-dest-wh"
                      value={destinationWarehouseId}
                      onChange={(e) => setDestinationWarehouseId(e.target.value)}
                      className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                    >
                      {destinationOptions.map((wh) => (
                        <option key={wh.id} value={wh.id}>
                          {wh.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="out-customer-name"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      نام مشتری / کلینیک
                    </label>
                    <input
                      id="out-customer-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="نام پزشک یا کلینیک خریدار"
                      className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="out-date"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    تاریخ سند
                  </label>
                  <input
                    id="out-date"
                    type="date"
                    dir="ltr"
                    value={outDate}
                    onChange={(e) => setOutDate(e.target.value)}
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm font-latin text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="out-note"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    توضیحات (اختیاری)
                  </label>
                  <input
                    id="out-note"
                    type="text"
                    value={outNote}
                    onChange={(e) => setOutNote(e.target.value)}
                    placeholder="شماره پیک یا توضیح ارسال"
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
              </div>

              {/* Line items */}
              <div className="pt-2 border-t border-[#E6E4DD]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-[#18181B]">اقلام سند</span>
                  <button
                    type="button"
                    onClick={handleAddDraftRow}
                    disabled={sourceBatches.length === 0}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>افزودن ردیف کالا</span>
                  </button>
                </div>

                {sourceBatches.length === 0 ? (
                  <div className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3">
                    در انبار مبدا انتخاب‌شده هیچ موجودی قابل خروجی وجود ندارد.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {draftItems.map((row, idx) => {
                      const batchMeta = sourceBatches.find(
                        (s) => s.batch.id === row.batchId,
                      );
                      return (
                        <div
                          key={`${row.batchId}-${idx}`}
                          className="grid grid-cols-12 gap-2.5 items-end bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-3"
                        >
                          <div
                            className={
                              effectiveOutMode === 'SALE' && isAdmin
                                ? 'col-span-12 sm:col-span-5'
                                : 'col-span-12 sm:col-span-8'
                            }
                          >
                            <label
                              htmlFor={`out-batch-${idx}`}
                              className="block text-[11px] font-medium text-[#64645F] mb-1"
                            >
                              کالا و تاریخ انقضا
                            </label>
                            <select
                              id={`out-batch-${idx}`}
                              value={row.batchId}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftItems((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, batchId: val } : it,
                                  ),
                                );
                              }}
                              className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-2 text-xs focus:outline-none focus:border-[#1D4ED8]"
                            >
                              {sourceBatches.map(({ batch, available }) => (
                                <option key={batch.id} value={batch.id}>
                                  {batch.productName} | انقضا: {formatExpiryDisplay(batch.expiryDate)} | قابل خروج:{' '}
                                  {available} {batch.unit}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div
                            className={
                              effectiveOutMode === 'SALE' && isAdmin
                                ? 'col-span-5 sm:col-span-2'
                                : 'col-span-10 sm:col-span-3'
                            }
                          >
                            <label
                              htmlFor={`out-qty-${idx}`}
                              className="block text-[11px] font-medium text-[#64645F] mb-1"
                            >
                              تعداد (سقف {batchMeta?.available ?? 0})
                            </label>
                            <input
                              id={`out-qty-${idx}`}
                              type="number"
                              min={1}
                              max={batchMeta?.available ?? 1}
                              value={row.quantity}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftItems((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, quantity: val } : it,
                                  ),
                                );
                              }}
                              className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-2 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                            />
                          </div>

                          {/* Sale Price input: STRICTLY ADMIN ONLY, omitted from DOM for BRANCH_USER */}
                          {effectiveOutMode === 'SALE' && isAdmin && (
                            <div className="col-span-5 sm:col-span-4">
                              <label
                                htmlFor={`out-price-${idx}`}
                                className="block text-[11px] font-medium text-[#64645F] mb-1"
                              >
                                قیمت فروش واحد (تومان)
                              </label>
                              <input
                                id={`out-price-${idx}`}
                                type="number"
                                min={1}
                                value={row.salePrice}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDraftItems((prev) =>
                                    prev.map((it, i) =>
                                      i === idx ? { ...it, salePrice: val } : it,
                                    ),
                                  );
                                }}
                                placeholder="مثلاً 12000000"
                                className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-2 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                              />
                            </div>
                          )}

                          <div className="col-span-2 sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              aria-label={`حذف ردیف ${idx + 1}`}
                              disabled={draftItems.length <= 1}
                              onClick={() =>
                                setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-2 text-[#64645F] hover:text-[#DC2626] disabled:opacity-30"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {outError && (
                <div
                  role="alert"
                  className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs rounded-lg px-3.5 py-2.5"
                >
                  {outError}
                </div>
              )}

              <div className="pt-4 border-t border-[#E6E4DD] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setOutModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#64645F] border border-[#E6E4DD] rounded-lg hover:text-[#18181B]"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={sourceBatches.length === 0}
                  className="px-5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg disabled:opacity-40"
                >
                  {effectiveOutMode === 'TRANSFER'
                    ? 'ثبت حواله و چاپ A4'
                    : 'ثبت فاکتور فروش و چاپ A4'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch Return History Notes Modal */}
      {notesModalRow && (
        <div
          className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-notes-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-[#E6E4DD] rounded-xl max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#E6E4DD] flex items-center justify-between">
              <div>
                <h2
                  id="batch-notes-modal-title"
                  className="text-sm font-bold text-[#18181B]"
                >
                  توضیحات و سوابق عودت بچ کالا
                </h2>
                <p className="text-xs text-[#64645F] mt-0.5">
                  <span dir="ltr" className="font-semibold text-[#18181B] inline-block">
                    {notesModalRow.productName}
                  </span>{' '}
                  · انقضا:{' '}
                  <span dir="ltr" className="font-latin text-[#18181B]">
                    {formatExpiryDisplay(notesModalRow.expiryDate)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                aria-label="بستن پنجره توضیحات"
                onClick={() => setNotesModalRow(null)}
                className="text-[#64645F] hover:text-[#18181B] p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {notesModalRow.returnNotes.map((note) => (
                <div
                  key={note.id}
                  className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#18181B]">
                      دلیل عودت: <span className="text-[#B45309]">{note.reason}</span>
                    </span>
                    <span dir="ltr" className="font-latin text-[#64645F]">
                      {note.date}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#64645F]">
                    <span>
                      سند عودت:{' '}
                      <strong dir="ltr" className="font-latin text-[#18181B]">
                        {note.returnDocumentNumber}
                      </strong>
                    </span>
                    <span>
                      فاکتور مرجع:{' '}
                      <strong dir="ltr" className="font-latin text-[#18181B]">
                        {note.invoiceNumber}
                      </strong>
                    </span>
                    <span>
                      تعداد:{' '}
                      <strong className="text-[#18181B] tabular-nums">
                        {formatNumber(note.quantity)} {note.unit}
                      </strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#64645F]">
                    <span>
                      خریدار: <strong className="text-[#18181B]">{note.customerName}</strong>
                    </span>
                    <span>
                      انبار: <strong className="text-[#18181B]">{note.warehouseName}</strong>
                    </span>
                    <span>
                      تاییدکننده: <strong className="text-[#18181B]">{note.confirmedByName}</strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-6 py-3.5 border-t border-[#E6E4DD] flex justify-end">
              <button
                type="button"
                onClick={() => setNotesModalRow(null)}
                className="px-4 py-1.5 text-xs font-medium text-[#18181B] border border-[#E6E4DD] hover:border-[#1D4ED8] rounded-lg"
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
