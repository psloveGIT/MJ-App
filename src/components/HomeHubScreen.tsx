import React from 'react';
import {
  Building2,
  ClipboardPlus,
  Lock,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import {
  canUserAccessBranchesHub,
  canUserAccessOrderEntry,
} from '../core/domainLogic';
import type { User } from '../core/types';

interface HomeHubScreenProps {
  currentUser: User;
  centralWarehouseId: string;
  centralPendingCount: number;
  branchPendingTotal: number;
  onEnterCentral: (warehouseId: string) => void;
  onEnterBranches: () => void;
  onEnterOrderEntry: () => void;
}

export const HomeHubScreen: React.FC<HomeHubScreenProps> = ({
  currentUser,
  centralWarehouseId,
  centralPendingCount,
  branchPendingTotal,
  onEnterCentral,
  onEnterBranches,
  onEnterOrderEntry,
}) => {
  const canCentral = currentUser.role === 'ADMIN';
  const canBranches = canUserAccessBranchesHub(currentUser);
  const canOrderEntry = canUserAccessOrderEntry(currentUser);

  return (
    <main className="no-print min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-4xl space-y-8 text-center">
        <div>
          <h1 className="text-2xl font-bold text-[#18181B]">صفحه نخست</h1>
          <p className="text-sm text-[#64645F] mt-2">
            بخش مورد نظر خود را برای ادامه فعالیت انتخاب کنید
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Box 1: Central Warehouse */}
          <button
            type="button"
            disabled={!canCentral}
            onClick={() => canCentral && onEnterCentral(centralWarehouseId)}
            aria-label={canCentral ? 'ورود به انبار مرکزی' : 'انبار مرکزی (غیرفعال)'}
            className={`relative rounded-2xl p-9 flex flex-col items-center justify-center gap-4 min-h-[200px] transition-colors ${
              canCentral
                ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]'
                : 'bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed'
            }`}
          >
            {!canCentral && (
              <span className="absolute top-4 left-4" aria-hidden="true">
                <Lock className="w-5 h-5 text-[#9CA3AF]" />
              </span>
            )}

            {canCentral && centralPendingCount > 0 && (
              <span
                className="absolute -top-2.5 -left-2.5 inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-bold tabular-nums rounded-full bg-[#DC2626] text-white border-2 border-[#F8F7F4]"
                aria-label={`${centralPendingCount} مورد در کارتابل انبار مرکزی`}
              >
                {centralPendingCount}
              </span>
            )}

            <WarehouseIcon className="w-10 h-10" aria-hidden="true" />
            <span className="text-xl font-bold">انبار مرکزی</span>
            {!canCentral && (
              <span className="text-xs font-normal text-[#9CA3AF]">
                بدون دسترسی
              </span>
            )}
          </button>

          {/* Box 2: Branch Warehouses */}
          <button
            type="button"
            disabled={!canBranches}
            onClick={() => canBranches && onEnterBranches()}
            aria-label={canBranches ? 'ورود به سایر انبارها' : 'سایر انبارها (غیرفعال)'}
            className={`relative rounded-2xl p-9 flex flex-col items-center justify-center gap-4 min-h-[200px] transition-colors ${
              canBranches
                ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]'
                : 'bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed'
            }`}
          >
            {!canBranches && (
              <span className="absolute top-4 left-4" aria-hidden="true">
                <Lock className="w-5 h-5 text-[#9CA3AF]" />
              </span>
            )}

            {canBranches && branchPendingTotal > 0 && (
              <span
                className="absolute -top-2.5 -left-2.5 inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-bold tabular-nums rounded-full bg-[#DC2626] text-white border-2 border-[#F8F7F4]"
                aria-label={`${branchPendingTotal} مورد در انتظار در کارتابل سایر انبارها`}
              >
                {branchPendingTotal}
              </span>
            )}

            <Building2 className="w-10 h-10" aria-hidden="true" />
            <span className="text-xl font-bold">سایر انبارها</span>
            {!canBranches && (
              <span className="text-xs font-normal text-[#9CA3AF]">
                بدون دسترسی
              </span>
            )}
          </button>

          {/* Box 3: Order Entry (NEW) */}
          <button
            type="button"
            disabled={!canOrderEntry}
            onClick={() => canOrderEntry && onEnterOrderEntry()}
            aria-label={canOrderEntry ? 'ورود به ثبت سفارش' : 'ثبت سفارش (غیرفعال)'}
            className={`relative rounded-2xl p-9 flex flex-col items-center justify-center gap-4 min-h-[200px] transition-colors ${
              canOrderEntry
                ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]'
                : 'bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed'
            }`}
          >
            {!canOrderEntry && (
              <span className="absolute top-4 left-4" aria-hidden="true">
                <Lock className="w-5 h-5 text-[#9CA3AF]" />
              </span>
            )}

            <ClipboardPlus className="w-10 h-10" aria-hidden="true" />
            <span className="text-xl font-bold">ثبت سفارش</span>
            {!canOrderEntry && (
              <span className="text-xs font-normal text-[#9CA3AF]">
                بدون دسترسی
              </span>
            )}
          </button>
        </div>
      </div>
    </main>
  );
};
