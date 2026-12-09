import React, { useEffect, useMemo, useState } from 'react';
import { LoginScreen } from './components/LoginScreen';
import { PasswordChangeGate } from './components/PasswordChangeGate';
import { PrintDocumentModal } from './components/PrintDocumentModal';
import { TopNav, type TopSection } from './components/TopNav';
import { WarehouseSelectorGrid } from './components/WarehouseSelectorGrid';
import { WarehouseWorkspace } from './components/WarehouseWorkspace';
import { AppProvider, useApp } from './context/AppContext';
import { canUserAccessWarehouse, getCartableBadgeCount } from './core/domainLogic';
import type { PrintDocument } from './core/types';

const AuthenticatedShell: React.FC = () => {
  const { state, currentUser, logout } = useApp();
  const [activeSection, setActiveSection] = useState<TopSection>('CENTRAL');
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [printDocument, setPrintDocument] = useState<PrintDocument | null>(null);

  const centralWarehouse = useMemo(
    () => state.warehouses.find((w) => w.isCentral) ?? state.warehouses[0],
    [state.warehouses],
  );

  // Sync default navigation scope when user logs in or switches role
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === 'ADMIN') {
      setActiveSection('CENTRAL');
      setSelectedBranchId(null);
    } else {
      setActiveSection('BRANCHES');
      const accessibleBranches = state.warehouses.filter(
        (w) => !w.isCentral && canUserAccessWarehouse(currentUser, w),
      );
      setSelectedBranchId(
        accessibleBranches.length === 1 ? accessibleBranches[0].id : null,
      );
    }
  }, [currentUser?.id, currentUser?.role]);

  if (!currentUser) {
    return <LoginScreen />;
  }

  // Mandatory First-Login Password Change Gate
  if (currentUser.mustChangePassword) {
    return <PasswordChangeGate />;
  }

  const isAdmin = currentUser.role === 'ADMIN';
  const effectiveSection: TopSection = isAdmin ? activeSection : 'BRANCHES';

  const branchPendingTotal = state.warehouses
    .filter((w) => !w.isCentral && canUserAccessWarehouse(currentUser, w))
    .reduce((sum, w) => sum + getCartableBadgeCount(state, w.id), 0);

  const selectedBranchWarehouse = selectedBranchId
    ? state.warehouses.find(
        (w) =>
          w.id === selectedBranchId &&
          !w.isCentral &&
          canUserAccessWarehouse(currentUser, w),
      ) ?? null
    : null;

  const accessibleBranchCount = state.warehouses.filter(
    (w) => !w.isCentral && canUserAccessWarehouse(currentUser, w),
  ).length;

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#18181B]">
      <TopNav
        currentUser={currentUser}
        activeSection={effectiveSection}
        onSelectSection={(sec) => {
          if (sec === 'CENTRAL' && !isAdmin) return;
          setActiveSection(sec);
          if (sec === 'BRANCHES') {
            setSelectedBranchId(null);
          }
        }}
        onLogout={() => {
          setPrintDocument(null);
          logout();
        }}
        branchPendingTotal={branchPendingTotal}
      />

      {effectiveSection === 'CENTRAL' && isAdmin && centralWarehouse ? (
        <WarehouseWorkspace
          warehouse={centralWarehouse}
          currentUser={currentUser}
          showBackToBranches={false}
          onBackToBranches={() => setActiveSection('BRANCHES')}
          onOpenPrint={setPrintDocument}
        />
      ) : selectedBranchWarehouse ? (
        <WarehouseWorkspace
          warehouse={selectedBranchWarehouse}
          currentUser={currentUser}
          showBackToBranches={isAdmin || accessibleBranchCount > 1}
          onBackToBranches={() => setSelectedBranchId(null)}
          onOpenPrint={setPrintDocument}
        />
      ) : (
        <WarehouseSelectorGrid
          onEnterWarehouse={(wh) => setSelectedBranchId(wh.id)}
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
