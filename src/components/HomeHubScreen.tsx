import React from 'react';
import {
  Building2,
  ClipboardPlus,
  FileCheck2,
  Inbox,
  Lock,
  Users,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import {
  canUserAccessBranchesHub,
  canUserAccessChecksDocs,
  canUserAccessCustomers,
  canUserAccessMarketerCartable,
  canUserAccessOrderEntry,
} from '../core/domainLogic';
import type { User } from '../core/types';

interface HomeHubScreenProps {
  currentUser: User;
  centralWarehouseId: string;
  centralPendingCount: number;
  branchPendingTotal: number;
  marketerRejectedCount: number;
  onEnterCentral: (warehouseId: string) => void;
  onEnterBranches: () => void;
  onEnterOrderEntry: () => void;
  onEnterCustomers: () => void;
  onEnterChecksDocs: () => void;
  onEnterMarketerCartable: () => void;
}

export const HomeHubScreen: React.FC<HomeHubScreenProps> = ({
  currentUser,
  centralWarehouseId,
  centralPendingCount,
  branchPendingTotal,
  marketerRejectedCount,
  onEnterCentral,
  onEnterBranches,
  onEnterOrderEntry,
  onEnterCustomers,
  onEnterChecksDocs,
  onEnterMarketerCartable,
}) => {
  const canCentral = currentUser.role === 'ADMIN';
  const canBranches = canUserAccessBranchesHub(currentUser);
  const canOrderEntry = canUserAccessOrderEntry(currentUser);
  const canCustomers = canUserAccessCustomers(currentUser);
  const canChecksDocs = canUserAccessChecksDocs(currentUser);
  const canMarketerCartable = canUserAccessMarketerCartable(currentUser);

  const boxes = [
    {
      id: 'central',
      title: 'انبار مرکزی',
      allowed: canCentral,
      badge: canCentral ? centralPendingCount : 0,
      badgeLabel: `${centralPendingCount} مورد در کارتابل انبار مرکزی`,
      ariaLabel: canCentral ? 'ورود به انبار مرکزی' : 'انبار مرکزی (غیرفعال)',
      icon: WarehouseIcon,
      onClick: () => canCentral && onEnterCentral(centralWarehouseId),
    },
    {
      id: 'branches',
      title: 'سایر انبارها',
      allowed: canBranches,
      badge: canBranches ? branchPendingTotal : 0,
      badgeLabel: `${branchPendingTotal} مورد در انتظار در کارتابل سایر انبارها`,
      ariaLabel: canBranches ? 'ورود به سایر انبارها' : 'سایر انبارها (غیرفعال)',
      icon: Building2,
      onClick: () => canBranches && onEnterBranches(),
    },
    {
      id: 'order-entry',
      title: 'ثبت سفارش',
      allowed: canOrderEntry,
      badge: 0,
      badgeLabel: '',
      ariaLabel: canOrderEntry ? 'ورود به ثبت سفارش' : 'ثبت سفارش (غیرفعال)',
      icon: ClipboardPlus,
      onClick: () => canOrderEntry && onEnterOrderEntry(),
    },
    {
      id: 'customers',
      title: 'مشتریان',
      allowed: canCustomers,
      badge: 0,
      badgeLabel: '',
      ariaLabel: canCustomers ? 'ورود به بخش مشتریان' : 'مشتریان (غیرفعال)',
      icon: Users,
      onClick: () => canCustomers && onEnterCustomers(),
    },
    {
      id: 'checks-docs',
      title: 'کارتابل چک و اسناد',
      allowed: canChecksDocs,
      badge: 0,
      badgeLabel: '',
      ariaLabel: 'ورود به کارتابل چک و اسناد',
      icon: FileCheck2,
      onClick: () => canChecksDocs && onEnterChecksDocs(),
    },
    {
      id: 'marketer-cartable',
      title: 'کارتابل بازاریاب',
      allowed: canMarketerCartable,
      badge: canMarketerCartable ? marketerRejectedCount : 0,
      badgeLabel: `${marketerRejectedCount} سفارش ردشده در کارتابل بازاریاب`,
      ariaLabel: canMarketerCartable
        ? 'ورود به کارتابل بازاریاب'
        : 'کارتابل بازاریاب (غیرفعال)',
      icon: Inbox,
      onClick: () => canMarketerCartable && onEnterMarketerCartable(),
    },
  ];

  return (
    <main className="no-print min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-5xl space-y-8 text-center">
        <div>
          <h1 className="text-2xl font-bold text-[#18181B]">صفحه نخست</h1>
          <p className="text-sm text-[#64645F] mt-2">
            بخش مورد نظر خود را برای ادامه فعالیت انتخاب کنید
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {boxes.map((box) => {
            const Icon = box.icon;
            return (
              <button
                key={box.id}
                type="button"
                disabled={!box.allowed}
                onClick={box.onClick}
                aria-label={box.ariaLabel}
                className={`relative rounded-2xl p-8 flex flex-col items-center justify-center gap-3.5 min-h-[176px] transition-colors ${
                  box.allowed
                    ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]'
                    : 'bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed'
                }`}
              >
                {!box.allowed && (
                  <span className="absolute top-4 left-4" aria-hidden="true">
                    <Lock className="w-5 h-5 text-[#9CA3AF]" />
                  </span>
                )}

                {box.allowed && box.badge > 0 && (
                  <span
                    className="absolute -top-2.5 -left-2.5 inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-bold tabular-nums rounded-full bg-[#DC2626] text-white border-2 border-[#F8F7F4]"
                    aria-label={box.badgeLabel}
                  >
                    {box.badge}
                  </span>
                )}

                <Icon className="w-9 h-9" aria-hidden="true" />
                <span className="text-lg font-bold">{box.title}</span>
                {!box.allowed && (
                  <span className="text-xs font-normal text-[#9CA3AF]">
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
