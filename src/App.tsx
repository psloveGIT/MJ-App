import React, { useEffect, useMemo, useState } from 'react';
import { GlobalHeader } from './components/GlobalHeader';
import { HomeHubScreen } from './components/HomeHubScreen';
import { LoginScreen } from './components/LoginScreen';
import { ModuleScreenShell } from './components/ModuleScreenShell';
import { PasswordChangeGate } from './components/PasswordChangeGate';
import { PrintDocumentModal } from './components/PrintDocumentModal';
import { WarehouseActionHub } from './components/WarehouseActionHub';
import { WarehouseSelectorGrid } from './components/WarehouseSelectorGrid';
import { AppProvider, useApp } from './context/AppContext';
import {
  canUserAccessBranchesHub,
  canUserAccessOrderEntry,
  canUserAccessWarehouse,
  getCartableBadgeCount,
} from './core/domainLogic';
import { moduleRegistry } from './core/moduleRegistry';
import {
  canGoBack,
  createInitialNavStack,
  getCurrentRoute,
  goBackRoute,
  goHomeRoute,
  pushRoute,
  type AppRoute,
} from './core/navigation';
import type { PrintDocument } from './core/types';

const AuthenticatedShell: React.FC = () => {
  const { state, currentUser, logout } = useApp();
  const [navStack, setNavStack] = useState<AppRoute[]>(createInitialNavStack);
  const [printDocument, setPrintDocument] = useState<PrintDocument | null>(null);

  const centralWarehouse = useMemo(
    () => state.warehouses.find((w) => w.isCentral) ?? state.warehouses[0],
    [state.warehouses],
  );

  // Reset navigation stack to Home screen whenever the authenticated user changes
  useEffect(() => {
    setNavStack(createInitialNavStack());
  }, [currentUser?.id]);

  if (!currentUser) {
    return <LoginScreen />;
  }

  // Mandatory First-Login Password Change Gate
  if (currentUser.mustChangePassword) {
    return <PasswordChangeGate />;
  }

  const currentRoute = getCurrentRoute(navStack);

  const navigateTo = (next: AppRoute) => {
    // Enforce strict RBAC guards before pushing any route
    if (next.view === 'BRANCH_LIST' && !canUserAccessBranchesHub(currentUser)) {
      return;
    }
    if (next.view === 'ORDER_ENTRY' && !canUserAccessOrderEntry(currentUser)) {
      return;
    }
    if (next.view === 'WAREHOUSE_HUB' || next.view === 'MODULE') {
      const targetWh = state.warehouses.find((w) => w.id === next.warehouseId);
      if (!targetWh || !canUserAccessWarehouse(currentUser, targetWh)) {
        return;
      }
    }
    setNavStack((prev) => pushRoute(prev, next));
  };

  const handleBack = () => {
    setNavStack((prev) => goBackRoute(prev));
  };

  const handleHome = () => {
    setNavStack(goHomeRoute());
  };

  const centralPendingCount =
    currentUser.role === 'ADMIN' && centralWarehouse
      ? getCartableBadgeCount(state, centralWarehouse.id)
      : 0;

  const branchPendingTotal = canUserAccessBranchesHub(currentUser)
    ? state.warehouses
        .filter((w) => !w.isCentral && canUserAccessWarehouse(currentUser, w))
        .reduce((sum, w) => sum + getCartableBadgeCount(state, w.id), 0)
    : 0;

  const activeWarehouse =
    currentRoute.view === 'WAREHOUSE_HUB' || currentRoute.view === 'MODULE'
      ? state.warehouses.find((w) => w.id === currentRoute.warehouseId) ?? null
      : null;

  const orderEntryPlugin = moduleRegistry.getGlobalPluginById('order-entry');
  const OrderEntryComponent = orderEntryPlugin?.component ?? null;

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#18181B]">
      <GlobalHeader
        currentUser={currentUser}
        currentRoute={currentRoute}
        canBack={canGoBack(navStack)}
        onNavigate={navigateTo}
        onBack={handleBack}
        onHome={handleHome}
        onLogout={() => {
          setPrintDocument(null);
          logout();
        }}
      />

      {currentRoute.view === 'HOME' && centralWarehouse && (
        <HomeHubScreen
          currentUser={currentUser}
          centralWarehouseId={centralWarehouse.id}
          centralPendingCount={centralPendingCount}
          branchPendingTotal={branchPendingTotal}
          onEnterCentral={(warehouseId) =>
            navigateTo({ view: 'WAREHOUSE_HUB', warehouseId })
          }
          onEnterBranches={() => navigateTo({ view: 'BRANCH_LIST' })}
          onEnterOrderEntry={() => navigateTo({ view: 'ORDER_ENTRY' })}
        />
      )}

      {currentRoute.view === 'ORDER_ENTRY' &&
        canUserAccessOrderEntry(currentUser) &&
        OrderEntryComponent && (
          <OrderEntryComponent
            currentUser={currentUser}
            onOpenPrint={setPrintDocument}
          />
        )}

      {currentRoute.view === 'BRANCH_LIST' && canUserAccessBranchesHub(currentUser) && (
        <WarehouseSelectorGrid
          onEnterWarehouse={(wh) =>
            navigateTo({ view: 'WAREHOUSE_HUB', warehouseId: wh.id })
          }
        />
      )}

      {currentRoute.view === 'WAREHOUSE_HUB' && activeWarehouse && (
        <WarehouseActionHub
          warehouse={activeWarehouse}
          currentUser={currentUser}
          onSelectPlugin={(pluginId) =>
            navigateTo({
              view: 'MODULE',
              warehouseId: activeWarehouse.id,
              pluginId,
            })
          }
        />
      )}

      {currentRoute.view === 'MODULE' && activeWarehouse && (
        <ModuleScreenShell
          warehouse={activeWarehouse}
          pluginId={currentRoute.pluginId}
          currentUser={currentUser}
          onOpenPrint={setPrintDocument}
        />
      )}

      {printDocument && (
        <PrintDocumentModal
          document={printDocument}
          currentUser={currentUser}
          onClose={() => setPrintDocument(null)}
        />
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AuthenticatedShell />
    </AppProvider>
  );
}
