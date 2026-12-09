import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  ClipboardPlus,
  FileCheck2,
  Home,
  Inbox,
  Lock,
  LogOut,
  Menu,
  Users,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  canUserAccessBranchesHub,
  canUserAccessChecksDocs,
  canUserAccessCustomers,
  canUserAccessMarketerCartable,
  canUserAccessOrderEntry,
  canUserAccessWarehouse,
  getCartableBadgeCount,
  getMarketerCartableBadgeCount,
} from '../core/domainLogic';
import { moduleRegistry } from '../core/moduleRegistry';
import type { AppRoute } from '../core/navigation';
import type { User } from '../core/types';
import { MjMonogram } from './MjMonogram';

interface GlobalHeaderProps {
  currentUser: User;
  currentRoute: AppRoute;
  canBack: boolean;
  onNavigate: (route: AppRoute) => void;
  onBack: () => void;
  onHome: () => void;
  onLogout: () => void;
}

function getRoleLabel(role: User['role']): string {
  if (role === 'ADMIN') return 'مدیر کل';
  if (role === 'MARKETER') return 'بازاریاب';
  return 'کاربر انبار شعبه';
}

export const GlobalHeader: React.FC<GlobalHeaderProps> = ({
  currentUser,
  currentRoute,
  canBack,
  onNavigate,
  onBack,
  onHome,
  onLogout,
}) => {
  const { state } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);

  const isAdmin = currentUser.role === 'ADMIN';
  const isMarketer = currentUser.role === 'MARKETER';
  const canOrderEntry = canUserAccessOrderEntry(currentUser);
  const canBranches = canUserAccessBranchesHub(currentUser);
  const canCustomers = canUserAccessCustomers(currentUser);
  const canChecksDocs = canUserAccessChecksDocs(currentUser);
  const canMarketerCartable = canUserAccessMarketerCartable(currentUser);

  const centralWarehouse = useMemo(
    () => state.warehouses.find((w) => w.isCentral),
    [state.warehouses],
  );
  const branchWarehouses = useMemo(
    () => state.warehouses.filter((w) => !w.isCentral),
    [state.warehouses],
  );

  const centralBadge =
    isAdmin && centralWarehouse
      ? getCartableBadgeCount(state, centralWarehouse.id)
      : 0;
  const marketerBadge = canMarketerCartable
    ? getMarketerCartableBadgeCount(state, currentUser)
    : 0;

  const handleMenuNavigate = (route: AppRoute) => {
    setMenuOpen(false);
    onNavigate(route);
  };

  return (
    <>
      <header className="no-print bg-white border-b border-[#E6E4DD] sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-0 sm:h-16 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4">
          {/* Brand */}
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <MjMonogram size={30} className="sm:w-8 sm:h-8" />
            <span className="text-sm sm:text-base font-bold text-[#18181B] tracking-tight">
              هولدینگ بازرگانی MJ
            </span>
          </div>

          {/* Three Persistent Navigation Controls */}
          <nav
            aria-label="ناوبری سراسری"
            className="flex items-center gap-1.5 sm:gap-2 order-3 sm:order-2 w-full sm:w-auto justify-start sm:justify-center overflow-x-auto pb-0.5 sm:pb-0"
          >
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-expanded={menuOpen}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Menu className="w-3.5 h-3.5" aria-hidden="true" />
              <span>منوی اصلی</span>
            </button>

            <button
              type="button"
              onClick={onBack}
              disabled={!canBack}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                canBack
                  ? 'bg-white border-[#E6E4DD] text-[#18181B] hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                  : 'bg-[#F3F4F6] border-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed'
              }`}
            >
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>برگشت به صفحه قبل</span>
            </button>

            <button
              type="button"
              onClick={onHome}
              disabled={currentRoute.view === 'HOME'}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                currentRoute.view !== 'HOME'
                  ? 'bg-white border-[#E6E4DD] text-[#18181B] hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                  : 'bg-[#F3F4F6] border-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed'
              }`}
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>برگشت به صفحه نخست</span>
            </button>
          </nav>

          {/* User Info & Logout */}
          <div className="flex items-center gap-2.5 shrink-0 order-2 sm:order-3">
            <div className="hidden lg:flex flex-col items-end leading-tight">
              <span className="text-xs font-medium text-[#18181B]">
                {currentUser.fullName}
              </span>
              <span className="text-[11px] text-[#64645F]">
                {getRoleLabel(currentUser.role)}
              </span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              aria-label="خروج از سامانه"
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#18181B] border border-[#E6E4DD] hover:border-[#DC2626] hover:text-[#DC2626] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Menu Slide-Over Drawer */}
      {menuOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-start"
          role="dialog"
          aria-modal="true"
          aria-labelledby="main-menu-drawer-title"
        >
          <button
            type="button"
            aria-label="بستن منوی اصلی"
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 bg-black/35 cursor-default"
          />

          <aside className="relative z-10 w-full max-w-sm bg-white border-l border-[#E6E4DD] h-full flex flex-col">
            <div className="px-5 py-4 border-b border-[#E6E4DD] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <MjMonogram size={28} />
                <div>
                  <h2 id="main-menu-drawer-title" className="text-sm font-bold text-[#18181B]">
                    منوی اصلی سامانه
                  </h2>
                  <p className="text-[11px] text-[#64645F]">
                    {currentUser.fullName} · {getRoleLabel(currentUser.role)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="بستن پنجره منوی اصلی"
                onClick={() => setMenuOpen(false)}
                className="p-1.5 text-[#64645F] hover:text-[#18181B] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Global Modules Section */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => handleMenuNavigate({ view: 'HOME' })}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    currentRoute.view === 'HOME'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-[#18181B] hover:bg-[#F8F7F4]'
                  }`}
                >
                  <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>صفحه نخست</span>
                </button>

                <button
                  type="button"
                  disabled={!canOrderEntry}
                  onClick={() =>
                    canOrderEntry && handleMenuNavigate({ view: 'ORDER_ENTRY' })
                  }
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    !canOrderEntry
                      ? 'bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
                      : currentRoute.view === 'ORDER_ENTRY'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'text-[#18181B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <ClipboardPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>ثبت سفارش</span>
                  </span>
                  {!canOrderEntry && (
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={!canMarketerCartable}
                  onClick={() =>
                    canMarketerCartable &&
                    handleMenuNavigate({ view: 'MARKETER_CARTABLE' })
                  }
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    !canMarketerCartable
                      ? 'bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
                      : currentRoute.view === 'MARKETER_CARTABLE'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'text-[#18181B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Inbox className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>کارتابل بازاریاب</span>
                  </span>
                  {!canMarketerCartable ? (
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : marketerBadge > 0 ? (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-semibold tabular-nums rounded-full bg-[#DC2626] text-white">
                      {marketerBadge}
                    </span>
                  ) : null}
                </button>

                <button
                  type="button"
                  disabled={!canCustomers}
                  onClick={() =>
                    canCustomers && handleMenuNavigate({ view: 'CUSTOMERS' })
                  }
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    !canCustomers
                      ? 'bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
                      : currentRoute.view === 'CUSTOMERS'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'text-[#18181B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>مشتریان</span>
                  </span>
                  {!canCustomers && (
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={!canChecksDocs}
                  onClick={() =>
                    canChecksDocs && handleMenuNavigate({ view: 'CHECKS_DOCS' })
                  }
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    currentRoute.view === 'CHECKS_DOCS'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-[#18181B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <FileCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>کارتابل چک و اسناد</span>
                  </span>
                </button>
              </div>

              {/* For MARKETER: Strict Blind-Inventory RBAC — show Central & Other Warehouses locked with zero sub-module/badge exposure */}
              {isMarketer ? (
                <div className="space-y-2 pt-2 border-t border-[#E6E4DD]">
                  <div className="w-full flex items-center justify-between px-3.5 py-2 rounded-lg text-sm font-semibold bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed">
                    <span className="inline-flex items-center gap-2">
                      <WarehouseIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>انبار مرکزی</span>
                    </span>
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </div>
                  <div className="w-full flex items-center justify-between px-3.5 py-2 rounded-lg text-sm font-semibold bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed">
                    <span className="inline-flex items-center gap-2">
                      <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>سایر انبارها</span>
                    </span>
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </div>
                </div>
              ) : (
                <>
                  {/* Central Warehouse Section */}
                  {centralWarehouse && (
                    <div className="space-y-1.5 pt-2 border-t border-[#E6E4DD]">
                      <div className="px-2 text-[11px] font-semibold text-[#64645F]">
                        انبار مرکزی
                      </div>
                      <button
                        type="button"
                        disabled={!isAdmin}
                        onClick={() =>
                          isAdmin &&
                          handleMenuNavigate({
                            view: 'WAREHOUSE_HUB',
                            warehouseId: centralWarehouse.id,
                          })
                        }
                        className={`w-full flex items-center justify-between px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
                          !isAdmin
                            ? 'bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
                            : currentRoute.view === 'WAREHOUSE_HUB' &&
                                currentRoute.warehouseId === centralWarehouse.id
                              ? 'bg-[#1D4ED8] text-white'
                              : 'text-[#18181B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <WarehouseIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{centralWarehouse.name}</span>
                        </span>
                        {!isAdmin ? (
                          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : centralBadge > 0 ? (
                          <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-semibold tabular-nums rounded-full bg-[#DC2626] text-white">
                            {centralBadge}
                          </span>
                        ) : null}
                      </button>

                      <div className="pr-4 space-y-1">
                        {moduleRegistry
                          .getAllPluginsForWarehouse(centralWarehouse)
                          .map((plugin) => {
                            const allowed =
                              isAdmin && plugin.allowedRoles.includes(currentUser.role);
                            const isActive =
                              currentRoute.view === 'MODULE' &&
                              currentRoute.warehouseId === centralWarehouse.id &&
                              currentRoute.pluginId === plugin.id;
                            const badge =
                              allowed && plugin.getBadgeCount
                                ? plugin.getBadgeCount(state, centralWarehouse.id, currentUser)
                                : 0;

                            return (
                              <button
                                key={`menu-central-${plugin.id}`}
                                type="button"
                                disabled={!allowed}
                                onClick={() =>
                                  allowed &&
                                  handleMenuNavigate({
                                    view: 'MODULE',
                                    warehouseId: centralWarehouse.id,
                                    pluginId: plugin.id,
                                  })
                                }
                                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                  !allowed
                                    ? 'text-[#9CA3AF] cursor-not-allowed'
                                    : isActive
                                      ? 'bg-[#1D4ED8] text-white'
                                      : 'text-[#18181B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                                }`}
                              >
                                <span>{plugin.label}</span>
                                {!allowed ? (
                                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                ) : badge > 0 ? (
                                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-semibold tabular-nums rounded-full bg-[#DC2626] text-white">
                                    {badge}
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {/* Branch Warehouses Section */}
                  {canBranches && (
                    <div className="space-y-3 pt-2 border-t border-[#E6E4DD]">
                      <div className="flex items-center justify-between px-2">
                        <span className="text-[11px] font-semibold text-[#64645F]">
                          سایر انبارها (شعب)
                        </span>
                        <button
                          type="button"
                          onClick={() => handleMenuNavigate({ view: 'BRANCH_LIST' })}
                          className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
                        >
                          مشاهده لیست
                        </button>
                      </div>

                      {branchWarehouses.map((wh) => {
                        const canAccessWh = canUserAccessWarehouse(currentUser, wh);
                        const whPending = canAccessWh
                          ? getCartableBadgeCount(state, wh.id)
                          : 0;
                        const whPlugins = moduleRegistry.getAllPluginsForWarehouse(wh);

                        return (
                          <div key={`menu-wh-${wh.id}`} className="space-y-1">
                            <button
                              type="button"
                              disabled={!canAccessWh}
                              onClick={() =>
                                canAccessWh &&
                                handleMenuNavigate({
                                  view: 'WAREHOUSE_HUB',
                                  warehouseId: wh.id,
                                })
                              }
                              className={`w-full flex items-center justify-between px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
                                !canAccessWh
                                  ? 'bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
                                  : currentRoute.view === 'WAREHOUSE_HUB' &&
                                      currentRoute.warehouseId === wh.id
                                    ? 'bg-[#1D4ED8] text-white'
                                    : 'text-[#18181B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-2">
                                <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>{wh.name}</span>
                              </span>
                              {!canAccessWh ? (
                                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              ) : whPending > 0 ? (
                                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-semibold tabular-nums rounded-full bg-[#DC2626] text-white">
                                  {whPending}
                                </span>
                              ) : null}
                            </button>

                            <div className="pr-4 space-y-1">
                              {whPlugins.map((plugin) => {
                                const allowed =
                                  canAccessWh &&
                                  plugin.allowedRoles.includes(currentUser.role);
                                const isActive =
                                  currentRoute.view === 'MODULE' &&
                                  currentRoute.warehouseId === wh.id &&
                                  currentRoute.pluginId === plugin.id;
                                const badge =
                                  allowed && plugin.getBadgeCount
                                    ? plugin.getBadgeCount(state, wh.id, currentUser)
                                    : 0;

                                return (
                                  <button
                                    key={`menu-${wh.id}-${plugin.id}`}
                                    type="button"
                                    disabled={!allowed}
                                    onClick={() =>
                                      allowed &&
                                      handleMenuNavigate({
                                        view: 'MODULE',
                                        warehouseId: wh.id,
                                        pluginId: plugin.id,
                                      })
                                    }
                                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                      !allowed
                                        ? 'text-[#9CA3AF] cursor-not-allowed'
                                        : isActive
                                          ? 'bg-[#1D4ED8] text-white'
                                          : 'text-[#18181B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                                    }`}
                                  >
                                    <span>{plugin.label}</span>
                                    {!allowed ? (
                                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    ) : badge > 0 ? (
                                      <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-semibold tabular-nums rounded-full bg-[#DC2626] text-white">
                                        {badge}
                                      </span>
                                    ) : null}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
