import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Printer,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { CustomerManageableSelect } from '../../components/ManageableSelect';
import { ShamsiDatePicker } from '../../components/ShamsiDatePicker';
import { useApp } from '../../context/AppContext';
import {
  buildCustomerReports,
  computePaymentOverdueStatus,
  formatNumber,
  formatToman,
  type CustomerAccountStatus,
  type CustomerReportRow,
} from '../../core/domainLogic';
import type { GlobalPluginComponentProps } from '../../core/types';
import { formatShamsiDisplay } from '../../utils/jalali';

/**
 * Customers Report & Account History Plugin ("مشتریان"):
 * ADMIN ONLY — financial/debt/profit data is strictly protected from BRANCH_USER & MARKETER.
 */
export const CustomersPlugin: React.FC<GlobalPluginComponentProps> = ({
  currentUser,
  onOpenPrint,
}) => {
  const { state, addCustomer, updateCustomer, deleteCustomer } = useApp();

  const [nameFilter, setNameFilter] = useState('');
  const [phoneFilter, setPhoneFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CustomerAccountStatus>(
    'ALL',
  );
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  if (currentUser.role !== 'ADMIN') {
    return (
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-center text-sm text-[#DC2626]">
          دسترسی به بخش گزارش مشتریان و اطلاعات مالی فقط برای مدیر کل مجاز است.
        </div>
      </main>
    );
  }

  const whMap = useMemo(
    () => new Map(state.warehouses.map((w) => [w.id, w.name])),
    [state.warehouses],
  );

  const customerMap = useMemo(
    () => new Map(state.customers.map((c) => [c.id, c])),
    [state.customers],
  );

  const allReports = useMemo(
    () =>
      buildCustomerReports(state, {
        warehouseId: warehouseFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
    [state, warehouseFilter, startDate, endDate],
  );

  const filteredReports = useMemo(() => {
    const nq = nameFilter.trim().toLowerCase();
    const pq = phoneFilter.trim().toLowerCase();
    return allReports.filter((row) => {
      const custShortCode =
        customerMap.get(row.customerId)?.shortCode?.toLowerCase() ?? '';
      if (
        nq &&
        !row.name.toLowerCase().includes(nq) &&
        !custShortCode.includes(nq)
      ) {
        return false;
      }
      if (pq && !row.phone.toLowerCase().includes(pq)) return false;
      if (statusFilter !== 'ALL' && row.accountStatus !== statusFilter) return false;
      return true;
    });
  }, [allReports, nameFilter, phoneFilter, statusFilter, customerMap]);

  const selectedCustomer: CustomerReportRow | null = useMemo(() => {
    if (!selectedCustomerId) return null;
    return allReports.find((r) => r.customerId === selectedCustomerId) ?? null;
  }, [allReports, selectedCustomerId]);

  const renderStatusBadge = (row: CustomerReportRow) => {
    if (row.accountStatus === 'DEBTOR') {
      return (
        <div className="inline-flex flex-col items-start gap-0.5">
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]">
            بدهکار
          </span>
          <span className="text-xs font-bold text-[#DC2626] tabular-nums">
            {formatToman(row.netDebtBalance)}
          </span>
        </div>
      );
    }
    if (row.accountStatus === 'CREDITOR') {
      return (
        <div className="inline-flex flex-col items-start gap-0.5">
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
            بستانکار
          </span>
          <span className="text-xs font-bold text-[#1D4ED8] tabular-nums">
            {formatToman(Math.abs(row.netDebtBalance))}
          </span>
        </div>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]">
        تسویه
      </span>
    );
  };

  return (
    <main className="no-print max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header + Quick Customer Directory Management */}
      <div className="pb-4 border-b border-[#E6E4DD] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#64645F]">مدیریت مالی و ارتباط با مشتریان</div>
          <h1 className="text-xl font-bold text-[#18181B] mt-0.5">
            مشتریان ({formatNumber(filteredReports.length)})
          </h1>
        </div>
        <div className="w-full sm:w-[420px]">
          <CustomerManageableSelect
            customers={state.customers}
            selectedCustomerId={selectedCustomerId ?? ''}
            onSelect={(cust) => setSelectedCustomerId(cust?.id ?? null)}
            onAdd={addCustomer}
            onUpdate={updateCustomer}
            onDelete={deleteCustomer}
            placeholder="انتخاب سریع یا مدیریت خریداران..."
          />
        </div>
      </div>

      {/* Multi-Column Filter Bar (100% Shamsi Date Pickers) */}
      <section className="bg-white border border-[#E6E4DD] rounded-xl p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5">
          <div>
            <label
              htmlFor="cust-filter-name"
              className="block text-[11px] font-semibold text-[#18181B] mb-1"
            >
              نام یا کد اختصاری خریدار
            </label>
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#64645F] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="cust-filter-name"
                type="search"
                value={nameFilter}
                onChange={(e) => setNameFilter(e.target.value)}
                placeholder="جستجوی نام یا کد..."
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg pr-8 pl-2.5 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cust-filter-phone"
              className="block text-[11px] font-semibold text-[#18181B] mb-1"
            >
              شماره تلفن
            </label>
            <input
              id="cust-filter-phone"
              type="search"
              dir="ltr"
              value={phoneFilter}
              onChange={(e) => setPhoneFilter(e.target.value)}
              placeholder="0912..."
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-2.5 py-2 text-xs font-latin text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="cust-filter-status"
              className="block text-[11px] font-semibold text-[#18181B] mb-1"
            >
              وضعیت حساب
            </label>
            <select
              id="cust-filter-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | CustomerAccountStatus)
              }
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
            >
              <option value="ALL">همه</option>
              <option value="DEBTOR">بدهکار</option>
              <option value="SETTLED">تسویه</option>
              <option value="CREDITOR">بستانکار</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="cust-filter-wh"
              className="block text-[11px] font-semibold text-[#18181B] mb-1"
            >
              انبار ارسال‌کننده
            </label>
            <select
              id="cust-filter-wh"
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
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
              htmlFor="cust-filter-start"
              className="block text-[11px] font-semibold text-[#18181B] mb-1"
            >
              از تاریخ (شمسی)
            </label>
            <ShamsiDatePicker
              id="cust-filter-start"
              value={startDate}
              onChange={setStartDate}
              placeholder="همه تاریخ‌ها"
              allowClear
              compact
            />
          </div>

          <div>
            <label
              htmlFor="cust-filter-end"
              className="block text-[11px] font-semibold text-[#18181B] mb-1"
            >
              تا تاریخ (شمسی)
            </label>
            <ShamsiDatePicker
              id="cust-filter-end"
              value={endDate}
              onChange={setEndDate}
              placeholder="همه تاریخ‌ها"
              allowClear
              compact
            />
          </div>
        </div>
      </section>

      {/* Comprehensive Customer Report Table */}
      <section className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-[#E6E4DD] bg-[#F8F7F4] text-xs font-semibold text-[#64645F]">
                <th className="py-3.5 px-4 whitespace-nowrap">
                  نام خریدار، کد، تلفن و آدرس
                </th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">
                  فاکتور صادره
                </th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">
                  تحویل‌شده
                </th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">
                  عودت‌شده
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">
                  وضعیت بدهکاری / بستانکاری
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">سود / زیان کل</th>
                <th className="py-3.5 px-4 text-left whitespace-nowrap">جزئیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E4DD] text-sm">
              {filteredReports.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-xs text-[#64645F]">
                    <Users
                      className="w-8 h-8 text-[#9CA3AF] mx-auto mb-2"
                      aria-hidden="true"
                    />
                    مشتری‌ای با فیلترهای انتخاب‌شده یافت نشد. از دکمه «افزودن خریدار جدید» در بالا یا بخش «ثبت سفارش» اقدام کنید.
                  </td>
                </tr>
              ) : (
                filteredReports.map((row) => {
                  const isSelected = selectedCustomerId === row.customerId;
                  const shortCode = customerMap.get(row.customerId)?.shortCode;
                  return (
                    <tr
                      key={row.customerId}
                      className={`transition-colors ${
                        isSelected ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F8F7F4]/70'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#18181B]">{row.name}</span>
                          {shortCode && (
                            <span
                              dir="ltr"
                              className="font-latin text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8]"
                            >
                              {shortCode}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64645F] mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" aria-hidden="true" />
                            <span dir="ltr" className="font-latin">
                              {row.phone}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            <span>{row.address}</span>
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-center tabular-nums font-semibold text-[#18181B]">
                        {formatNumber(row.issuedInvoicesCount)}
                      </td>

                      <td className="py-3.5 px-3 text-center tabular-nums font-semibold text-[#047857]">
                        {formatNumber(row.deliveredInvoicesCount)}
                      </td>

                      <td className="py-3.5 px-3 text-center tabular-nums text-xs">
                        {row.returnedDocsCount > 0 ? (
                          <span className="text-[#DC2626] font-semibold">
                            {formatNumber(row.returnedDocsCount)} سند (
                            {formatNumber(row.returnedUnitsCount)} عدد)
                          </span>
                        ) : (
                          <span className="text-[#64645F]">0</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {renderStatusBadge(row)}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums text-xs font-bold">
                        <span
                          className={`inline-flex items-baseline gap-1 ${
                            row.totalNetProfit >= 0
                              ? 'text-[#047857]'
                              : 'text-[#DC2626]'
                          }`}
                        >
                          <span dir="ltr" className="inline-block">
                            {row.totalNetProfit >= 0 ? '+' : '-'}
                            {formatNumber(Math.abs(Math.round(row.totalNetProfit)))}
                          </span>
                          <span>تومان</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-left whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedCustomerId(isSelected ? null : row.customerId)
                          }
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                            isSelected
                              ? 'bg-[#1D4ED8] text-white'
                              : 'text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE]'
                          }`}
                        >
                          {isSelected ? 'بستن تاریخچه' : 'مشاهده تاریخچه'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Customer Detail Panel */}
      {selectedCustomer && (
        <section className="bg-white border-2 border-[#1D4ED8]/25 rounded-xl overflow-hidden shadow-xs space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E6E4DD]">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#18181B]">
                  پرونده و تاریخچه خرید و عودت: {selectedCustomer.name}
                </h2>
                {customerMap.get(selectedCustomer.customerId)?.shortCode && (
                  <span
                    dir="ltr"
                    className="font-latin text-xs font-bold px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8]"
                  >
                    {customerMap.get(selectedCustomer.customerId)?.shortCode}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#64645F] mt-1">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                  <span dir="ltr" className="font-latin">
                    {selectedCustomer.phone}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                  <span>{selectedCustomer.address}</span>
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCustomerId(null)}
              aria-label="بستن جزئیات مشتری"
              className="p-1.5 text-[#64645F] hover:text-[#18181B] rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-3.5">
              <div className="text-[11px] text-[#64645F]">فاکتور صادره</div>
              <div className="text-lg font-bold text-[#18181B] tabular-nums mt-1">
                {formatNumber(selectedCustomer.issuedInvoicesCount)}
              </div>
            </div>
            <div className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-3.5">
              <div className="text-[11px] text-[#64645F]">فاکتور تحویل‌شده</div>
              <div className="text-lg font-bold text-[#047857] tabular-nums mt-1">
                {formatNumber(selectedCustomer.deliveredInvoicesCount)}
              </div>
            </div>
            <div className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-3.5">
              <div className="text-[11px] text-[#64645F]">عودت‌شده</div>
              <div className="text-lg font-bold text-[#DC2626] tabular-nums mt-1">
                {formatNumber(selectedCustomer.returnedDocsCount)} سند
              </div>
            </div>
            <div className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-3.5">
              <div className="text-[11px] text-[#64645F]">وضعیت حساب</div>
              <div className="mt-1">{renderStatusBadge(selectedCustomer)}</div>
            </div>
            <div className="bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg p-3.5">
              <div className="text-[11px] text-[#64645F]">سود / زیان خالص</div>
              <div
                className={`text-sm font-bold tabular-nums mt-1.5 ${
                  selectedCustomer.totalNetProfit >= 0
                    ? 'text-[#047857]'
                    : 'text-[#DC2626]'
                }`}
              >
                <span dir="ltr" className="inline-block">
                  {selectedCustomer.totalNetProfit >= 0 ? '+' : '-'}
                  {formatNumber(Math.abs(Math.round(selectedCustomer.totalNetProfit)))}
                </span>{' '}
                تومان
              </div>
            </div>
          </div>

          {/* Full Chronological Purchase & Return History */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-[#18181B]">
              تاریخچه فاکتورهای فروش ({formatNumber(selectedCustomer.invoices.length)})
            </h3>

            {selectedCustomer.invoices.length === 0 ? (
              <div className="text-xs text-[#64645F] bg-[#F8F7F4] rounded-lg p-5 text-center">
                هنوز فاکتور فروشی برای این مشتری صادر نشده است.
              </div>
            ) : (
              <div className="space-y-3">
                {selectedCustomer.invoices.map((inv) => {
                  const payStatus = computePaymentOverdueStatus(inv);
                  const invTotal = inv.items.reduce(
                    (s, it) => s + (it.salePrice !== null ? it.quantity * it.salePrice : 0),
                    0,
                  );

                  return (
                    <div
                      key={inv.id}
                      className={`border rounded-xl p-4 text-xs space-y-2.5 ${
                        !inv.cashCollected
                          ? 'bg-[#FEF2F2]/40 border-[#FECACA]'
                          : 'bg-white border-[#E6E4DD]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span dir="ltr" className="font-latin font-bold text-[#18181B]">
                            {inv.documentNumber}
                          </span>
                          <span className="text-[#64645F]">·</span>
                          <span>انبار: {whMap.get(inv.sourceWarehouseId) ?? '—'}</span>
                          <span className="text-[#64645F]">·</span>
                          <span>
                            تحویل واقعی:{' '}
                            {inv.actualDeliveryDate ? (
                              <strong dir="ltr" className="font-latin">
                                {formatShamsiDisplay(inv.actualDeliveryDate)}{' '}
                                {inv.actualDeliveryTime || ''}
                              </strong>
                            ) : (
                              'در انتظار تحویل'
                            )}
                          </span>
                          <span className="text-[#64645F]">·</span>
                          <span>مهلت: {formatNumber(inv.paymentTermDays)} روز</span>
                        </div>

                        <div className="flex items-center gap-2">
                          {inv.cashCollected ? (
                            <span className="inline-flex items-center gap-1 text-[#047857] font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>وصول شده</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#DC2626] font-semibold">
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{payStatus.label}</span>
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenPrint({ type: 'SALE', invoice: inv })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#18181B] bg-white border border-[#E6E4DD] hover:border-[#1D4ED8] hover:text-[#1D4ED8] rounded-md"
                          >
                            <Printer className="w-3 h-3" aria-hidden="true" />
                            <span>چاپ A4</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64645F]">
                        <div className="flex flex-wrap gap-3">
                          {inv.items.map((it) => (
                            <span key={it.id}>
                              <strong dir="ltr" className="text-[#18181B]">
                                {it.productName}
                              </strong>{' '}
                              × {formatNumber(it.quantity)}
                              {it.bonusQty > 0
                                ? ` (+ ${formatNumber(it.bonusQty)} اشانتیون)`
                                : ''}
                              {it.salePrice !== null ? ` @ ${formatToman(it.salePrice)}` : ''}
                            </span>
                          ))}
                        </div>
                        <strong className="text-xs text-[#18181B] tabular-nums">
                          جمع: {formatToman(invTotal)}
                        </strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedCustomer.returns.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <h3 className="text-xs font-bold text-[#DC2626] inline-flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    تاریخچه عودت از خریدار ({formatNumber(selectedCustomer.returns.length)})
                  </span>
                </h3>
                <div className="space-y-2">
                  {selectedCustomer.returns.map((ret) => (
                    <div
                      key={ret.id}
                      className="bg-[#FEF2F2]/60 border border-[#FECACA] rounded-lg px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span dir="ltr" className="font-latin font-bold text-[#18181B]">
                          {ret.documentNumber}
                        </span>
                        <span className="text-[#64645F]">
                          تاریخ:{' '}
                          <span dir="ltr" className="font-latin">
                            {formatShamsiDisplay(ret.date)}
                          </span>
                        </span>
                        <span className="text-[#64645F]">
                          مرجع:{' '}
                          <span dir="ltr" className="font-latin">
                            {ret.originalInvoiceNumber}
                          </span>
                        </span>
                        <span className="text-[#B45309]">دلیل: {ret.reason}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px]">
                        {ret.items.map((ri) => (
                          <span key={ri.id}>
                            <strong dir="ltr">{ri.productName}</strong> (
                            {formatNumber(ri.quantity)} {ri.unit}) —{' '}
                            {ri.confirmed ? 'ثبت در انبار' : 'در انتظار تایید'}
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={() => onOpenPrint({ type: 'RETURN', returnDoc: ret })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#18181B] bg-white border border-[#E6E4DD] hover:border-[#1D4ED8] hover:text-[#1D4ED8] rounded-md"
                        >
                          <Printer className="w-3 h-3" aria-hidden="true" />
                          <span>چاپ سند عودت A4</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </main>
  );
};
