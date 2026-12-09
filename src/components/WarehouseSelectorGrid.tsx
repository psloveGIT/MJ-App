import React, { useState } from 'react';
import { ArrowLeft, Building2, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  canUserAccessWarehouse,
  formatNumber,
  getCartableBadgeCount,
} from '../core/domainLogic';
import type { Warehouse } from '../core/types';

interface WarehouseSelectorGridProps {
  onEnterWarehouse: (warehouse: Warehouse) => void;
}

export const WarehouseSelectorGrid: React.FC<WarehouseSelectorGridProps> = ({
  onEnterWarehouse,
}) => {
  const { state, currentUser, addWarehouse } = useApp();
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCity, setNewCity] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!currentUser) return null;

  const isAdmin = currentUser.role === 'ADMIN';
  const branchWarehouses = state.warehouses.filter(
    (w) => !w.isCentral && canUserAccessWarehouse(currentUser, w),
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = addWarehouse(newName, newCity);
    if (!res.ok) {
      setError(res.error ?? 'خطا در ثبت انبار.');
      return;
    }
    setNewName('');
    setNewCity('');
    setShowAddForm(false);
  };

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#E6E4DD]">
        <div>
          <h1 className="text-xl font-bold text-[#18181B]">سایر انبارها (شعب)</h1>
          <p className="text-sm text-[#64645F] mt-1">
            انبار مورد نظر را جهت مشاهده موجودی، ثبت ورود/خروج و مدیریت کارتابل انتخاب کنید.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setShowAddForm((v) => !v);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F3D3E] hover:bg-[#0A2B2C] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>افزودن انبار جدید</span>
          </button>
        )}
      </div>

      {isAdmin && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="mt-6 bg-white border border-[#E6E4DD] rounded-xl p-5"
        >
          <div className="text-sm font-semibold text-[#18181B] mb-4">
            تعریف انبار شعبه جدید
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label
                htmlFor="new-wh-name"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                نام انبار
              </label>
              <input
                id="new-wh-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="مثلاً: انبار شیراز"
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
              />
            </div>
            <div>
              <label
                htmlFor="new-wh-city"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                شهر / موقعیت (اختیاری)
              </label>
              <input
                id="new-wh-city"
                type="text"
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                placeholder="شیراز"
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F3D3E] hover:bg-[#0A2B2C] rounded-lg"
              >
                ثبت انبار
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 text-xs font-medium text-[#64645F] border border-[#E6E4DD] rounded-lg hover:text-[#18181B]"
              >
                انصراف
              </button>
            </div>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-xs text-[#DC2626]">
              {error}
            </p>
          )}
        </form>
      )}

      {branchWarehouses.length === 0 ? (
        <div className="mt-8 bg-white border border-[#E6E4DD] rounded-xl p-10 text-center text-sm text-[#64645F]">
          هنوز هیچ انبار شعبه‌ای به حساب کاربری شما اختصاص نیافته است.
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {branchWarehouses.map((wh) => {
            const whBatches = state.batches.filter((b) => b.warehouseId === wh.id);
            const totalQty = whBatches.reduce((sum, b) => sum + b.quantity, 0);
            const pendingCount = getCartableBadgeCount(state, wh.id);

            return (
              <button
                key={wh.id}
                type="button"
                onClick={() => onEnterWarehouse(wh)}
                className="text-right bg-white border border-[#E6E4DD] hover:border-[#0F3D3E] rounded-xl p-6 transition-colors flex flex-col justify-between group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F3D3E]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Building2 className="w-5 h-5 text-[#0F3D3E]" aria-hidden="true" />
                      <h2 className="text-base font-bold text-[#18181B]">{wh.name}</h2>
                    </div>
                    {pendingCount > 0 && (
                      <span className="text-xs font-medium text-[#DC2626] tabular-nums">
                        {pendingCount} مورد در کارتابل
                      </span>
                    )}
                  </div>

                  <div className="mt-4 pt-4 border-t border-[#E6E4DD] flex items-center gap-3 text-xs text-[#64645F]">
                    <span>
                      تعداد بچ فعال:{' '}
                      <strong className="text-[#18181B] tabular-nums">
                        {formatNumber(whBatches.length)}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      مجموع موجودی:{' '}
                      <strong className="text-[#18181B] tabular-nums">
                        {formatNumber(totalQty)}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between text-xs font-medium text-[#0F3D3E]">
                  <span>ورود به محیط انبار</span>
                  <ArrowLeft
                    className="w-4 h-4 transition-transform group-hover:-translate-x-1"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
