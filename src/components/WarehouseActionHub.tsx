import React, { useMemo } from 'react';
import {
  Boxes,
  Inbox,
  PackagePlus,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { moduleRegistry } from '../core/moduleRegistry';
import type { User, Warehouse } from '../core/types';

interface WarehouseActionHubProps {
  warehouse: Warehouse;
  currentUser: User;
  onSelectPlugin: (pluginId: string) => void;
}

const PLUGIN_ICON_MAP: Record<string, LucideIcon> = {
  'stock-in': PackagePlus,
  'inventory-out': Boxes,
  cartable: Inbox,
  'profit-loss': TrendingUp,
  users: Users,
};

export const WarehouseActionHub: React.FC<WarehouseActionHubProps> = ({
  warehouse,
  currentUser,
  onSelectPlugin,
}) => {
  const { state } = useApp();

  // Dynamically read permitted action boxes from moduleRegistry (no hardcoded tab JSX)
  const activePlugins = useMemo(
    () => moduleRegistry.getActivePlugins(currentUser, warehouse),
    [currentUser, warehouse],
  );

  return (
    <main className="no-print min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-4xl space-y-8 text-center">
        <div>
          <h1 className="text-2xl font-bold text-[#18181B]">{warehouse.name}</h1>
          <p className="text-sm text-[#64645F] mt-1.5">
            بخش عملیاتی مورد نظر را انتخاب کنید
          </p>
        </div>

        <div className="flex flex-wrap items-stretch justify-center gap-5">
          {activePlugins.map((plugin) => {
            const Icon = PLUGIN_ICON_MAP[plugin.id] ?? Boxes;
            const badgeCount = plugin.getBadgeCount
              ? plugin.getBadgeCount(state, warehouse.id, currentUser)
              : 0;

            return (
              <button
                key={plugin.id}
                type="button"
                onClick={() => onSelectPlugin(plugin.id)}
                className="relative w-full sm:w-[250px] rounded-2xl p-8 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-sm flex flex-col items-center justify-center gap-3.5 min-h-[168px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]"
              >
                {badgeCount > 0 && (
                  <span
                    className="absolute -top-2.5 -left-2.5 inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-bold tabular-nums rounded-full bg-[#DC2626] text-white border-2 border-[#F8F7F4]"
                    aria-label={`${badgeCount} مورد خوانده‌نشده در ${plugin.label}`}
                  >
                    {badgeCount}
                  </span>
                )}

                <Icon className="w-9 h-9" aria-hidden="true" />
                <span className="text-lg font-bold">{plugin.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </main>
  );
};
