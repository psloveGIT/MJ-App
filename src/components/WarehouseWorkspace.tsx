import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { moduleRegistry } from '../core/moduleRegistry';
import type { PrintDocument, User, Warehouse } from '../core/types';

interface WarehouseWorkspaceProps {
  warehouse: Warehouse;
  currentUser: User;
  showBackToBranches: boolean;
  onBackToBranches: () => void;
  onOpenPrint: (doc: PrintDocument) => void;
}

export const WarehouseWorkspace: React.FC<WarehouseWorkspaceProps> = ({
  warehouse,
  currentUser,
  showBackToBranches,
  onBackToBranches,
  onOpenPrint,
}) => {
  const { state } = useApp();

  // Dynamic plugins queried from moduleRegistry filtered by role & warehouse scope
  const plugins = useMemo(
    () => moduleRegistry.getActivePlugins(currentUser, warehouse),
    [currentUser, warehouse],
  );

  const [activePluginId, setActivePluginId] = useState<string>(
    () => plugins[0]?.id ?? 'inventory-out',
  );

  // Keep activePluginId valid whenever warehouse or user role changes
  useEffect(() => {
    if (!plugins.some((p) => p.id === activePluginId)) {
      setActivePluginId(plugins[0]?.id ?? 'inventory-out');
    }
  }, [plugins, activePluginId]);

  const activePlugin =
    plugins.find((p) => p.id === activePluginId) ?? plugins[0];

  if (!activePlugin) return null;

  const ActiveComponent = activePlugin.component;

  return (
    <main className="no-print max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Warehouse Context Bar & Dynamic Plugin Sub-Tabs */}
      <div className="bg-white border border-[#E6E4DD] rounded-xl px-5 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div className="flex items-center gap-3">
            {showBackToBranches && (
              <button
                type="button"
                onClick={onBackToBranches}
                aria-label="بازگشت به لیست سایر انبارها"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#64645F] hover:text-[#0F3D3E] border border-[#E6E4DD] rounded-lg px-2.5 py-1.5 transition-colors"
              >
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>سایر انبارها</span>
              </button>
            )}
            <div>
              <h1 className="text-lg font-bold text-[#18181B]">{warehouse.name}</h1>
              <p className="text-xs text-[#64645F] mt-0.5">
                {warehouse.isCentral
                  ? 'مدیریت متمرکز موجودی، حواله‌ها، گزارش مالی و کاربران'
                  : 'مدیریت موجودی شعبه، ورود/خروج کالا و تایید کارتابل'}
              </p>
            </div>
          </div>
        </div>

        {/* Dynamic Sub-Tabs rendered exclusively from moduleRegistry */}
        <div
          role="tablist"
          aria-label={`ماژول‌های ${warehouse.name}`}
          className="flex items-center gap-6 border-t border-[#E6E4DD] overflow-x-auto"
        >
          {plugins.map((plugin) => {
            const isSelected = plugin.id === activePlugin.id;
            const badgeCount = plugin.getBadgeCount
              ? plugin.getBadgeCount(state, warehouse.id, currentUser)
              : 0;

            return (
              <button
                key={plugin.id}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => setActivePluginId(plugin.id)}
                className={`py-3.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 inline-flex items-center gap-2 ${
                  isSelected
                    ? 'border-[#B68D40] text-[#0F3D3E]'
                    : 'border-transparent text-[#64645F] hover:text-[#18181B]'
                }`}
              >
                <span>{plugin.label}</span>
                {badgeCount > 0 && (
                  <span
                    className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-[11px] font-semibold tabular-nums rounded-full bg-[#DC2626] text-white"
                    aria-label={`${badgeCount} مورد خوانده‌نشده`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mounted Active Plugin */}
      <ActiveComponent
        activeWarehouse={warehouse}
        currentUser={currentUser}
        onOpenPrint={onOpenPrint}
      />
    </main>
  );
};
