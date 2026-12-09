import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Clock, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatNumber, formatToman } from '../core/domainLogic';
import type { PluginComponentProps } from '../core/types';

type CartableTab = 'PENDING' | 'COMPLETED';

export const CartablePlugin: React.FC<PluginComponentProps> = ({
  activeWarehouse,
  currentUser,
  onOpenPrint,
}) => {
  const { state, confirmTransferItemAction, confirmSaleDeliveryAction } = useApp();
  const isAdmin = currentUser.role === 'ADMIN';
  const [tab, setTab] = useState<CartableTab>('PENDING');
  const [actionError, setActionError] = useState<string | null>(null);

  const whNameMap = useMemo(
    () => new Map(state.warehouses.map((w) => [w.id, w.name])),
    [state.warehouses],
  );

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

  return (
    <div className="space-y-6">
      {/* Segmented filter header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-[#E6E4DD] rounded-xl p-4">
        <div>
          <h2 className="text-base font-bold text-[#18181B]">
            کارتابل عملیات {activeWarehouse.name}
          </h2>
          <p className="text-xs text-[#64645F] mt-0.5">
            تایید وصول حواله‌های وارده و تایید تحویل فاکتورهای فروش به مشتری به صورت ردیف به ردیف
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

      {/* Section 2: Sales Invoices Pending Delivery */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-[#18181B]">
          ۲. فاکتورهای فروش ({formatNumber(outgoingSales.length)})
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

      {/* Section 3: Outgoing Pending Transfers (Read-Only Visibility for Source Warehouse) */}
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
