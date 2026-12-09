import React, { useMemo } from 'react';
import { Printer, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateProfitLoss,
  formatExpiryDisplay,
  formatNumber,
  formatToman,
  getTodayIsoDate,
} from '../core/domainLogic';
import type { PrintDocument, User } from '../core/types';
import { MjMonogram } from './MjMonogram';

interface PrintDocumentModalProps {
  document: PrintDocument;
  currentUser: User;
  onClose: () => void;
}

export const PrintDocumentModal: React.FC<PrintDocumentModalProps> = ({
  document,
  currentUser,
  onClose,
}) => {
  const { state } = useApp();
  const isAdmin = currentUser.role === 'ADMIN';

  const whMap = useMemo(
    () => new Map(state.warehouses.map((w) => [w.id, w.name])),
    [state.warehouses],
  );

  const pnlSummary = useMemo(() => {
    if (document.type !== 'PROFIT_LOSS') return null;
    return calculateProfitLoss(state, document.startDate, document.endDate);
  }, [document, state]);

  const title =
    document.type === 'TRANSFER'
      ? 'حواله انتقال کالا بین انبارها'
      : document.type === 'SALE'
        ? 'فاکتور فروش کالا'
        : 'گزارش سود و زیان فروش';

  const docNumber =
    document.type === 'TRANSFER'
      ? document.voucher.documentNumber
      : document.type === 'SALE'
        ? document.invoice.documentNumber
        : `PNL-${document.startDate}`;

  const docDate =
    document.type === 'TRANSFER'
      ? document.voucher.date
      : document.type === 'SALE'
        ? document.invoice.date
        : getTodayIsoDate();

  return (
    <div
      className="print-only-portal fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-doc-title"
    >
      <div className="print-sheet w-full max-w-[820px] bg-white border border-[#E6E4DD] rounded-xl max-h-[92vh] flex flex-col">
        {/* Screen-only toolbar */}
        <div className="no-print px-6 py-3.5 border-b border-[#E6E4DD] flex items-center justify-between bg-[#F8F7F4] rounded-t-xl">
          <span className="text-xs font-semibold text-[#18181B]">
            پیش‌نمایش چاپ استاندارد A4
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>چاپ سند (A4)</span>
            </button>
            <button
              type="button"
              aria-label="بستن پیش‌نمایش چاپ"
              onClick={onClose}
              className="p-1.5 text-[#64645F] hover:text-[#18181B]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Body */}
        <div className="p-8 overflow-y-auto space-y-6 text-[#18181B]">
          {/* Letterhead */}
          <div className="flex items-start justify-between pb-5 border-b-2 border-[#0F3D3E]">
            <div className="flex items-center gap-3">
              <MjMonogram size={44} />
              <div>
                <div className="text-lg font-bold text-[#0F3D3E]">هولدینگ بازرگانی MJ</div>
                <h2 id="print-doc-title" className="text-sm font-semibold text-[#18181B] mt-0.5">
                  {title}
                </h2>
              </div>
            </div>
            <div className="text-left text-xs space-y-1">
              <div>
                <span className="text-[#64645F]">شماره سند: </span>
                <span className="font-latin font-semibold" dir="ltr">
                  {docNumber}
                </span>
              </div>
              <div>
                <span className="text-[#64645F]">تاریخ: </span>
                <span className="font-latin font-medium" dir="ltr">
                  {docDate}
                </span>
              </div>
            </div>
          </div>

          {/* Document Metadata */}
          {document.type === 'TRANSFER' && (
            <div className="grid grid-cols-2 gap-4 text-xs bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-4">
              <div>
                <span className="text-[#64645F]">انبار مبدا (ارسال‌کننده): </span>
                <strong className="text-[#18181B]">
                  {whMap.get(document.voucher.sourceWarehouseId)}
                </strong>
              </div>
              <div>
                <span className="text-[#64645F]">انبار مقصد (تحویل‌گیرنده): </span>
                <strong className="text-[#18181B]">
                  {whMap.get(document.voucher.destinationWarehouseId)}
                </strong>
              </div>
              <div>
                <span className="text-[#64645F]">ثبت‌کننده سند: </span>
                <strong>{document.voucher.createdByName}</strong>
              </div>
              {document.voucher.note && (
                <div>
                  <span className="text-[#64645F]">توضیحات: </span>
                  <span>{document.voucher.note}</span>
                </div>
              )}
            </div>
          )}

          {document.type === 'SALE' && (
            <div className="grid grid-cols-2 gap-3.5 text-xs bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-4">
              <div>
                <span className="text-[#64645F]">نام خریدار / کلینیک: </span>
                <strong className="text-[#18181B]">{document.invoice.customerName}</strong>
              </div>
              <div>
                <span className="text-[#64645F]">انبار ارسال‌کننده: </span>
                <strong className="text-[#18181B]">
                  {whMap.get(document.invoice.sourceWarehouseId)}
                </strong>
              </div>
              {document.invoice.customerPhone && (
                <div>
                  <span className="text-[#64645F]">شماره تماس: </span>
                  <strong dir="ltr" className="font-latin text-[#18181B]">
                    {document.invoice.customerPhone}
                  </strong>
                </div>
              )}
              <div>
                <span className="text-[#64645F]">مهلت پرداخت: </span>
                <strong className="text-[#18181B] tabular-nums">
                  {formatNumber(document.invoice.paymentTermDays ?? 0)} روز
                </strong>
              </div>
              {document.invoice.customerAddress && (
                <div className="col-span-2">
                  <span className="text-[#64645F]">آدرس تحویل: </span>
                  <strong className="text-[#18181B]">{document.invoice.customerAddress}</strong>
                </div>
              )}
              {document.invoice.requestedDeliveryDate && (
                <div>
                  <span className="text-[#64645F]">تاریخ و بازه تحویل درخواستی: </span>
                  <strong className="text-[#18181B]">
                    <span dir="ltr" className="font-latin">
                      {document.invoice.requestedDeliveryDate}
                    </span>
                    {document.invoice.deliveryTimeWindow
                      ? ` (${document.invoice.deliveryTimeWindow})`
                      : ''}
                  </strong>
                </div>
              )}
              {document.invoice.actualDeliveryDate && (
                <div>
                  <span className="text-[#64645F]">تاریخ و ساعت تحویل واقعی: </span>
                  <strong dir="ltr" className="font-latin text-[#047857]">
                    {document.invoice.actualDeliveryDate}
                    {document.invoice.actualDeliveryTime
                      ? ` · ${document.invoice.actualDeliveryTime}`
                      : ''}
                  </strong>
                </div>
              )}
              <div>
                <span className="text-[#64645F]">ثبت‌کننده: </span>
                <strong>{document.invoice.createdByName}</strong>
              </div>
              {document.invoice.note && (
                <div>
                  <span className="text-[#64645F]">توضیحات: </span>
                  <span>{document.invoice.note}</span>
                </div>
              )}
            </div>
          )}

          {document.type === 'PROFIT_LOSS' && pnlSummary && (
            <div className="space-y-4">
              <div className="text-xs text-[#64645F]">
                بازه گزارش:{' '}
                <strong className="font-latin text-[#18181B]" dir="ltr">
                  {document.startDate}
                </strong>{' '}
                تا{' '}
                <strong className="font-latin text-[#18181B]" dir="ltr">
                  {document.endDate}
                </strong>
              </div>
              <div className="grid grid-cols-3 gap-4 text-xs border border-[#E6E4DD] rounded-lg p-4">
                <div>
                  <div className="text-[#64645F]">مجموع درآمد فروش</div>
                  <div className="text-sm font-bold tabular-nums mt-1">
                    {formatToman(pnlSummary.totalRevenue)}
                  </div>
                </div>
                <div>
                  <div className="text-[#64645F]">بهای تمام‌شده</div>
                  <div className="text-sm font-bold tabular-nums mt-1">
                    {formatToman(pnlSummary.totalCost)}
                  </div>
                </div>
                <div>
                  <div className="text-[#64645F]">سود / زیان خالص</div>
                  <div className="text-sm font-bold tabular-nums mt-1">
                    <span dir="ltr" className="inline-block">
                      {pnlSummary.netProfit >= 0 ? '+' : '-'}
                      {formatNumber(Math.abs(Math.round(pnlSummary.netProfit)))}
                    </span>{' '}
                    تومان
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Itemized Table: TRANSFER */}
          {document.type === 'TRANSFER' && (
            <table className="w-full text-right border-collapse border border-[#E6E4DD] text-xs">
              <thead>
                <tr className="bg-[#F8F7F4] border-b border-[#E6E4DD]">
                  <th className="py-2.5 px-3 border-l border-[#E6E4DD] w-12 text-center">ردیف</th>
                  <th className="py-2.5 px-3 border-l border-[#E6E4DD]">نام کالا</th>
                  <th className="py-2.5 px-3 border-l border-[#E6E4DD] text-center">تاریخ انقضا</th>
                  <th className="py-2.5 px-3 border-l border-[#E6E4DD] text-center">تعداد</th>
                  <th className="py-2.5 px-3 text-center">واحد</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E4DD]">
                {document.voucher.items.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="py-2.5 px-3 border-l border-[#E6E4DD] text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 border-l border-[#E6E4DD] font-medium" dir="ltr">
                      {item.productName}
                    </td>
                    <td className="py-2.5 px-3 border-l border-[#E6E4DD] text-center font-latin" dir="ltr">
                      {formatExpiryDisplay(item.expiryDate)}
                    </td>
                    <td className="py-2.5 px-3 border-l border-[#E6E4DD] text-center tabular-nums font-semibold">
                      {formatNumber(item.quantity)}
                    </td>
                    <td className="py-2.5 px-3 text-center">{item.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* Itemized Table: SALE (includes اشانتیون column, hides ALL prices from BRANCH_USER) */}
          {document.type === 'SALE' && (
            <>
              <table className="w-full text-right border-collapse border border-[#E6E4DD] text-xs">
                <thead>
                  <tr className="bg-[#F8F7F4] border-b border-[#E6E4DD]">
                    <th className="py-2.5 px-3 border-l border-[#E6E4DD] w-12 text-center">ردیف</th>
                    <th className="py-2.5 px-3 border-l border-[#E6E4DD]">نام کالا</th>
                    <th className="py-2.5 px-3 border-l border-[#E6E4DD] text-center">تاریخ انقضا</th>
                    <th className="py-2.5 px-3 border-l border-[#E6E4DD] text-center">تعداد</th>
                    <th className="py-2.5 px-3 border-l border-[#E6E4DD] text-center">اشانتیون</th>
                    <th className="py-2.5 px-3 border-l border-[#E6E4DD] text-center">واحد</th>
                    {/* Strictly omit prices from DOM when printed by BRANCH_USER */}
                    {isAdmin && (
                      <>
                        <th className="py-2.5 px-3 border-l border-[#E6E4DD] text-center">
                          قیمت واحد
                        </th>
                        <th className="py-2.5 px-3 text-center">جمع کل</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E4DD]">
                  {document.invoice.items.map((item, idx) => {
                    const bonusQty = item.bonusQty ?? 0;
                    return (
                      <tr key={item.id}>
                        <td className="py-2.5 px-3 border-l border-[#E6E4DD] text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 border-l border-[#E6E4DD] font-medium" dir="ltr">
                          {item.productName}
                        </td>
                        <td className="py-2.5 px-3 border-l border-[#E6E4DD] text-center font-latin" dir="ltr">
                          {formatExpiryDisplay(item.expiryDate)}
                        </td>
                        <td className="py-2.5 px-3 border-l border-[#E6E4DD] text-center tabular-nums font-semibold">
                          {formatNumber(item.quantity)}
                        </td>
                        <td className="py-2.5 px-3 border-l border-[#E6E4DD] text-center tabular-nums">
                          {bonusQty > 0 ? (
                            <span className="font-semibold text-[#047857]">
                              {formatNumber(bonusQty)} (بدون قیمت)
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2.5 px-3 border-l border-[#E6E4DD] text-center">
                          {item.unit}
                        </td>
                        {isAdmin && (
                          <>
                            <td className="py-2.5 px-3 border-l border-[#E6E4DD] text-center tabular-nums">
                              {item.salePrice !== null
                                ? formatToman(item.salePrice)
                                : 'در انتظار ثبت قیمت'}
                            </td>
                            <td className="py-2.5 px-3 text-center tabular-nums font-semibold">
                              {item.salePrice !== null
                                ? formatToman(item.salePrice * item.quantity)
                                : '—'}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {isAdmin && (
                <div className="flex justify-end text-xs">
                  <div className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-5 py-3 tabular-nums">
                    <span className="text-[#64645F] ml-2">مبلغ قابل پرداخت (اشانتیون رایگان):</span>
                    <strong className="text-sm text-[#0F3D3E]">
                      {formatToman(
                        document.invoice.items.reduce(
                          (sum, it) =>
                            sum + (it.salePrice !== null ? it.salePrice * it.quantity : 0),
                          0,
                        ),
                      )}
                    </strong>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Itemized Table: PROFIT_LOSS */}
          {document.type === 'PROFIT_LOSS' && pnlSummary && isAdmin && (
            <table className="w-full text-right border-collapse border border-[#E6E4DD] text-xs">
              <thead>
                <tr className="bg-[#F8F7F4] border-b border-[#E6E4DD]">
                  <th className="py-2.5 px-3 border-l border-[#E6E4DD]">سند / تاریخ</th>
                  <th className="py-2.5 px-3 border-l border-[#E6E4DD]">مشتری / انبار</th>
                  <th className="py-2.5 px-3 border-l border-[#E6E4DD]">کالا</th>
                  <th className="py-2.5 px-3 border-l border-[#E6E4DD] text-center">تعداد</th>
                  <th className="py-2.5 px-3 border-l border-[#E6E4DD]">بهای خرید</th>
                  <th className="py-2.5 px-3 border-l border-[#E6E4DD]">قیمت فروش</th>
                  <th className="py-2.5 px-3">سود / زیان</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E4DD]">
                {pnlSummary.rows.map((r) => {
                  const isReturn = r.rowType === 'RETURN';
                  return (
                    <tr key={r.rowKey} className={isReturn ? 'bg-[#FEF2F2]/60' : ''}>
                      <td className="py-2 px-3 border-l border-[#E6E4DD]">
                        {isReturn ? (
                          <div>
                            <div className="font-semibold text-[#DC2626]">عودت از خریدار</div>
                            <div className="font-latin" dir="ltr">
                              {r.returnDocumentNumber} ({r.date})
                            </div>
                            <div className="text-[10px] text-[#64645F]">
                              مرجع: <span dir="ltr" className="font-latin">{r.documentNumber}</span>
                            </div>
                          </div>
                        ) : (
                          <span className="font-latin" dir="ltr">
                            {r.documentNumber} ({r.date})
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 border-l border-[#E6E4DD]">
                        <div>
                          {r.customerName} · {r.warehouseName}
                        </div>
                        {isReturn && r.returnReason && (
                          <div className="text-[10px] text-[#B45309]">دلیل: {r.returnReason}</div>
                        )}
                      </td>
                      <td className="py-2 px-3 border-l border-[#E6E4DD]" dir="ltr">
                        {r.productName}
                      </td>
                      <td className="py-2 px-3 border-l border-[#E6E4DD] text-center tabular-nums">
                        {isReturn ? (
                          <span dir="ltr" className="inline-block font-semibold text-[#DC2626]">
                            -{formatNumber(Math.abs(r.quantity))}
                          </span>
                        ) : (
                          <div>
                            <div>{formatNumber(r.quantity)}</div>
                            {r.bonusQty > 0 && (
                              <div className="text-[10px] text-[#047857]">
                                + {formatNumber(r.bonusQty)} اشانتیون
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 border-l border-[#E6E4DD] tabular-nums">
                        {formatToman(r.unitPurchasePrice)}
                      </td>
                      <td className="py-2 px-3 border-l border-[#E6E4DD] tabular-nums">
                        {r.salePrice === null
                          ? isReturn
                            ? 'فروش قیمت‌گذاری‌نشده'
                            : r.isPendingPrice
                              ? 'در انتظار ثبت قیمت فروش'
                              : 'عودت کامل'
                          : formatToman(r.salePrice)}
                      </td>
                      <td className="py-2 px-3 tabular-nums font-semibold">
                        {r.netProfit === null ? (
                          '—'
                        ) : (
                          <span className="inline-flex items-baseline gap-1">
                            <span dir="ltr" className="inline-block">
                              {r.netProfit >= 0 ? '+' : '-'}
                              {formatNumber(Math.abs(Math.round(r.netProfit)))}
                            </span>
                            <span>تومان</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {/* Mandatory Signature Blocks */}
          <div className="grid grid-cols-2 gap-8 pt-10 mt-6 border-t border-[#E6E4DD] text-xs">
            <div className="space-y-12">
              <div className="font-semibold text-[#18181B]">امضای تحویل‌دهنده</div>
              <div className="border-t border-dashed border-[#64645F]/50 pt-2 text-[#64645F]">
                نام و مهر انبار مبدا
              </div>
            </div>
            <div className="space-y-12">
              <div className="font-semibold text-[#18181B]">امضای تحویل‌گیرنده</div>
              <div className="border-t border-dashed border-[#64645F]/50 pt-2 text-[#64645F]">
                {document.type === 'SALE' ? 'نام و امضای مشتری' : 'نام و مهر انبار مقصد'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
