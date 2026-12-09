import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, Printer, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateProfitLoss,
  formatNumber,
  formatToman,
} from '../core/domainLogic';
import type { PluginComponentProps } from '../core/types';

export const ProfitLossPlugin: React.FC<PluginComponentProps> = ({
  currentUser,
  onOpenPrint,
}) => {
  const { state, saveSaleItemPriceAction } = useApp();
  const [startDate, setStartDate] = useState('2026-12-01');
  const [endDate, setEndDate] = useState('2026-12-31');
  const [inlinePrices, setInlinePrices] = useState<Record<string, string>>({});
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [savedRowKey, setSavedRowKey] = useState<string | null>(null);

  if (currentUser.role !== 'ADMIN') {
    return (
      <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-center text-sm text-[#DC2626]">
        دسترسی به گزارش سود و زیان فقط برای مدیر کل مجاز است.
      </div>
    );
  }

  const summary = useMemo(
    () => calculateProfitLoss(state, startDate, endDate),
    [state, startDate, endDate],
  );

  const handleSaveInlinePrice = (invoiceId: string, itemId: string, rowKey: string) => {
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
      {/* Filter Header */}
      <div className="bg-white border border-[#E6E4DD] rounded-xl p-5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label
              htmlFor="pnl-start-date"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              تاریخ شروع
            </label>
            <input
              id="pnl-start-date"
              type="date"
              dir="ltr"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="pnl-end-date"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              تاریخ پایان
            </label>
            <input
              id="pnl-end-date"
              type="date"
              dir="ltr"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenPrint({ type: 'PROFIT_LOSS', startDate, endDate })}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#0F3D3E] hover:bg-[#0A2B2C] rounded-lg transition-colors whitespace-nowrap shrink-0"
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
                  <td colSpan={7} className="py-12 text-center text-xs text-[#64645F]">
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
                              <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>عودت از خریدار</span>
                            </div>
                            <div className="font-latin text-xs font-semibold text-[#18181B]" dir="ltr">
                              {row.returnDocumentNumber}
                            </div>
                            <div className="text-[11px] text-[#64645F]">
                              مرجع:{' '}
                              <span dir="ltr" className="font-latin">
                                {row.documentNumber}
                              </span>{' '}
                              ·{' '}
                              <span dir="ltr" className="font-latin">
                                {row.date}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="font-latin text-xs font-semibold text-[#18181B]" dir="ltr">
                              {row.documentNumber}
                            </div>
                            <div className="font-latin text-[11px] text-[#64645F] mt-0.5" dir="ltr">
                              {row.date}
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
                        <span dir="ltr" className="font-medium text-[#18181B] inline-block">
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

                      {/* Sale Price / Inline Entry for null-priced branch sales */}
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
                                className="w-36 bg-white border border-[#B45309]/40 rounded-md px-2.5 py-1.5 text-xs tabular-nums focus:outline-none focus:border-[#0F3D3E]"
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
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#0F3D3E] hover:bg-[#0A2B2C] rounded-md whitespace-nowrap"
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

                      {/* Net Profit / Reversal Impact */}
                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums text-xs font-semibold">
                        {isReturn ? (
                          row.netProfit !== null ? (
                            <span
                              className={`inline-flex items-baseline gap-1 ${
                                row.netProfit <= 0 ? 'text-[#DC2626]' : 'text-[#047857]'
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
                              row.netProfit >= 0 ? 'text-[#047857]' : 'text-[#DC2626]'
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
  );
};
