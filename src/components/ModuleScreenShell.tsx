import React from 'react';
import { moduleRegistry } from '../core/moduleRegistry';
import type { PrintDocument, User, Warehouse } from '../core/types';

interface ModuleScreenShellProps {
  warehouse: Warehouse;
  pluginId: string;
  currentUser: User;
  onOpenPrint: (doc: PrintDocument) => void;
}

export const ModuleScreenShell: React.FC<ModuleScreenShellProps> = ({
  warehouse,
  pluginId,
  currentUser,
  onOpenPrint,
}) => {
  const activePlugins = moduleRegistry.getActivePlugins(currentUser, warehouse);
  const plugin = activePlugins.find((p) => p.id === pluginId);

  if (!plugin) {
    return (
      <main className="no-print max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-center text-sm text-[#DC2626]">
          شما به این بخش دسترسی ندارید.
        </div>
      </main>
    );
  }

  const PluginComponent = plugin.component;

  return (
    <main className="no-print max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E6E4DD]">
        <div>
          <div className="text-xs text-[#64645F]">{warehouse.name}</div>
          <h1 className="text-xl font-bold text-[#18181B] mt-0.5">{plugin.label}</h1>
        </div>
      </div>

      <PluginComponent
        activeWarehouse={warehouse}
        currentUser={currentUser}
        onOpenPrint={onOpenPrint}
      />
    </main>
  );
};
