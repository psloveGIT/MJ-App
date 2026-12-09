import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  FileSpreadsheet,
  FileText,
  Printer,
  RotateCcw,
  Search,
  TrendingUp,
} from 'lucide-react';
import { ShamsiDatePicker } from '../components/ShamsiDatePicker';
import { useApp } from '../context/AppContext';
import {
  calculateProfitLoss,
  formatNumber,
  formatToman,
} from '../core/domainLogic';
import type {
  CustomerReturnDocument,
  PluginComponentProps,
  SalesInvoice,
  TransferVoucher,
} from '../core/types';
import { formatShamsiDisplay, normalizeShamsiDate } from '../utils/jalali';

type ReportTab = 'PNL' | 'ARCHIVE';
type ArchiveDocType = 'ALL' | 'SALE' | 'TRANSFER' | 'RETURN';
type ArchiveStatusFilter = 'ALL' | 'PENDING' | 'COMPLETED';

interface UnifiedArchiveRow {
  id: string;
  docType: 'SALE' | 'TRANSFER' | 'RETURN';
  docTypeLabel: string;
  documentNumber: string;
  date: string; // Shamsi YYYY/MM/DD
  createdAt: string;
  warehouseIds: string[];
  warehouseLabel: string;
  counterparty: string;
  itemsSummary: string;
  totalUnits: number;
  totalAmount: number | null;
  status: 'PENDING' | 'COMPLETED';
  statusLabel: string;
  saleInvoice?: SalesInvoice;
  transferVoucher?: TransferVoucher;
  returnDoc?: CustomerReturnDocument;
}

export const ProfitLossPlugin: React.FC<PluginComponentProps> = ({
  currentUser,
  onOpenPrint,
}) => {
  const { state, saveSaleItemPriceAction } = useApp();

  const [activeTab, setActiveTab] = useState<ReportTab>('PNL');

  // Tab 1: Profit & Loss state (Shamsi dates; blank = full history)
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [inlinePrices, setInlinePrices] = useState<Record<string, string>>({});
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [savedRowKey, setSavedRowKey] = useState<string | null>(null);

  // Tab 2: Unified Documents Archive filters
  const [archDocSearch, setArchDocSearch] = useState('');
  const [archTypeFilter, setArchTypeFilter] = useState<ArchiveDocType>('ALL');
  const [archWarehouseFilter, setArchWarehouseFilter] = useState('');
  const [archCounterpartySearch, setArchCounterpartySearch] = useState('');
  const [archStatusFilter, setArchStatusFilter] =
    useState<ArchiveStatusFilter>('ALL');
  const [archStartDate, setArchStartDate] = useState('');
  const [archEndDate, setArchEndDate] = useState('');

  if (currentUser.role !== 'ADMIN') {
    return (
      <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-center text-sm text-[#DC2626]">
        دسترسی به بخش گزارشات مالی و آرشیو اسناد فقط برای مدیر کل مجاز است.
      </div>
    );
  }

  const whMap = useMemo(
    () => new Map(state.warehouses.map((w) => [w.id, w.name])),
    [state.warehouses],
  );

  // Tab 1 P&L calculation
  const summary = useMemo(
    () => calculateProfitLoss(state, startDate, endDate),
    [state, startDate, endDate],
  );

  // Tab 2 Unified Archive rows (ALL Sales Invoices, Transfer Vouchers, Customer Returns)
  const allArchiveRows = useMemo<UnifiedArchiveRow[]>(() => {
    const rows: UnifiedArchiveRow[] = [];

    for (const inv of state.salesInvoices) {
      const srcName = whMap.get(inv.sourceWarehouseId) ?? '—';
      const totalUnits = inv.items.reduce(
        (sum, it) => sum + it.quantity + (it.bonusQty ?? 0),
        0,
      );
      const hasAnyPrice = inv.items.some((it) => it.salePrice !== null);
      const totalAmount = hasAnyPrice
        ? inv.items.reduce(
            (sum, it) => sum + (it.salePrice !== null ? it.quantity * it.salePrice : 0),
            0,
          )
        : null;
      const itemsSummary = inv.items
        .map(
          (it) =>
            `${it.productName} × ${formatNumber(it.quantity)}${
              it.bonusQty > 0 ? ` (+${formatNumber(it.bonusQty)})` : ''
            }`,
        )
        .join(' ، ');

      rows.push({
        id: `sale-${inv.id}`,
        docType: 'SALE',
        docTypeLabel: 'فاکتور فروش',
        documentNumber: inv.documentNumber,
        date: normalizeShamsiDate(inv.actualDeliveryDate || inv.date),
        createdAt: inv.createdAt,
        warehouseIds: [inv.sourceWarehouseId],
        warehouseLabel: srcName,
        counterparty: inv.customerName,
        itemsSummary,
        totalUnits,
        totalAmount,
        status: inv.status === 'COMPLETED' ? 'COMPLETED' : 'PENDING',
        statusLabel:
          inv.status === 'COMPLETED'
            ? inv.cashCollected
              ? 'تحویل و وصول‌شده'
              : 'تحویل‌شده (در انتظار وصول)'
            : 'در انتظار تحویل',
        saleInvoice: inv,
      });
    }

    for (const v of state.transferVouchers) {
      const srcName = whMap.get(v.sourceWarehouseId) ?? '—';
      const dstName = whMap.get(v.destinationWarehouseId) ?? '—';
      const totalUnits = v.items.reduce((sum, it) => sum + it.quantity, 0);
      const itemsSummary = v.items
        .map((it) => `${it.productName} × ${formatNumber(it.quantity)}`)
        .join(' ، ');

      rows.push({
        id: `trf-${v.id}`,
        docType: 'TRANSFER',
        docTypeLabel: 'حواله بین‌انباری',
        documentNumber: v.documentNumber,
        date: normalizeShamsiDate(v.date),
        createdAt: v.createdAt,
        warehouseIds: [v.sourceWarehouseId, v.destinationWarehouseId],
        warehouseLabel: `${srcName} ← ${dstName}`,
        counterparty: dstName,
        itemsSummary,
        totalUnits,
        totalAmount: null,
        status: v.status === 'COMPLETED' ? 'COMPLETED' : 'PENDING',
        statusLabel:
          v.status === 'COMPLETED' ? 'تحویل و تایید شده' : 'در انتظار تایید مقصد',
        transferVoucher: v,
      });
    }

    for (const ret of state.customerReturns) {
      const recName = whMap.get(ret.receivingWarehouseId) ?? '—';
      const totalUnits = ret.items.reduce((sum, it) => sum + it.quantity, 0);
      const hasAnyPrice = ret.items.some((it) => it.originalSalePrice !== null);
      const totalAmount = hasAnyPrice
        ? ret.items.reduce(
            (sum, it) =>
              sum +
              (it.originalSalePrice !== null
                ? it.quantity * it.originalSalePrice
                : 0),
            0,
          )
        : null;
      const itemsSummary = ret.items
        .map((it) => `${it.productName} × ${formatNumber(it.quantity)}`)
        .join(' ، ');

      rows.push({
        id: `ret-${ret.id}`,
        docType: 'RETURN',
        docTypeLabel: 'سند عودت از خریدار',
        documentNumber: ret.documentNumber,
        date: normalizeShamsiDate(ret.date),
        createdAt: ret.createdAt,
        warehouseIds: [ret.receivingWarehouseId],
        warehouseLabel: recName,
        counterparty: `${ret.customerName} (مرجع: ${ret.originalInvoiceNumber})`,
        itemsSummary,
        totalUnits,
        totalAmount,
        status: ret.status === 'COMPLETED' ? 'COMPLETED' : 'PENDING',
        statusLabel: ret.adminAcknowledged
          ? 'ثبت در انبار و مشاهده‌شده'
          : 'ثبت در انبار (هشدار جدید)',
        returnDoc: ret,
      });
    }

    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [state.salesInvoices, state.transferVouchers, state.customerReturns, whMap]);

  const filteredArchiveRows = useMemo(() => {
    const dq = archDocSearch.trim().toLowerCase();
    const cq = archCounterpartySearch.trim().toLowerCase();
    const startNorm = archStartDate ? normalizeShamsiDate(archStartDate) : '';
    const endNorm = archEndDate ? normalizeShamsiDate(archEndDate) : '';

    return allArchiveRows.filter((row) => {
      if (archTypeFilter !== 'ALL' && row.docType !== archTypeFilter) return false;
      if (archStatusFilter !== 'ALL' && row.status !== archStatusFilter) return false;
      if (archWarehouseFilter && !row.warehouseIds.includes(archWarehouseFilter)) {
        return false;
      }
      if (dq && !row.documentNumber.toLowerCase().includes(dq)) return false;
      if (
        cq &&
        !row.counterparty.toLowerCase().includes(cq) &&
        !row.warehouseLabel.toLowerCase().includes(cq)
      ) {
        return false;
      }
      if (startNorm && row.date < startNorm) return false;
      if (endNorm && row.date > endNorm) return false;
      return true;
    });
  }, [
    allArchiveRows,
    archDocSearch,
    archTypeFilter,
    archWarehouseFilter,
    archCounterpartySearch,
    archStatusFilter,
    archStartDate,
    archEndDate,
  ]);

  const handleSaveInlinePrice = (
    invoiceId: string,
    itemId: string,
    rowKey: string,
  ) => {
    setInlineError(null);
    const raw = inlinePrices[rowKey] ?? '';
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) {
      setInlineError('لطفاً مبلغ معتبر و بزرگ‌تر از صفر به تومان وارد کنید.');
      return;
    }
    const res = saveSaleItemPriceAction(invoiceId, itemId, num);
    if (!res.ok) {
      setInlineError(res.error ?? 'خطا در ذخیره قیمت فروش.');
      return;
    }
    setSavedRowKey(rowKey);
    setInlinePrices((prev) => {
      const next = { ...prev };
      delete next[rowKey];
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {/* Reports Hub Tab Navigation */}
      <div className="bg-white border border-[#E6E4DD] rounded-xl p-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('PNL')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
            activeTab === 'PNL'
              ? 'bg-[#1D4ED8] text-white shadow-xs'
              : 'text-[#64645F] hover:bg-[#F8F7F4] hover:text-[#18181B]'
          }`}
        >
          <TrendingUp className="w-4 h-4" aria-hidden="true" />
          <span>گزارش سود و زیان</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ARCHIVE')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
            activeTab === 'ARCHIVE'
              ? 'bg-[#1D4ED8] text-white shadow-xs'
              : 'text-[#64645F] hover:bg-[#F8F7F4] hover:text-[#18181B]'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
          <span>گزارش جامع فاکتورها و حواله‌ها</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
              activeTab === 'ARCHIVE'
                ? 'bg-white/20 text-white'
                : 'bg-[#EFF6FF] text-[#1D4ED8]'
            }`}
          >
            {formatNumber(allArchiveRows.length)}
          </span>
        </button>
      </div>

      {/* ================================================================ */}
      {/* TAB 1: PROFIT & LOSS REPORT (100% Shamsi)                         */}
      {/* ================================================================ */}
      {activeTab === 'PNL' && (
        <div className="space-y-6">
          {/* Filter Header */}
          <div className="bg-white border border-[#E6E4DD] rounded-xl p-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-4">
              <div className="w-48">
                <label
                  htmlFor="pnl-start-date"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  تاریخ شروع (شمسی)
                </label>
                <ShamsiDatePicker
                  id="pnl-start-date"
                  value={startDate}
                  onChange={setStartDate}
                  placeholder="از ابتدای دوره"
                  allowClear
                />
              </div>

              <div className="w-48">
                <label
                  htmlFor="pnl-end-date"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  تاریخ پایان (شمسی)
                </label>
                <ShamsiDatePicker
                  id="pnl-end-date"
                  value={endDate}
                  onChange={setEndDate}
                  placeholder="تا امروز"
                  allowClear
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenPrint({ type: 'PROFIT_LOSS', startDate, endDate })}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>چاپ گزارش A4</span>
            </button>
          </div>

          {/* Notice Banner for Unpriced Branch Sales */}
          {summary.pendingPriceCount > 0 && (
            <div
              role="status"
              className="bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] rounded-xl p-4 flex items-start gap-3 text-xs leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong className="font-semibold">
                  {formatNumber(summary.pendingPriceCount)} ردیف فروش تحویل‌شده در انتظار ثبت قیمت فروش است.
                </strong>{' '}
                این ردیف‌ها توسط کاربران شعب ثبت شده‌اند و به هیچ عنوان به عنوان زیان در محاسبات بالا لحاظ نمی‌شوند. با وارد کردن قیمت فروش واحد در جدول زیر، سود و زیان بلافاصله به‌روزرسانی می‌شود.
              </div>
            </div>
          )}

          {/* 3-Column Financial Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
              <div className="text-xs text-[#64645F]">
                مجموع درآمد خالص ({formatNumber(summary.pricedCount)} فروش
                {summary.confirmedReturnCount > 0
                  ? ` · کسر ${formatNumber(summary.confirmedReturnCount)} عودت`
                  : ''}
                )
              </div>
              <div className="text-xl font-bold text-[#18181B] tabular-nums mt-2">
                {formatToman(summary.totalRevenue)}
              </div>
            </div>

            <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
              <div className="text-xs text-[#64645F]">بهای تمام‌شده خالص دوره</div>
              <div className="text-xl font-bold text-[#18181B] tabular-nums mt-2">
                {formatToman(summary.totalCost)}
              </div>
            </div>

            <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
              <div className="text-xs text-[#64645F]">سود / زیان خالص دوره</div>
              <div
                className={`text-xl font-bold tabular-nums mt-2 flex items-baseline gap-1.5 ${
                  summary.netProfit >= 0 ? 'text-[#047857]' : 'text-[#DC2626]'
                }`}
              >
                <span dir="ltr" className="inline-block">
                  {summary.netProfit >= 0 ? '+' : '-'}
                  {formatNumber(Math.abs(Math.round(summary.netProfit)))}
                </span>
                <span className="text-sm font-medium">تومان</span>
              </div>
            </div>
          </div>

          {inlineError && (
            <div
              role="alert"
              className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs rounded-lg px-4 py-3"
            >
              {inlineError}
            </div>
          )}

          {/* Itemized Delivered Sales & Confirmed Returns Table */}
          <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E6E4DD] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#18181B]">
                جزئیات فروش‌های تحویل‌شده و برگشت از فروش‌های تاییدشده
              </h3>
              <span className="text-xs text-[#64645F] tabular-nums">
                {formatNumber(summary.rows.length)} ردیف
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-[#E6E4DD] bg-[#F8F7F4] text-xs font-semibold text-[#64645F]">
                    <th className="py-3 px-4 whitespace-nowrap">سند / تاریخ</th>
                    <th className="py-3 px-4 whitespace-nowrap">مشتری / انبار</th>
                    <th className="py-3 px-4 whitespace-nowrap">کالا</th>
                    <th className="py-3 px-3 text-center whitespace-nowrap">تعداد</th>
                    <th className="py-3 px-4 whitespace-nowrap">قیمت خرید واحد</th>
                    <th className="py-3 px-4 whitespace-nowrap">قیمت فروش واحد</th>
                    <th className="py-3 px-4 whitespace-nowrap">سود / زیان ردیف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E4DD] text-sm">
                  {summary.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 text-center text-xs text-[#64645F]"
                      >
                        در بازه تاریخی انتخاب‌شده هیچ فروش تحویل‌شده یا عودت تاییدشده‌ای ثبت نشده است.
                      </td>
                    </tr>
                  ) : (
                    summary.rows.map((row) => {
                      const isReturn = row.rowType === 'RETURN';

                      return (
                        <tr
                          key={row.rowKey}
                          className={
                            isReturn
                              ? 'bg-[#FEF2F2]/65'
                              : row.isPendingPrice
                                ? 'bg-[#FFFBEB]/60'
                                : savedRowKey === row.rowKey
                                  ? 'bg-[#ECFDF5]/40'
                                  : 'hover:bg-[#F8F7F4]/60'
                          }
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {isReturn ? (
                              <div className="space-y-0.5">
                                <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#DC2626]">
                                  <RotateCcw
                                    className="w-3 h-3 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>عودت از خریدار</span>
                                </div>
                                <div
                                  className="font-latin text-xs font-semibold text-[#18181B]"
                                  dir="ltr"
                                >
                                  {row.returnDocumentNumber}
                                </div>
                                <div className="text-[11px] text-[#64645F]">
                                  مرجع:{' '}
                                  <span dir="ltr" className="font-latin">
                                    {row.documentNumber}
                                  </span>{' '}
                                  ·{' '}
                                  <span dir="ltr" className="font-latin">
                                    {formatShamsiDisplay(row.date)}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div
                                  className="font-latin text-xs font-semibold text-[#18181B]"
                                  dir="ltr"
                                >
                                  {row.documentNumber}
                                </div>
                                <div
                                  className="font-latin text-[11px] text-[#64645F] mt-0.5"
                                  dir="ltr"
                                >
                                  {formatShamsiDisplay(row.date)}
                                </div>
                              </>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="text-xs font-medium text-[#18181B]">
                              {row.customerName}
                            </div>
                            <div className="text-[11px] text-[#64645F] mt-0.5">
                              {row.warehouseName}
                            </div>
                            {isReturn && row.returnReason && (
                              <div className="text-[11px] text-[#B45309] mt-0.5">
                                دلیل: {row.returnReason}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              dir="ltr"
                              className="font-medium text-[#18181B] inline-block"
                            >
                              {row.productName}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 text-center tabular-nums whitespace-nowrap text-xs">
                            {isReturn ? (
                              <span className="font-semibold text-[#DC2626] inline-flex items-baseline gap-1">
                                <span dir="ltr" className="inline-block">
                                  -{formatNumber(Math.abs(row.quantity))}
                                </span>
                                <span>{row.unit}</span>
                              </span>
                            ) : (
                              <div>
                                <span>
                                  {formatNumber(row.quantity)} {row.unit}
                                </span>
                                {row.bonusQty > 0 && (
                                  <div className="text-[10px] font-medium text-[#047857] mt-0.5">
                                    + {formatNumber(row.bonusQty)} اشانتیون (رایگان)
                                  </div>
                                )}
                                {row.salePrice === null &&
                                  row.netUnpricedQty !== undefined &&
                                  row.netUnpricedQty < row.quantity && (
                                    <div className="text-[10px] text-[#64645F] mt-0.5">
                                      مانده خالص: {formatNumber(row.netUnpricedQty)}
                                    </div>
                                  )}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 tabular-nums whitespace-nowrap text-xs text-[#64645F]">
                            {formatToman(row.unitPurchasePrice)}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {isReturn ? (
                              row.salePrice !== null ? (
                                <span className="text-xs font-medium text-[#18181B] tabular-nums">
                                  {formatToman(row.salePrice)}
                                </span>
                              ) : (
                                <span className="text-[11px] text-[#64645F]">
                                  فاکتور بدون قیمت ثبت‌شده
                                </span>
                              )
                            ) : row.isPendingPrice ? (
                              <div className="flex flex-col gap-1.5">
                                <span className="text-[11px] font-semibold text-[#B45309]">
                                  در انتظار ثبت قیمت فروش
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min={1}
                                    aria-label={`ثبت قیمت فروش واحد برای ${row.productName}`}
                                    value={inlinePrices[row.rowKey] ?? ''}
                                    onChange={(e) =>
                                      setInlinePrices((prev) => ({
                                        ...prev,
                                        [row.rowKey]: e.target.value,
                                      }))
                                    }
                                    placeholder="قیمت واحد (تومان)"
                                    className="w-36 bg-white border border-[#B45309]/40 rounded-md px-2.5 py-1.5 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSaveInlinePrice(
                                        row.invoiceId,
                                        row.itemId,
                                        row.rowKey,
                                      )
                                    }
                                    aria-label={`ذخیره قیمت فروش ${row.productName}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md whitespace-nowrap"
                                  >
                                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>ثبت قیمت</span>
                                  </button>
                                </div>
                              </div>
                            ) : row.salePrice === null ? (
                              <span className="text-[11px] text-[#64645F]">
                                عودت کامل شده
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-[#18181B] tabular-nums">
                                {formatToman(row.salePrice)}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap tabular-nums text-xs font-semibold">
                            {isReturn ? (
                              row.netProfit !== null ? (
                                <span
                                  className={`inline-flex items-baseline gap-1 ${
                                    row.netProfit <= 0
                                      ? 'text-[#DC2626]'
                                      : 'text-[#047857]'
                                  }`}
                                >
                                  <span dir="ltr" className="inline-block">
                                    {row.netProfit >= 0 ? '+' : '-'}
                                    {formatNumber(Math.abs(Math.round(row.netProfit)))}
                                  </span>
                                  <span>تومان</span>
                                </span>
                              ) : (
                                <span className="text-[#64645F] font-normal">
                                  کسر از فروش قیمت‌گذاری‌نشده
                                </span>
                              )
                            ) : row.isPendingPrice ? (
                              <span className="text-[#B45309] font-medium">
                                محاسبه پس از ثبت قیمت
                              </span>
                            ) : row.netProfit === null ? (
                              <span className="text-[#64645F] font-normal">
                                بدون اثر (عودت کامل)
                              </span>
                            ) : (
                              <span
                                className={`inline-flex items-baseline gap-1 ${
                                  row.netProfit >= 0
                                    ? 'text-[#047857]'
                                    : 'text-[#DC2626]'
                                }`}
                              >
                                <span dir="ltr" className="inline-block">
                                  {row.netProfit >= 0 ? '+' : '-'}
                                  {formatNumber(Math.abs(Math.round(row.netProfit)))}
                                </span>
                                <span>تومان</span>
                              </span>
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
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: COMPREHENSIVE INVOICES & VOUCHERS ARCHIVE                 */}
      {/* ================================================================ */}
      {activeTab === 'ARCHIVE' && (
        <div className="space-y-5">
          {/* Multi-filter bar */}
          <section className="bg-white border border-[#E6E4DD] rounded-xl p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label
                  htmlFor="arch-doc-search"
                  className="block text-[11px] font-semibold text-[#18181B] mb-1"
                >
                  شماره سند
                </label>
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-[#64645F] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="arch-doc-search"
                    type="search"
                    dir="ltr"
                    value={archDocSearch}
                    onChange={(e) => setArchDocSearch(e.target.value)}
                    placeholder="AR-1405-0001..."
                    className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg pr-8 pl-2.5 py-2 text-xs font-latin text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="arch-type"
                  className="block text-[11px] font-semibold text-[#18181B] mb-1"
                >
                  نوع سند
                </label>
                <select
                  id="arch-type"
                  value={archTypeFilter}
                  onChange={(e) =>
                    setArchTypeFilter(e.target.value as ArchiveDocType)
                  }
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                >
                  <option value="ALL">همه اسناد</option>
                  <option value="SALE">فاکتور فروش</option>
                  <option value="TRANSFER">حواله بین‌انباری</option>
                  <option value="RETURN">سند عودت از خریدار</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="arch-wh"
                  className="block text-[11px] font-semibold text-[#18181B] mb-1"
                >
                  انبار
                </label>
                <select
                  id="arch-wh"
                  value={archWarehouseFilter}
                  onChange={(e) => setArchWarehouseFilter(e.target.value)}
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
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
                  htmlFor="arch-status"
                  className="block text-[11px] font-semibold text-[#18181B] mb-1"
                >
                  وضعیت
                </label>
                <select
                  id="arch-status"
                  value={archStatusFilter}
                  onChange={(e) =>
                    setArchStatusFilter(e.target.value as ArchiveStatusFilter)
                  }
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                >
                  <option value="ALL">همه وضعیت‌ها</option>
                  <option value="COMPLETED">تکمیل / تحویل‌شده</option>
                  <option value="PENDING">در انتظار تکمیل</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label
                  htmlFor="arch-counterparty"
                  className="block text-[11px] font-semibold text-[#18181B] mb-1"
                >
                  خریدار / طرف حساب
                </label>
                <input
                  id="arch-counterparty"
                  type="search"
                  value={archCounterpartySearch}
                  onChange={(e) => setArchCounterpartySearch(e.target.value)}
                  placeholder="نام مشتری یا انبار مقصد..."
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="arch-start-date"
                  className="block text-[11px] font-semibold text-[#18181B] mb-1"
                >
                  از تاریخ (شمسی)
                </label>
                <ShamsiDatePicker
                  id="arch-start-date"
                  value={archStartDate}
                  onChange={setArchStartDate}
                  placeholder="همه تاریخ‌ها"
                  allowClear
                  compact
                />
              </div>

              <div>
                <label
                  htmlFor="arch-end-date"
                  className="block text-[11px] font-semibold text-[#18181B] mb-1"
                >
                  تا تاریخ (شمسی)
                </label>
                <ShamsiDatePicker
                  id="arch-end-date"
                  value={archEndDate}
                  onChange={setArchEndDate}
                  placeholder="همه تاریخ‌ها"
                  allowClear
                  compact
                />
              </div>
            </div>
          </section>

          {/* Archive Table */}
          <section className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E6E4DD] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#18181B]">
                آرشیو دائمی کلیه فاکتورها، حواله‌ها و اسناد عودت
              </h3>
              <span className="text-xs text-[#64645F] tabular-nums">
                {formatNumber(filteredArchiveRows.length)} سند
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-[#E6E4DD] bg-[#F8F7F4] text-xs font-semibold text-[#64645F]">
                    <th className="py-3 px-4 whitespace-nowrap">شماره سند</th>
                    <th className="py-3 px-3 whitespace-nowrap">نوع سند</th>
                    <th className="py-3 px-3 whitespace-nowrap">تاریخ (شمسی)</th>
                    <th className="py-3 px-4 whitespace-nowrap">انبار</th>
                    <th className="py-3 px-4">خریدار / طرف حساب و اقلام</th>
                    <th className="py-3 px-3 text-center whitespace-nowrap">
                      تعداد کل
                    </th>
                    <th className="py-3 px-3 whitespace-nowrap">مبلغ</th>
                    <th className="py-3 px-3 whitespace-nowrap">وضعیت</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">چاپ A4</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E4DD] text-xs">
                  {filteredArchiveRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-12 text-center text-[#64645F]"
                      >
                        سندی با فیلترهای انتخاب‌شده یافت نشد.
                      </td>
                    </tr>
                  ) : (
                    filteredArchiveRows.map((row) => (
                      <tr key={row.id} className="hover:bg-[#F8F7F4]/70">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            dir="ltr"
                            className="font-latin font-bold text-[#18181B]"
                          >
                            {row.documentNumber}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {row.docType === 'SALE' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#1D4ED8] font-semibold">
                              <FileText className="w-3 h-3" aria-hidden="true" />
                              <span>{row.docTypeLabel}</span>
                            </span>
                          ) : row.docType === 'TRANSFER' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                              <ArrowLeftRight
                                className="w-3 h-3"
                                aria-hidden="true"
                              />
                              <span>{row.docTypeLabel}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#DC2626] font-semibold">
                              <RotateCcw className="w-3 h-3" aria-hidden="true" />
                              <span>{row.docTypeLabel}</span>
                            </span>
                          )}
                        </td>

                        <td
                          dir="ltr"
                          className="py-3.5 px-3 whitespace-nowrap font-latin text-[#64645F]"
                        >
                          {formatShamsiDisplay(row.date)}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-[#18181B]">
                          {row.warehouseLabel}
                        </td>

                        <td className="py-3.5 px-4 max-w-[320px]">
                          <div className="font-semibold text-[#18181B]">
                            {row.counterparty}
                          </div>
                          <div
                            className="text-[11px] text-[#64645F] truncate mt-0.5"
                            title={row.itemsSummary}
                          >
                            {row.itemsSummary}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-center tabular-nums font-semibold text-[#18181B]">
                          {formatNumber(row.totalUnits)}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap tabular-nums">
                          {row.totalAmount !== null
                            ? formatToman(row.totalAmount)
                            : '—'}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              row.status === 'COMPLETED'
                                ? 'text-[#047857]'
                                : 'text-[#B45309]'
                            }`}
                          >
                            {row.statusLabel}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-left whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              if (row.saleInvoice) {
                                onOpenPrint({
                                  type: 'SALE',
                                  invoice: row.saleInvoice,
                                });
                              } else if (row.transferVoucher) {
                                onOpenPrint({
                                  type: 'TRANSFER',
                                  voucher: row.transferVoucher,
                                });
                              } else if (row.returnDoc) {
                                onOpenPrint({
                                  type: 'RETURN',
                                  returnDoc: row.returnDoc,
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>مشاهده و چاپ A4</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
