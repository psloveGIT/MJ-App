import { getCartableBadgeCount } from './domainLogic';
import type { AppModulePlugin, User, Warehouse } from './types';
import { CartablePlugin } from '../plugins/CartablePlugin';
import { InventoryOutPlugin } from '../plugins/InventoryOutPlugin';
import { ProfitLossPlugin } from '../plugins/ProfitLossPlugin';
import { StockInPlugin } from '../plugins/StockInPlugin';
import { UsersPlugin } from '../plugins/UsersPlugin';

class ModuleRegistry {
  private plugins: AppModulePlugin[] = [];

  register(plugin: AppModulePlugin): void {
    const exists = this.plugins.some((p) => p.id === plugin.id);
    if (!exists) {
      this.plugins.push(plugin);
      this.plugins.sort((a, b) => a.order - b.order);
    }
  }

  getAllPluginsForWarehouse(warehouse: Warehouse): AppModulePlugin[] {
    return this.plugins.filter((plugin) => {
      if (plugin.warehouseScope === 'CENTRAL_ONLY' && !warehouse.isCentral) {
        return false;
      }
      return true;
    });
  }

  getActivePlugins(user: User, warehouse: Warehouse): AppModulePlugin[] {
    return this.getAllPluginsForWarehouse(warehouse).filter((plugin) =>
      plugin.allowedRoles.includes(user.role),
    );
  }

  getPluginById(id: string): AppModulePlugin | undefined {
    return this.plugins.find((p) => p.id === id);
  }
}

export const moduleRegistry = new ModuleRegistry();

// Register the 5 core workspace plugins in exact requested hub order
moduleRegistry.register({
  id: 'stock-in',
  label: 'ورود کالا',
  order: 1,
  allowedRoles: ['ADMIN', 'BRANCH_USER'],
  warehouseScope: 'ALL',
  component: StockInPlugin,
});

moduleRegistry.register({
  id: 'inventory-out',
  label: 'موجودی و خروج کالا',
  order: 2,
  allowedRoles: ['ADMIN', 'BRANCH_USER'],
  warehouseScope: 'ALL',
  component: InventoryOutPlugin,
});

moduleRegistry.register({
  id: 'cartable',
  label: 'کارتابل',
  order: 3,
  allowedRoles: ['ADMIN', 'BRANCH_USER'],
  warehouseScope: 'ALL',
  getBadgeCount: (state, warehouseId) => getCartableBadgeCount(state, warehouseId),
  component: CartablePlugin,
});

moduleRegistry.register({
  id: 'profit-loss',
  label: 'گزارش سود و زیان',
  order: 4,
  allowedRoles: ['ADMIN'],
  warehouseScope: 'CENTRAL_ONLY',
  component: ProfitLossPlugin,
});

moduleRegistry.register({
  id: 'users',
  label: 'مدیریت کاربران',
  order: 5,
  allowedRoles: ['ADMIN'],
  warehouseScope: 'CENTRAL_ONLY',
  component: UsersPlugin,
});
