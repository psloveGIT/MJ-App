import React, { useState } from 'react';
import { Building2, Lock, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  canUserAccessWarehouse,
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
  const [newCode, setNewCode] = useState('');
  const [newCity, setNewCity] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!currentUser) return null;

  const isAdmin = currentUser.role === 'ADMIN';
  const branchWarehouses = state.warehouses.filter((w) => !w.isCentral);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = addWarehouse(newName, newCode, newCity);
    if (!res.ok) {
      setError(res.error ?? 'خطا در ثبت انبار.');
      return;
    }
    setNewName('');
    setNewCode('');
    setNewCity('');
    setShowAddForm(false);
  };

  return (
    <main className="no-print min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-4xl space-y-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-right">
            <h1 className="text-2xl font-bold text-[#18181B]">سایر انبارها</h1>
            <p className="text-sm text-[#64645F] mt-1">
              انبار شعبه مورد نظر را انتخاب کنید
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setShowAddForm((v) => !v);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>افزودن انبار جدید</span>
            </button>
          )}
        </div>

        {isAdmin && showAddForm && (
          <form
            onSubmit={handleAdd}
            className="bg-white border border-[#E6E4DD] rounded-xl p-5"
          >
            <div className="text-sm font-semibold text-[#18181B] mb-4">
              تعریف انبار شعبه جدید
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
              <div>
                <label
                  htmlFor="new-wh-name"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  نام انبار *
                </label>
                <input
                  id="new-wh-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثلاً: انبار شیراز"
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="new-wh-code"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  کد اختصاری انبار (لاتین) *
                </label>
                <input
                  id="new-wh-code"
                  type="text"
                  dir="ltr"
                  required
                  maxLength={3}
                  value={newCode}
                  onChange={(e) =>
                    setNewCode(
                      e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3),
                    )
                  }
                  placeholder="مثلاً SH"
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm font-mono uppercase text-left focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="new-wh-city"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  شهر (اختیاری)
                </label>
                <input
                  id="new-wh-city"
                  type="text"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  placeholder="شیراز"
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {branchWarehouses.map((wh) => {
            const accessible = canUserAccessWarehouse(currentUser, wh);
            const pendingCount = getCartableBadgeCount(state, wh.id);

            return (
              <button
                key={wh.id}
                type="button"
                disabled={!accessible}
                onClick={() => accessible && onEnterWarehouse(wh)}
                aria-label={accessible ? `ورود به ${wh.name}` : `${wh.name} (غیرفعال)`}
                className={`relative rounded-2xl p-8 flex flex-col items-center justify-center gap-3 min-h-[172px] transition-colors ${
                  accessible
                    ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]'
                    : 'bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed'
                }`}
              >
                {!accessible && (
                  <span className="absolute top-4 left-4" aria-hidden="true">
                    <Lock className="w-4 h-4 text-[#9CA3AF]" />
                  </span>
                )}

                {pendingCount > 0 && accessible && (
                  <span
                    className="absolute -top-2.5 -left-2.5 inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 text-xs font-bold tabular-nums rounded-full bg-[#DC2626] text-white border-2 border-[#F8F7F4]"
                    aria-label={`${pendingCount} مورد در کارتابل ${wh.name}`}
                  >
                    {pendingCount}
                  </span>
                )}

                <Building2 className="w-9 h-9" aria-hidden="true" />
                <span className="text-lg font-bold">{wh.name}</span>
                <span
                  dir="ltr"
                  className={`text-xs font-mono tracking-wider ${
                    accessible ? 'text-blue-100' : 'text-[#9CA3AF]'
                  }`}
                >
                  کد: {wh.code}
                </span>
                {!accessible && (
                  <span className="text-[11px] font-normal text-[#9CA3AF]">
                    بدون دسترسی
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </main>
  );
};
