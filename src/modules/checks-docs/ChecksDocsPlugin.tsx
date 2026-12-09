import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  Send,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  formatNumber,
  formatToman,
  getTodayIsoDate,
} from '../../core/domainLogic';
import type { CheckDocType, GlobalPluginComponentProps } from '../../core/types';

/**
 * Checks & Documents Cartable Module ("کارتابل چک و اسناد"):
 * Accessible to ALL roles (ADMIN, BRANCH_USER, MARKETER).
 * Two-section interface:
 * 1) ثبت و ارسال چک / سند جدید
 * 2) اسناد ارسالی من (tracks status: در انتظار وصول -> وصول شده once Admin confirms)
 */
export const ChecksDocsPlugin: React.FC<GlobalPluginComponentProps> = ({
  currentUser,
}) => {
  const { state, submitCheckDoc } = useApp();

  const [docType, setDocType] = useState<CheckDocType>('CHECK');
  const [description, setDescription] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [docDate, setDocDate] = useState('');
  const [amount, setAmount] = useState('');
  const [destinationWarehouseId, setDestinationWarehouseId] = useState(
    state.warehouses[0]?.id ?? '',
  );
  const [sentDate, setSentDate] = useState(getTodayIsoDate());
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const whMap = useMemo(
    () => new Map(state.warehouses.map((w) => [w.id, w.name])),
    [state.warehouses],
  );

  const mySentDocs = useMemo(
    () =>
      state.checksDocs.filter((d) => d.senderUserId === currentUser.id),
    [state.checksDocs, currentUser.id],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!description.trim()) {
      setFeedback({ type: 'error', text: 'لطفاً شرح چک یا سند را وارد کنید.' });
      return;
    }
    if (!destinationWarehouseId) {
      setFeedback({ type: 'error', text: 'لطفاً محل ارسال را انتخاب کنید.' });
      return;
    }
    if (!sentDate.trim()) {
      setFeedback({ type: 'error', text: 'لطفاً تاریخ ارسال را مشخص کنید.' });
      return;
    }

    let parsedAmount: number | null = null;
    if (amount.trim() !== '') {
      const num = Number(amount);
      if (!Number.isFinite(num) || num < 0) {
        setFeedback({ type: 'error', text: 'مبلغ وارد شده نامعتبر است.' });
        return;
      }
      parsedAmount = num;
    }

    const res = submitCheckDoc({
      type: docType,
      description,
      documentNumber,
      docDate,
      amount: parsedAmount,
      destinationWarehouseId,
      sentDate,
    });

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error ?? 'خطا در ارسال چک / سند.',
      });
      return;
    }

    setFeedback({
      type: 'success',
      text: `${docType === 'CHECK' ? 'چک' : 'سند'} با موفقیت ثبت و به کارتابل مدیریت (و ${whMap.get(destinationWarehouseId) ?? 'انبار مقصد'}) ارسال شد.`,
    });
    setDescription('');
    setDocumentNumber('');
    setDocDate('');
    setAmount('');
    setSentDate(getTodayIsoDate());
  };

  return (
    <main className="no-print max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-[#E6E4DD]">
        <div className="text-xs text-[#64645F]">مالی و اسناد تجاری</div>
        <h1 className="text-xl font-bold text-[#18181B] mt-0.5">
          کارتابل چک و اسناد
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Section 1: New Check / Document Form */}
        <section className="lg:col-span-5 bg-white border border-[#E6E4DD] rounded-xl p-5 sm:p-6">
          <div className="flex items-center gap-2 pb-4 mb-5 border-b border-[#E6E4DD]">
            <FileCheck2 className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#18181B]">
              ثبت و ارسال چک / سند جدید
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Type Toggle */}
            <div>
              <span className="block text-xs font-semibold text-[#18181B] mb-1.5">
                نوع مدرک
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDocType('CHECK')}
                  className={`py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    docType === 'CHECK'
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                      : 'bg-[#F8F7F4] border-[#E6E4DD] text-[#18181B] hover:border-[#1D4ED8]'
                  }`}
                >
                  چک
                </button>
                <button
                  type="button"
                  onClick={() => setDocType('DOCUMENT')}
                  className={`py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    docType === 'DOCUMENT'
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                      : 'bg-[#F8F7F4] border-[#E6E4DD] text-[#18181B] hover:border-[#1D4ED8]'
                  }`}
                >
                  سند
                </button>
              </div>
            </div>

            {/* Description (Required) */}
            <div>
              <label
                htmlFor="chk-description"
                className="block text-xs font-semibold text-[#18181B] mb-1"
              >
                شرح سند <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                id="chk-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="مثلاً: چک صیادی کلینیک سپهر بابت فاکتور فروش..."
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            {/* Optional Document Number & Document Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="chk-number"
                  className="block text-xs font-medium text-[#18181B] mb-1"
                >
                  شماره سند (اختیاری)
                </label>
                <input
                  id="chk-number"
                  type="text"
                  dir="ltr"
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  placeholder="مثلاً 4581209"
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-xs font-latin text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="chk-doc-date"
                  className="block text-xs font-medium text-[#18181B] mb-1"
                >
                  تاریخ سند (اختیاری)
                </label>
                <input
                  id="chk-doc-date"
                  type="date"
                  dir="ltr"
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-xs font-latin text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>
            </div>

            {/* Optional Amount */}
            <div>
              <label
                htmlFor="chk-amount"
                className="block text-xs font-medium text-[#18181B] mb-1"
              >
                مبلغ سند (تومان — اختیاری)
              </label>
              <input
                id="chk-amount"
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="مثلاً 36000000"
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-xs tabular-nums focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            {/* Destination Warehouse & Sent Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="chk-destination"
                  className="block text-xs font-semibold text-[#18181B] mb-1"
                >
                  محل ارسال <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  id="chk-destination"
                  value={destinationWarehouseId}
                  onChange={(e) => setDestinationWarehouseId(e.target.value)}
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                >
                  {state.warehouses.map((wh) => (
                    <option key={wh.id} value={wh.id}>
                      {wh.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="chk-sent-date"
                  className="block text-xs font-semibold text-[#18181B] mb-1"
                >
                  تاریخ ارسال <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="chk-sent-date"
                  type="date"
                  dir="ltr"
                  value={sentDate}
                  onChange={(e) => setSentDate(e.target.value)}
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-xs font-latin text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>
            </div>

            {feedback && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`rounded-lg px-3.5 py-2.5 text-xs border ${
                  feedback.type === 'error'
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                    : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>ارسال</span>
            </button>
          </form>
        </section>

        {/* Section 2: My Sent Documents Tracking Table */}
        <section className="lg:col-span-7 bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E6E4DD] flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#18181B]">اسناد ارسالی من</h2>
            <span className="text-xs text-[#64645F] tabular-nums">
              {formatNumber(mySentDocs.length)} مورد
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-[#E6E4DD] bg-[#F8F7F4] text-xs font-semibold text-[#64645F]">
                  <th className="py-3 px-4 whitespace-nowrap">نوع / شماره</th>
                  <th className="py-3 px-4">شرح سند</th>
                  <th className="py-3 px-3 whitespace-nowrap">مبلغ</th>
                  <th className="py-3 px-3 whitespace-nowrap">محل ارسال</th>
                  <th className="py-3 px-3 whitespace-nowrap">تاریخ ارسال</th>
                  <th className="py-3 px-4 whitespace-nowrap">وضعیت وصول</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E4DD] text-xs">
                {mySentDocs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#64645F]">
                      هنوز چک یا سندی ارسال نکرده‌اید.
                    </td>
                  </tr>
                ) : (
                  mySentDocs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-[#F8F7F4]/60">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-[#18181B]">
                          {doc.type === 'CHECK' ? 'چک' : 'سند'}
                        </div>
                        {doc.documentNumber && (
                          <div dir="ltr" className="font-latin text-[11px] text-[#64645F]">
                            {doc.documentNumber}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="text-[#18181B] font-medium">
                          {doc.description}
                        </div>
                        {doc.docDate && (
                          <div className="text-[11px] text-[#64645F] mt-0.5">
                            تاریخ سند:{' '}
                            <span dir="ltr" className="font-latin">
                              {doc.docDate}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                        {doc.amount !== null && doc.amount !== undefined
                          ? formatToman(doc.amount)
                          : '—'}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-[#18181B]">
                        {whMap.get(doc.destinationWarehouseId) ?? '—'}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap font-latin text-[#64645F]" dir="ltr">
                        {doc.sentDate}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {doc.status === 'RECEIVED' ? (
                          <div className="inline-flex flex-col gap-0.5">
                            <span className="inline-flex items-center gap-1 text-[#047857] font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>وصول شده</span>
                            </span>
                            {doc.receivedAt && (
                              <span
                                dir="ltr"
                                className="font-latin text-[10px] text-[#64645F]"
                              >
                                {doc.receivedAt}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>در انتظار وصول</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
};
