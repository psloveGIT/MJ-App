import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Inbox,
  Send,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  formatNumber,
  formatToman,
  getPendingRejectedOrdersForUser,
} from '../../core/domainLogic';
import {
  DELIVERY_TIME_WINDOWS,
  type CustomerOrder,
  type GlobalPluginComponentProps,
} from '../../core/types';

interface OrderEditState {
  paymentTermDays: string;
  requestedDeliveryDate: string;
  deliveryTimeWindow: string;
  items: Record<
    string,
    {
      requestedQty: string;
      bonusQty: string;
      unitSalePrice: string;
    }
  >;
}

/**
 * Marketer Cartable Plugin ("کارتابل بازاریاب"):
 * Displays all rejected orders/items with Admin's exact "دلیل رد درخواست".
 * Strictly blind-inventory (zero warehouse stock, expiry dates, or purchase prices).
 * Actions per rejected order:
 * 1) "حذف" (Delete cleanly)
 * 2) "اصلاح و ارسال مجدد" (Edit price, qty, bonus, delivery date/window, payment term and resubmit to Admin Cartable)
 */
export const MarketerCartablePlugin: React.FC<GlobalPluginComponentProps> = ({
  currentUser,
}) => {
  const { state, deleteRejectedOrderAction, resubmitRejectedOrderAction } = useApp();

  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<OrderEditState | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  if (currentUser.role !== 'MARKETER' && currentUser.role !== 'ADMIN') {
    return (
      <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-center text-sm text-[#DC2626]">
        دسترسی به کارتابل بازاریاب فقط برای بازاریاب و مدیر کل مجاز است.
      </div>
    );
  }

  const rejectedOrders = useMemo(
    () => getPendingRejectedOrdersForUser(state, currentUser),
    [state, currentUser],
  );

  const startEditing = (order: CustomerOrder) => {
    setFeedback(null);
    const rejectedItems = order.items.filter(
      (it) => it.status === 'REJECTED' && !it.marketerResolved,
    );
    const itemsMap: OrderEditState['items'] = {};
    for (const it of rejectedItems) {
      itemsMap[it.id] = {
        requestedQty: String(it.requestedQty),
        bonusQty: String(it.bonusQty ?? 0),
        unitSalePrice: String(it.unitSalePrice ?? ''),
      };
    }
    setEditingOrderId(order.id);
    setEditDraft({
      paymentTermDays: String(order.paymentTermDays ?? 0),
      requestedDeliveryDate: order.requestedDeliveryDate,
      deliveryTimeWindow: order.deliveryTimeWindow,
      items: itemsMap,
    });
  };

  const handleDelete = (order: CustomerOrder) => {
    setFeedback(null);
    const res = deleteRejectedOrderAction(order.id);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error ?? 'خطا در حذف سفارش.' });
      return;
    }
    if (editingOrderId === order.id) {
      setEditingOrderId(null);
      setEditDraft(null);
    }
    setFeedback({
      type: 'success',
      text: `سفارش ردشده ${order.orderNumber} با موفقیت از کارتابل حذف شد.`,
    });
  };

  const handleResubmit = (order: CustomerOrder) => {
    if (!editDraft) return;
    setFeedback(null);

    const termDays = Number(editDraft.paymentTermDays);
    if (!Number.isInteger(termDays) || termDays < 0) {
      setFeedback({
        type: 'error',
        text: 'مهلت پرداخت (به روز) باید عدد صحیح غیرمنفی باشد.',
      });
      return;
    }

    const editedItems = Object.entries(editDraft.items).map(([itemId, vals]) => ({
      itemId,
      requestedQty: Number(vals.requestedQty),
      bonusQty: vals.bonusQty.trim() === '' ? 0 : Number(vals.bonusQty),
      unitSalePrice: Number(vals.unitSalePrice),
    }));

    const res = resubmitRejectedOrderAction({
      orderId: order.id,
      paymentTermDays: termDays,
      requestedDeliveryDate: editDraft.requestedDeliveryDate,
      deliveryTimeWindow: editDraft.deliveryTimeWindow,
      items: editedItems,
    });

    if (!res.ok || !res.order) {
      setFeedback({
        type: 'error',
        text: res.error ?? 'خطا در اصلاح و ارسال مجدد سفارش.',
      });
      return;
    }

    setEditingOrderId(null);
    setEditDraft(null);
    setFeedback({
      type: 'success',
      text: `سفارش ${res.order.orderNumber} پس از اصلاح با موفقیت جهت بررسی مجدد به کارتابل مدیریت ارسال شد.`,
    });
  };

  return (
    <main className="no-print max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="pb-4 border-b border-[#E6E4DD] flex items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#64645F]">فروش و بازاریابی</div>
          <h1 className="text-xl font-bold text-[#18181B] mt-0.5">
            کارتابل بازاریاب
          </h1>
        </div>
        <span className="text-xs text-[#64645F] tabular-nums">
          {formatNumber(rejectedOrders.length)} سفارش ردشده در انتظار اصلاح یا حذف
        </span>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-3 text-xs flex items-center gap-2 border ${
            feedback.type === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
              : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {rejectedOrders.length === 0 ? (
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-12 text-center space-y-2">
          <Inbox className="w-10 h-10 text-[#9CA3AF] mx-auto" aria-hidden="true" />
          <div className="text-sm font-semibold text-[#18181B]">
            سفارش ردشده‌ای در کارتابل شما وجود ندارد
          </div>
          <p className="text-xs text-[#64645F]">
            در صورتی که مدیریت قلمی از سفارش‌های شما را رد کند، همراه با دلیل رد در این بخش نمایش داده می‌شود.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {rejectedOrders.map((order) => {
            const rejectedItems = order.items.filter(
              (it) => it.status === 'REJECTED' && !it.marketerResolved,
            );
            const isEditing = editingOrderId === order.id && editDraft !== null;

            return (
              <section
                key={order.id}
                className="bg-white border-2 border-[#FECACA] rounded-xl overflow-hidden shadow-xs"
              >
                <div className="px-5 py-4 bg-[#FEF2F2] border-b border-[#FECACA] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span
                      dir="ltr"
                      className="font-latin font-bold text-sm text-[#18181B]"
                    >
                      {order.orderNumber}
                    </span>
                    <span className="text-[#FECACA]">|</span>
                    <span className="text-[#64645F]">
                      خریدار: <strong className="text-[#18181B]">{order.customerName}</strong>
                    </span>
                    <span className="text-[#64645F]">·</span>
                    <span className="text-[#64645F]">
                      مهلت پرداخت:{' '}
                      <strong className="text-[#18181B]">
                        {formatNumber(order.paymentTermDays)} روز
                      </strong>
                    </span>
                    <span className="text-[#64645F]">·</span>
                    <span className="text-[#64645F]">
                      تحویل:{' '}
                      <strong dir="ltr" className="font-latin text-[#18181B]">
                        {order.requestedDeliveryDate}
                      </strong>{' '}
                      ({order.deliveryTimeWindow})
                    </span>
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEditing(order)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>اصلاح و ارسال مجدد</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(order)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#DC2626] bg-white hover:bg-[#FEF2F2] border border-[#FECACA] rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>حذف</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Rejected Items & Admin Rejection Reasons */}
                <div className="divide-y divide-[#E6E4DD]">
                  {rejectedItems.map((item) => {
                    const draftItem = isEditing ? editDraft.items[item.id] : null;
                    return (
                      <div key={item.id} className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-3 text-sm">
                            <span dir="ltr" className="font-bold text-[#18181B]">
                              {item.productName}
                            </span>
                            <span className="text-xs text-[#64645F] tabular-nums">
                              تعداد:{' '}
                              <strong className="text-[#18181B]">
                                {formatNumber(item.requestedQty)}
                              </strong>
                            </span>
                            {item.bonusQty > 0 && (
                              <span className="text-xs text-[#1D4ED8] tabular-nums">
                                اشانتیون:{' '}
                                <strong>{formatNumber(item.bonusQty)}</strong>
                              </span>
                            )}
                            <span className="text-xs text-[#64645F] tabular-nums">
                              قیمت واحد:{' '}
                              <strong className="text-[#18181B]">
                                {formatToman(item.unitSalePrice)}
                              </strong>
                            </span>
                          </div>
                        </div>

                        {/* Highlighted Admin Rejection Reason */}
                        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5 text-xs text-[#DC2626] flex items-start gap-2">
                          <AlertCircle
                            className="w-4 h-4 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div>
                            <span className="font-bold">دلیل رد درخواست: </span>
                            <span>{item.rejectionReason || 'بدون توضیح'}</span>
                          </div>
                        </div>

                        {/* Inline Edit Fields for this item */}
                        {isEditing && draftItem && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-3.5">
                            <div>
                              <label
                                htmlFor={`resub-qty-${item.id}`}
                                className="block text-[11px] font-medium text-[#18181B] mb-1"
                              >
                                تعداد جدید
                              </label>
                              <input
                                id={`resub-qty-${item.id}`}
                                type="number"
                                min={1}
                                value={draftItem.requestedQty}
                                onChange={(e) =>
                                  setEditDraft((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          items: {
                                            ...prev.items,
                                            [item.id]: {
                                              ...prev.items[item.id],
                                              requestedQty: e.target.value,
                                            },
                                          },
                                        }
                                      : prev,
                                  )
                                }
                                className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-1.5 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`resub-bonus-${item.id}`}
                                className="block text-[11px] font-medium text-[#18181B] mb-1"
                              >
                                اشانتیون جدید
                              </label>
                              <input
                                id={`resub-bonus-${item.id}`}
                                type="number"
                                min={0}
                                value={draftItem.bonusQty}
                                onChange={(e) =>
                                  setEditDraft((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          items: {
                                            ...prev.items,
                                            [item.id]: {
                                              ...prev.items[item.id],
                                              bonusQty: e.target.value,
                                            },
                                          },
                                        }
                                      : prev,
                                  )
                                }
                                className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-1.5 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`resub-price-${item.id}`}
                                className="block text-[11px] font-medium text-[#18181B] mb-1"
                              >
                                قیمت فروش واحد جدید (تومان)
                              </label>
                              <input
                                id={`resub-price-${item.id}`}
                                type="number"
                                min={1}
                                value={draftItem.unitSalePrice}
                                onChange={(e) =>
                                  setEditDraft((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          items: {
                                            ...prev.items,
                                            [item.id]: {
                                              ...prev.items[item.id],
                                              unitSalePrice: e.target.value,
                                            },
                                          },
                                        }
                                      : prev,
                                  )
                                }
                                className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-1.5 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Order-level Terms Editing & Resubmit Actions */}
                {isEditing && editDraft && (
                  <div className="p-5 bg-[#EFF6FF]/40 border-t border-[#E6E4DD] space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label
                          htmlFor={`resub-term-${order.id}`}
                          className="block text-[11px] font-medium text-[#18181B] mb-1"
                        >
                          مهلت پرداخت (به روز)
                        </label>
                        <input
                          id={`resub-term-${order.id}`}
                          type="number"
                          min={0}
                          value={editDraft.paymentTermDays}
                          onChange={(e) =>
                            setEditDraft((prev) =>
                              prev ? { ...prev, paymentTermDays: e.target.value } : prev,
                            )
                          }
                          className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-1.5 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`resub-date-${order.id}`}
                          className="block text-[11px] font-medium text-[#18181B] mb-1"
                        >
                          تاریخ تحویل محصول
                        </label>
                        <input
                          id={`resub-date-${order.id}`}
                          type="date"
                          dir="ltr"
                          value={editDraft.requestedDeliveryDate}
                          onChange={(e) =>
                            setEditDraft((prev) =>
                              prev
                                ? { ...prev, requestedDeliveryDate: e.target.value }
                                : prev,
                            )
                          }
                          className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-1.5 text-xs font-latin text-left focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`resub-window-${order.id}`}
                          className="block text-[11px] font-medium text-[#18181B] mb-1"
                        >
                          بازه زمانی تحویل
                        </label>
                        <input
                          id={`resub-window-${order.id}`}
                          list={`windows-${order.id}`}
                          type="text"
                          value={editDraft.deliveryTimeWindow}
                          onChange={(e) =>
                            setEditDraft((prev) =>
                              prev
                                ? { ...prev, deliveryTimeWindow: e.target.value }
                                : prev,
                            )
                          }
                          className="w-full bg-white border border-[#E6E4DD] rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#1D4ED8]"
                        />
                        <datalist id={`windows-${order.id}`}>
                          {DELIVERY_TIME_WINDOWS.map((w) => (
                            <option key={w} value={w} />
                          ))}
                        </datalist>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingOrderId(null);
                          setEditDraft(null);
                        }}
                        className="px-4 py-2 text-xs font-medium text-[#64645F] bg-white border border-[#E6E4DD] rounded-lg hover:bg-[#F8F7F4]"
                      >
                        انصراف
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResubmit(order)}
                        className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ثبت اصلاح و ارسال مجدد</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
};
