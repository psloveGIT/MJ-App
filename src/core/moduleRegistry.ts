import {
  getCartableBadgeCount,
  getMarketerCartableBadgeCount,
} from './domainLogic';
import type {
  AppModulePlugin,
  GlobalModulePlugin,
  User,
  Warehouse,
} from './types';
import { ChecksDocsPlugin } from '../modules/checks-docs/ChecksDocsPlugin';
import { CustomersPlugin } from '../modules/customers/CustomersPlugin';
import { MarketerCartablePlugin } from '../modules/marketer-cartable/MarketerCartablePlugin';
import { OrderEntryPlugin } from '../modules/order-entry/OrderEntryPlugin';
import { CartablePlugin } from '../plugins/CartablePlugin';
import { InventoryOutPlugin } from '../plugins/InventoryOutPlugin';
import { ProfitLossPlugin } from '../plugins/ProfitLossPlugin';
import { StockInPlugin } from '../plugins/StockInPlugin';
import { UsersPlugin } from '../plugins/UsersPlugin';

class ModuleRegistry {
  private plugins: AppModulePlugin[] = [];
  private globalPlugins: GlobalModulePlugin[] = [];

  register(plugin: AppModulePlugin): void {
    const exists = this.plugins.some((p) => p.id === plugin.id);
    if (!exists) {
      this.plugins.push(plugin);
      this.plugins.sort((a, b) => a.order - b.order);
    }
  }

  registerGlobal(plugin: GlobalModulePlugin): void {
    const exists = this.globalPlugins.some((p) => p.id === plugin.id);
    if (!exists) {
      this.globalPlugins.push(plugin);
      this.globalPlugins.sort((a, b) => a.order - b.order);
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

  getGlobalPlugins(user: User): GlobalModulePlugin[] {
    return this.globalPlugins.filter((p) => p.allowedRoles.includes(user.role));
  }

  getGlobalPluginById(id: string): GlobalModulePlugin | undefined {
    return this.globalPlugins.find((p) => p.id === id);
  }
}

export const moduleRegistry = new ModuleRegistry();

// Register the 5 warehouse workspace plugins in exact hub order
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

// Register Global Plugins (Home Screen & Main Menu)
moduleRegistry.registerGlobal({
  id: 'order-entry',
  label: 'ثبت سفارش',
  order: 1,
  allowedRoles: ['MARKETER', 'ADMIN'],
  warehouseScope: 'GLOBAL',
  component: OrderEntryPlugin,
});

moduleRegistry.registerGlobal({
  id: 'customers',
  label: 'مشتریان',
  order: 2,
  allowedRoles: ['ADMIN'],
  warehouseScope: 'GLOBAL',
  component: CustomersPlugin,
});

moduleRegistry.registerGlobal({
  id: 'checks-docs',
  label: 'کارتابل چک و اسناد',
  order: 3,
  allowedRoles: ['ADMIN', 'BRANCH_USER', 'MARKETER'],
  warehouseScope: 'GLOBAL',
  component: ChecksDocsPlugin,
});

moduleRegistry.registerGlobal({
  id: 'marketer-cartable',
  label: 'کارتابل بازاریاب',
  order: 4,
  allowedRoles: ['MARKETER', 'ADMIN'],
  warehouseScope: 'GLOBAL',
  getBadgeCount: (state, user) => getMarketerCartableBadgeCount(state, user),
  component: MarketerCartablePlugin,
});
