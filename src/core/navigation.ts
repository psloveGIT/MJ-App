export type AppRoute =
  | { view: 'HOME' }
  | { view: 'BRANCH_LIST' }
  | { view: 'ORDER_ENTRY' }
  | { view: 'CUSTOMERS' }
  | { view: 'CHECKS_DOCS' }
  | { view: 'MARKETER_CARTABLE' }
  | { view: 'WAREHOUSE_HUB'; warehouseId: string }
  | { view: 'MODULE'; warehouseId: string; pluginId: string };

export function areRoutesEqual(a: AppRoute, b: AppRoute): boolean {
  if (a.view !== b.view) return false;
  if (a.view === 'WAREHOUSE_HUB' && b.view === 'WAREHOUSE_HUB') {
    return a.warehouseId === b.warehouseId;
  }
  if (a.view === 'MODULE' && b.view === 'MODULE') {
    return a.warehouseId === b.warehouseId && a.pluginId === b.pluginId;
  }
  return true;
}

export function createInitialNavStack(): AppRoute[] {
  return [{ view: 'HOME' }];
}

export function getCurrentRoute(stack: AppRoute[]): AppRoute {
  return stack[stack.length - 1] ?? { view: 'HOME' };
}

export function canGoBack(stack: AppRoute[]): boolean {
  if (stack.length <= 1) return false;
  const current = getCurrentRoute(stack);
  return current.view !== 'HOME';
}

export function pushRoute(stack: AppRoute[], next: AppRoute): AppRoute[] {
  const current = getCurrentRoute(stack);
  if (areRoutesEqual(current, next)) {
    return stack;
  }
  if (next.view === 'HOME') {
    return [{ view: 'HOME' }];
  }
  return [...stack, next];
}

export function goBackRoute(stack: AppRoute[]): AppRoute[] {
  if (stack.length <= 1) {
    return [{ view: 'HOME' }];
  }
  return stack.slice(0, -1);
}

export function goHomeRoute(): AppRoute[] {
  return [{ view: 'HOME' }];
}
