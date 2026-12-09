import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  History,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CustomerManageableSelect } from '../components/ManageableSelect';
import { ShamsiDatePicker } from '../components/ShamsiDatePicker';
import { useApp } from '../context/AppContext';
import {
  buildInventoryMatrixRows,
  evaluateExpiryStatus,
  formatExpiryDisplay,
  formatNumber,
  formatToman,
  formatWarehouseColumnHeader,
  getAllowedSourceWarehouses,
  getAvailableQty,
  getMatrixCellDisplay,
  getTodayShamsiDate,
  LOW_STOCK_THRESHOLD,
  type InventoryMatrixRow,
} from '../core/domainLogic';
import type { BatchHistoryEntry, PluginComponentProps, ProductBatch } from '../core/types';
import { formatShamsiDisplay } from '../utils/jalali';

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
  const {
    state,
    submitTransfer,
    submitSale,
    addCustomer,
    updateCustomer,
    deleteCustomer,
  } = useApp();
  const isAdmin = currentUser.role === 'ADMIN';
  const isCentralActive = activeWarehouse.isCentral;

  const [searchQuery, setSearchQuery] = useState('');

  // Product History Modal state
  const [historyModalRow, setHistoryModalRow] = useState<InventoryMatrixRow | null>(null);
  const [historyWarehouseFilter, setHistoryWarehouseFilter] = useState<string>(
    activeWarehouse.id,
  );

  // Stock-Out modal state
  const [outModalOpen, setOutModalOpen] = useState(false);
  const [outMode, setOutMode] = useState<OutMode>('TRANSFER');
  const effectiveOutMode: OutMode = isCentralActive ? 'TRANSFER' : outMode;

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
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [outDate, setOutDate] = useState(getTodayShamsiDate());
  const [outNote, setOutNote] = useState('');
  const [draftItems, setDraftItems] = useState<OutDraftItem[]>([]);
  const [outError, setOutError] = useState<string | null>(null);

  // Strict Warehouse Column Isolation:
  // Central Warehouse (Admin) sees ALL warehouses; ANY Branch view shows ONLY THAT branch's 3 columns.
  const visibleWarehouses = useMemo(
    () => (isCentralActive ? state.warehouses : [activeWarehouse]),
    [isCentralActive, state.warehouses, activeWarehouse],
  );

  const allMatrixRows = useMemo(
    () => buildInventoryMatrixRows(state, activeWarehouse.id),
    [state, activeWarehouse.id],
  );

  const scopedRows = useMemo(() => {
    if (isCentralActive) return allMatrixRows;
    return allMatrixRows.filter((row) => Boolean(row.batchesByWarehouse[activeWarehouse.id]));
  }, [allMatrixRows, isCentralActive, activeWarehouse.id]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scopedRows;
    return scopedRows.filter(
      (row) =>
        row.productName.toLowerCase().includes(q) || row.expiryDate.includes(q),
    );
  }, [scopedRows, searchQuery]);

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

  const openHistoryModal = (row: InventoryMatrixRow) => {
    setHistoryModalRow(row);
    if (!isCentralActive) {
      setHistoryWarehouseFilter(activeWarehouse.id);
    } else {
      const firstWhWithBatch =
        state.warehouses.find((w) => Boolean(row.batchesByWarehouse[w.id]))?.id ??
        activeWarehouse.id;
      setHistoryWarehouseFilter(firstWhWithBatch);
    }
  };

  // Live synced history row so it updates immediately if state changes
  const liveHistoryRow = useMemo(() => {
    if (!historyModalRow) return null;
    return allMatrixRows.find((r) => r.key === historyModalRow.key) ?? historyModalRow;
  }, [historyModalRow, allMatrixRows]);

  const historyLedgerRows = useMemo(() => {
    if (!liveHistoryRow) return [];
    const targetBatch = liveHistoryRow.batchesByWarehouse[historyWarehouseFilter];
    if (!targetBatch) return [];
    const entries: BatchHistoryEntry[] = targetBatch.history ?? [];
    return [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [liveHistoryRow, historyWarehouseFilter]);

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
    setSelectedCustomerId('');
    setCustomerName('');
    setOutDate(getTodayShamsiDate());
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
      const selectedCust = state.customers.find((c) => c.id === selectedCustomerId);
      const finalCustomerName = selectedCust?.name || customerName.trim();
      if (!finalCustomerName) {
        setOutError('انتخاب یا وارد کردن نام خریدار الزامی است.');
        return;
      }
      const saleItems = draftItems.map((d) => ({
        sourceBatchId: d.batchId,
        quantity: Number(d.quantity),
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
        customerId: selectedCust?.id,
        customerShortCode: selectedCust?.shortCode,
        customerName: finalCustomerName,
        customerPhone: selectedCust?.phone,
        customerAddress: selectedCust?.address,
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

  const totalColCount =
    2 +
    visibleWarehouses.length * 3 +
    (isCentralActive ? 1 : 0) +
    (isAdmin ? 1 : 0) +
    1;

  return (
    <div className="space-y-5">
      {/* Toolbar: Search Input + Stock-Out CTA */}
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
            placeholder="جستجوی نام کالا یا تاریخ انقضا (میلادی)..."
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

      {/* Restructured Inventory Accounting Matrix Table (2-row grouped headers: ورود / تحویل / مانده) */}
      <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              {/* Header Row 1: Warehouse Group Headers */}
              <tr className="border-b border-[#E6E4DD] bg-[#F8F7F4] text-xs font-bold text-[#18181B]">
                <th rowSpan={2} className="py-3 px-4 whitespace-nowrap border-l border-[#E6E4DD]">
                  نام کالا
                </th>
                <th rowSpan={2} className="py-3 px-4 whitespace-nowrap border-l border-[#E6E4DD]">
                  تاریخ انقضا (میلادی)
                </th>
                {visibleWarehouses.map((wh) => {
                  const isCurrent = wh.id === activeWarehouse.id;
                  return (
                    <th
                      key={wh.id}
                      colSpan={3}
                      className={`py-2.5 px-3 text-center whitespace-nowrap border-l border-[#E6E4DD] ${
                        isCurrent ? 'text-[#1D4ED8] bg-[#1D4ED8]/8' : 'text-[#18181B]'
                      }`}
                    >
                      {formatWarehouseColumnHeader(wh)}
                    </th>
                  );
                })}
                {isCentralActive && (
                  <th
                    rowSpan={2}
                    className="py-3 px-3 text-center whitespace-nowrap border-l border-[#E6E4DD]"
                  >
                    مجموع مانده
                  </th>
                )}
                {isAdmin && (
                  <th
                    rowSpan={2}
                    className="py-3 px-4 whitespace-nowrap border-l border-[#E6E4DD]"
                  >
                    قیمت خرید واحد
                  </th>
                )}
                <th rowSpan={2} className="py-3 px-4 text-center whitespace-nowrap">
                  اقدام و تاریخچه
                </th>
              </tr>

              {/* Header Row 2: ورود / تحویل / مانده sub-columns */}
              <tr className="border-b border-[#E6E4DD] bg-[#F8F7F4]/80 text-[11px] font-semibold text-[#64645F]">
                {visibleWarehouses.map((wh) => {
                  const isCurrent = wh.id === activeWarehouse.id;
                  const bg = isCurrent ? 'bg-[#1D4ED8]/5' : '';
                  return (
                    <React.Fragment key={`${wh.id}-sub`}>
                      <th className={`py-2 px-2.5 text-center whitespace-nowrap ${bg}`}>
                        ورود
                      </th>
                      <th className={`py-2 px-2.5 text-center whitespace-nowrap ${bg}`}>
                        تحویل
                      </th>
                      <th
                        className={`py-2 px-2.5 text-center whitespace-nowrap border-l border-[#E6E4DD] font-bold text-[#18181B] ${bg}`}
                      >
                        مانده
                      </th>
                    </React.Fragment>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#E6E4DD] text-sm">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={totalColCount}
                    className="py-12 text-center text-sm text-[#64645F]"
                  >
                    هیچ کالایی با عبارت جستجو‌شده در این انبار یافت نشد.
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
                      <td className="py-3 px-4 border-l border-[#E6E4DD]/60">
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

                      {/* Medicine Expiry Date: STRICTLY Gregorian with < 6 months crimson alert */}
                      <td className="py-3 px-4 whitespace-nowrap border-l border-[#E6E4DD]/60">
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

                      {/* 3 accounting sub-columns (ورود / تحویل / مانده) per visible warehouse */}
                      {visibleWarehouses.map((wh) => {
                        const isCurrent = wh.id === activeWarehouse.id;
                        const batch = row.batchesByWarehouse[wh.id];
                        const cell = getMatrixCellDisplay({
                          batch,
                          isActiveWarehouse: isCurrent,
                          rowTotalStock: row.totalStock,
                        });
                        const cellBg = isCurrent ? 'bg-[#1D4ED8]/[0.025]' : '';

                        return (
                          <React.Fragment key={`${row.key}-${wh.id}`}>
                            {/* ورود (totalIn) */}
                            <td
                              className={`py-3 px-2.5 text-center tabular-nums text-xs whitespace-nowrap ${cellBg}`}
                            >
                              {batch ? (
                                <span className="text-emerald-700 font-medium">
                                  {formatNumber(batch.totalIn)}
                                </span>
                              ) : (
                                <span className="text-[#64645F]/40">—</span>
                              )}
                            </td>

                            {/* تحویل (totalOut) */}
                            <td
                              className={`py-3 px-2.5 text-center tabular-nums text-xs whitespace-nowrap ${cellBg}`}
                            >
                              {batch ? (
                                <span
                                  className={
                                    batch.totalOut > 0
                                      ? 'text-amber-700 font-medium'
                                      : 'text-[#64645F]'
                                  }
                                >
                                  {formatNumber(batch.totalOut)}
                                </span>
                              ) : (
                                <span className="text-[#64645F]/40">—</span>
                              )}
                            </td>

                            {/* مانده (quantity = totalIn - totalOut) */}
                            <td
                              className={`py-3 px-2.5 text-center tabular-nums whitespace-nowrap border-l border-[#E6E4DD]/60 ${cellBg}`}
                            >
                              {cell.tone === 'NEVER_HELD' ? (
                                <span
                                  className="text-[#64645F]/40 select-none"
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
                                      : 'font-bold text-[#18181B]'
                                  }`}
                                >
                                  {cell.text}
                                </span>
                              )}
                            </td>
                          </React.Fragment>
                        );
                      })}

                      {/* Total stock across all warehouses (Central view only) */}
                      {isCentralActive && (
                        <td className="py-3 px-3 text-center tabular-nums whitespace-nowrap border-l border-[#E6E4DD]/60">
                          {row.totalStock < LOW_STOCK_THRESHOLD ? (
                            <span className="font-bold text-[#DC2626]">
                              {formatNumber(row.totalStock)}
                            </span>
                          ) : (
                            <span className="font-bold text-[#18181B]">
                              {formatNumber(row.totalStock)}
                            </span>
                          )}
                        </td>
                      )}

                      {/* Admin-only purchase price */}
                      {isAdmin && (
                        <td className="py-3 px-4 whitespace-nowrap text-xs text-[#18181B] tabular-nums border-l border-[#E6E4DD]/60">
                          {row.purchasePrice > 0 ? formatToman(row.purchasePrice) : '—'}
                        </td>
                      )}

                      {/* Action + Mandatory "تاریخچه" button at end of every row */}
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => openHistoryModal(row)}
                            aria-label={`تاریخچه ${row.productName}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE] transition-colors"
                          >
                            <History className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تاریخچه</span>
                          </button>

                          {canExitFromActive && (
                            <button
                              type="button"
                              onClick={() => openStockOutModal(activeBatch)}
                              aria-label={`ثبت خروج برای ${row.productName}`}
                              className="text-xs font-semibold text-[#18181B] hover:text-[#1D4ED8] underline underline-offset-4"
                            >
                              خروج
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product History Modal (Exact 7-Column Chronological Ledger) */}
      {liveHistoryRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-history-modal-title"
        >
          <div className="w-full max-w-5xl bg-white border border-[#E6E4DD] rounded-2xl shadow-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E6E4DD] bg-[#F8F7F4] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="product-history-modal-title"
                  className="text-base font-bold text-[#18181B] flex items-center gap-2"
                >
                  <History className="w-4 h-4 text-[#1D4ED8]" />
                  <span>تاریخچه گردش کالا</span>
                </h2>
                <p className="text-xs text-[#64645F] mt-1">
                  محصول:{' '}
                  <strong dir="ltr" className="text-[#18181B] inline-block">
                    {liveHistoryRow.productName}
                  </strong>{' '}
                  · تاریخ انقضا (میلادی):{' '}
                  <strong dir="ltr" className="font-latin text-[#18181B] inline-block">
                    {formatExpiryDisplay(liveHistoryRow.expiryDate)}
                  </strong>
                </p>
              </div>

              <div className="flex items-center gap-2">
                {isCentralActive && (
                  <select
                    aria-label="فیلتر انبار در تاریخچه"
                    value={historyWarehouseFilter}
                    onChange={(e) => setHistoryWarehouseFilter(e.target.value)}
                    className="text-xs font-semibold bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-800 focus:border-[#1D4ED8] outline-none"
                  >
                    {state.warehouses.map((wh) => {
                      const b = liveHistoryRow.batchesByWarehouse[wh.id];
                      return (
                        <option key={wh.id} value={wh.id}>
                          {wh.name} {b ? `(مانده: ${b.quantity})` : '(بدون سابقه)'}
                        </option>
                      );
                    })}
                  </select>
                )}

                <button
                  type="button"
                  aria-label="بستن پنجره تاریخچه"
                  onClick={() => setHistoryModalRow(null)}
                  className="p-1.5 rounded-lg text-[#64645F] hover:text-[#18181B] hover:bg-slate-200 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Summary KPI Strip for Selected Batch */}
            {(() => {
              const selectedBatch = liveHistoryRow.batchesByWarehouse[historyWarehouseFilter];
              const whObj = state.warehouses.find((w) => w.id === historyWarehouseFilter);
              return (
                <div className="px-6 py-3 bg-white border-b border-[#E6E4DD] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-slate-700">
                    انبار: <strong className="text-[#1D4ED8]">{whObj?.name ?? '—'}</strong>
                  </span>
                  {selectedBatch ? (
                    <div className="flex items-center gap-5 tabular-nums">
                      <span>
                        کل ورود:{' '}
                        <strong className="text-emerald-700">
                          {formatNumber(selectedBatch.totalIn)}
                        </strong>
                      </span>
                      <span>
                        کل تحویل/خروج:{' '}
                        <strong className="text-amber-700">
                          {formatNumber(selectedBatch.totalOut)}
                        </strong>
                      </span>
                      <span>
                        موجودی فعلی:{' '}
                        <strong className="text-[#1D4ED8]">
                          {formatNumber(selectedBatch.quantity)} {selectedBatch.unit}
                        </strong>
                      </span>
                    </div>
                  ) : (
                    <span className="text-slate-400">
                      سابقه‌ای برای این بچ در انبار انتخاب‌شده ثبت نشده است.
                    </span>
                  )}
                </div>
              );
            })()}

            <div className="flex-1 overflow-auto p-5">
              <div className="border border-[#E6E4DD] rounded-xl overflow-hidden">
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8F7F4] border-b border-[#E6E4DD] text-[#64645F] font-bold">
                      <th className="py-3 px-3 whitespace-nowrap">تاریخ ورود / ثبت (شمسی)</th>
                      <th className="py-3 px-3 whitespace-nowrap">محل ورود / خروج</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">تعداد ورود</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">تعداد خروجی</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">
                        شماره حواله / فاکتور
                      </th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">موجودی فعلی</th>
                      <th className="py-3 px-3 whitespace-nowrap">توضیحات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E4DD]">
                    {historyLedgerRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-[#64645F]">
                          هیچ گردش ثبت‌شده‌ای در این انبار یافت نشد.
                        </td>
                      </tr>
                    ) : (
                      historyLedgerRows.map((entry) => (
                        <tr key={entry.id} className="hover:bg-[#F8F7F4]/60">
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap" dir="ltr">
                            {formatShamsiDisplay(entry.date)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#18181B]">
                            {entry.counterparty}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums font-bold">
                            {entry.inQty > 0 ? (
                              <span className="text-emerald-700" dir="ltr">
                                +{formatNumber(entry.inQty)}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums font-bold">
                            {entry.outQty > 0 ? (
                              <span className="text-rose-600" dir="ltr">
                                -{formatNumber(entry.outQty)}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-[#1D4ED8] font-semibold whitespace-nowrap">
                            <span dir="ltr">{entry.documentNumber || '—'}</span>
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums font-bold text-[#18181B]">
                            {formatNumber(entry.balanceAfter)}
                          </td>
                          <td className="py-2.5 px-3 text-[#64645F]">
                            {entry.note || '—'}
                          </td>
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
                onClick={() => setHistoryModalRow(null)}
                className="px-5 py-2 rounded-lg bg-[#18181B] hover:bg-slate-800 text-white text-xs font-bold transition"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}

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

              {/* Source Warehouse (Strictly restricted to assigned warehouses for BRANCH_USER) */}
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
                        {wh.name} ({wh.code})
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
                          {wh.name} ({wh.code})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                      انتخاب خریدار
                    </label>
                    <CustomerManageableSelect
                      customers={state.customers}
                      selectedCustomerId={selectedCustomerId}
                      onSelect={(cust) => {
                        setSelectedCustomerId(cust?.id ?? '');
                        setCustomerName(cust?.name ?? '');
                      }}
                      onAdd={addCustomer}
                      onUpdate={updateCustomer}
                      onDelete={deleteCustomer}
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
                    تاریخ سند (شمسی)
                  </label>
                  <ShamsiDatePicker
                    id="out-date"
                    value={outDate}
                    onChange={setOutDate}
                    ariaLabel="تاریخ سند (شمسی)"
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
    </div>
  );
};
