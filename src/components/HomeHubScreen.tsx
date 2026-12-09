import React from 'react';
import { Building2, Lock, Warehouse as WarehouseIcon } from 'lucide-react';
import type { User } from '../core/types';

interface HomeHubScreenProps {
  currentUser: User;
  centralWarehouseId: string;
  centralPendingCount: number;
  branchPendingTotal: number;
  onEnterCentral: (warehouseId: string) => void;
  onEnterBranches: () => void;
}

export const HomeHubScreen: React.FC<HomeHubScreenProps> = ({
  currentUser,
  centralWarehouseId,
  centralPendingCount,
  branchPendingTotal,
  onEnterCentral,
  onEnterBranches,
}) => {
  const isAdmin = currentUser.role === 'ADMIN';

  return (
    <main className="no-print min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-3xl space-y-8 text-center">
        <div>
          <h1 className="text-2xl font-bold text-[#18181B]">صفحه نخست</h1>
          <p className="text-sm text-[#64645F] mt-2">
            بخش مورد نظر خود را برای ورود به مدیریت انبار انتخاب کنید
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-2xl mx-auto">
          {/* Box 1: Central Warehouse */}
          <button
            type="button"
            disabled={!isAdmin}
            onClick={() => isAdmin && onEnterCentral(centralWarehouseId)}
            aria-label={isAdmin ? 'ورود به انبار مرکزی' : 'انبار مرکزی (غیرفعال)'}
            className={`relative rounded-2xl p-9 flex flex-col items-center justify-center gap-4 min-h-[200px] transition-colors ${
              isAdmin
                ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]'
                : 'bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed'
            }`}
          >
            {!isAdmin && (
              <span className="absolute top-4 left-4" aria-hidden="true">
                <Lock className="w-5 h-5 text-[#9CA3AF]" />
              </span>
            )}

            {isAdmin && centralPendingCount > 0 && (
              <span
                className="absolute -top-2.5 -left-2.5 inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-bold tabular-nums rounded-full bg-[#DC2626] text-white border-2 border-[#F8F7F4]"
                aria-label={`${centralPendingCount} مورد در کارتابل انبار مرکزی`}
              >
                {centralPendingCount}
              </span>
            )}

            <WarehouseIcon className="w-10 h-10" aria-hidden="true" />
            <span className="text-xl font-bold">انبار مرکزی</span>
            {!isAdmin && (
              <span className="text-xs font-normal text-[#9CA3AF]">
                مختص مدیر کل
              </span>
            )}
          </button>

          {/* Box 2: Branch Warehouses */}
          <button
            type="button"
            onClick={onEnterBranches}
            aria-label="ورود به سایر انبارها"
            className="relative rounded-2xl p-9 flex flex-col items-center justify-center gap-4 min-h-[200px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]"
          >
            {branchPendingTotal > 0 && (
              <span
                className="absolute -top-2.5 -left-2.5 inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-bold tabular-nums rounded-full bg-[#DC2626] text-white border-2 border-[#F8F7F4]"
                aria-label={`${branchPendingTotal} مورد در انتظار در کارتابل سایر انبارها`}
              >
                {branchPendingTotal}
              </span>
            )}

            <Building2 className="w-10 h-10" aria-hidden="true" />
            <span className="text-xl font-bold">سایر انبارها</span>
          </button>
        </div>
      </div>
    </main>
  );
};
