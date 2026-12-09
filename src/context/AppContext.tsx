import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  addReturnReasonToState,
  addSupplierToState,
  applyStockIn,
  confirmReturnItem,
  confirmSaleItemDelivery,
  confirmTransferItem,
  createCustomerOrder,
  createCustomerReturn,
  createSalesInvoice,
  createTransferVoucher,
  getTodayIsoDate,
  reviewCustomerOrder,
  updateSaleItemPrice,
  type CustomerOrderCreateItemInput,
  type CustomerReturnCreateItemInput,
  type OrderItemReviewDecision,
  type SaleCreateItemInput,
  type StockInInput,
  type TransferCreateItemInput,
} from '../core/domainLogic';
import { eventBus } from '../core/eventBus';
import { dataAdapter } from '../core/storageAdapter';
import type {
  AppState,
  CustomerOrder,
  CustomerReturnDocument,
  Role,
  SalesInvoice,
  TransferVoucher,
  User,
  Warehouse,
} from '../core/types';

const SESSION_USER_KEY = 'mj_trading_session_user_id_v1';

interface AppContextValue {
  state: AppState;
  currentUser: User | null;
  login: (username: string, password: string) => { ok: boolean; error?: string };
  logout: () => void;
  changeOwnPassword: (newPassword: string) => { ok: boolean; error?: string };
  submitForgotPasswordRequest: (username: string, note?: string) => { ok: boolean; error?: string };
  addWarehouse: (name: string, city?: string) => { ok: boolean; error?: string; warehouse?: Warehouse };
  addSupplier: (name: string) => { ok: boolean; error?: string; supplier?: string };
  addReturnReason: (reason: string) => { ok: boolean; error?: string; reason?: string };
  createUser: (params: {
    username: string;
    fullName: string;
    password: string;
    role: Role;
    assignedWarehouseIds: string[];
    mustChangePassword: boolean;
  }) => { ok: boolean; error?: string };
  adminResetUserPassword: (
    userId: string,
    tempPassword: string,
    resolveRequestId?: string,
  ) => { ok: boolean; error?: string };
  updateUserWarehouses: (userId: string, assignedWarehouseIds: string[]) => void;
  submitStockIn: (input: Omit<StockInInput, 'user'>) => { ok: boolean; error?: string };
  submitTransfer: (params: {
    sourceWarehouseId: string;
    destinationWarehouseId: string;
    date: string;
    note?: string;
    items: TransferCreateItemInput[];
    initiatedFromStockIn?: boolean;
  }) => { ok: boolean; error?: string; voucher?: TransferVoucher };
  confirmTransferItemAction: (voucherId: string, itemId: string) => { ok: boolean; error?: string };
  submitSale: (params: {
    sourceWarehouseId: string;
    customerName: string;
    date: string;
    note?: string;
    items: SaleCreateItemInput[];
  }) => { ok: boolean; error?: string; invoice?: SalesInvoice };
  confirmSaleDeliveryAction: (invoiceId: string, itemId: string) => { ok: boolean; error?: string };
  saveSaleItemPriceAction: (
    invoiceId: string,
    itemId: string,
    salePrice: number,
  ) => { ok: boolean; error?: string };
  submitCustomerReturn: (params: {
    receivingWarehouseId: string;
    originalInvoiceId: string;
    date: string;
    reason: string;
    items: CustomerReturnCreateItemInput[];
  }) => { ok: boolean; error?: string; returnDoc?: CustomerReturnDocument };
  confirmReturnItemAction: (returnDocId: string, itemId: string) => { ok: boolean; error?: string };
  submitCustomerOrder: (params: {
    customerName: string;
    date?: string;
    items: CustomerOrderCreateItemInput[];
  }) => { ok: boolean; error?: string; order?: CustomerOrder };
  reviewCustomerOrderAction: (params: {
    orderId: string;
    decisions: OrderItemReviewDecision[];
  }) => {
    ok: boolean;
    error?: string;
    order?: CustomerOrder;
    generatedInvoices?: SalesInvoice[];
  };
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(() => dataAdapter.loadState());
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(SESSION_USER_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    dataAdapter.saveState(state);
  }, [state]);

  const currentUser = useMemo(() => {
    if (!currentUserId) return null;
    return state.users.find((u) => u.id === currentUserId) ?? null;
  }, [state.users, currentUserId]);

  const persistSession = useCallback((userId: string | null) => {
    setCurrentUserId(userId);
    try {
      if (userId) {
        window.localStorage.setItem(SESSION_USER_KEY, userId);
      } else {
        window.localStorage.removeItem(SESSION_USER_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  const login = useCallback(
    (username: string, password: string) => {
      const normalized = username.trim().toLowerCase();
      const found = state.users.find(
        (u) => u.username.toLowerCase() === normalized && u.password === password,
      );
      if (!found) {
        return { ok: false, error: 'نام کاربری یا رمز عبور نادرست است.' };
      }
      persistSession(found.id);
      return { ok: true };
    },
    [state.users, persistSession],
  );

  const logout = useCallback(() => {
    persistSession(null);
  }, [persistSession]);

  const changeOwnPassword = useCallback(
    (newPassword: string) => {
      if (!currentUser) return { ok: false, error: 'کاربر احراز هویت نشده است.' };
      if (newPassword.trim().length < 6) {
        return { ok: false, error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.' };
      }
      if (newPassword === currentUser.password) {
        return { ok: false, error: 'رمز عبور جدید باید با رمز قبلی متفاوت باشد.' };
      }
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === currentUser.id
            ? { ...u, password: newPassword, mustChangePassword: false }
            : u,
        ),
      }));
      return { ok: true };
    },
    [currentUser],
  );

  const submitForgotPasswordRequest = useCallback(
    (username: string, note?: string) => {
      const trimmed = username.trim();
      if (!trimmed) {
        return { ok: false, error: 'لطفاً نام کاربری خود را وارد کنید.' };
      }
      const req = {
        id: `pwdreq-${Date.now()}`,
        username: trimmed,
        note: note?.trim() || undefined,
        requestedAt: getTodayIsoDate(),
        status: 'PENDING' as const,
      };
      setState((prev) => ({
        ...prev,
        passwordResetRequests: [req, ...prev.passwordResetRequests],
      }));
      return { ok: true };
    },
    [],
  );

  const addWarehouse = useCallback(
    (name: string, city?: string) => {
      if (!currentUser || currentUser.role !== 'ADMIN') {
        return { ok: false, error: 'فقط مدیر کل مجاز به ایجاد انبار جدید است.' };
      }
      const trimmed = name.trim();
      if (!trimmed) {
        return { ok: false, error: 'نام انبار را وارد کنید.' };
      }
      if (state.warehouses.some((w) => w.name === trimmed)) {
        return { ok: false, error: 'انباری با این نام از قبل وجود دارد.' };
      }
      const warehouse: Warehouse = {
        id: `wh-${Date.now()}`,
        name: trimmed,
        isCentral: false,
        city: city?.trim() || undefined,
        createdAt: getTodayIsoDate(),
      };
      setState((prev) => ({
        ...prev,
        warehouses: [...prev.warehouses, warehouse],
        users: prev.users.map((u) =>
          u.role === 'ADMIN'
            ? { ...u, assignedWarehouseIds: [...u.assignedWarehouseIds, warehouse.id] }
            : u,
        ),
      }));
      return { ok: true, warehouse };
    },
    [currentUser, state.warehouses],
  );

  const addSupplier = useCallback(
    (name: string) => {
      try {
        const res = addSupplierToState(state, name);
        setState(res.nextState);
        return { ok: true, supplier: res.supplier };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در افزودن فروشنده.',
        };
      }
    },
    [state],
  );

  const addReturnReason = useCallback(
    (reason: string) => {
      try {
        const res = addReturnReasonToState(state, reason);
        setState(res.nextState);
        return { ok: true, reason: res.reason };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در ثبت دلیل عودت.',
        };
      }
    },
    [state],
  );

  const createUser = useCallback(
    (params: {
      username: string;
      fullName: string;
      password: string;
      role: Role;
      assignedWarehouseIds: string[];
      mustChangePassword: boolean;
    }) => {
      if (!currentUser || currentUser.role !== 'ADMIN') {
        return { ok: false, error: 'فقط مدیر کل مجاز به تعریف کاربر است.' };
      }
      const username = params.username.trim();
      const fullName = params.fullName.trim();
      if (!username || !fullName) {
        return { ok: false, error: 'نام کاربری و نام و نام خانوادگی الزامی است.' };
      }
      if (params.password.length < 6) {
        return { ok: false, error: 'رمز عبور اولیه باید حداقل ۶ کاراکتر باشد.' };
      }
      if (state.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
        return { ok: false, error: 'این نام کاربری قبلاً ثبت شده است.' };
      }
      const branchIds =
        params.role === 'ADMIN'
          ? state.warehouses.map((w) => w.id)
          : params.role === 'MARKETER'
            ? []
            : params.assignedWarehouseIds.filter((id) => {
                const w = state.warehouses.find((x) => x.id === id);
                return Boolean(w && !w.isCentral);
              });
      if (params.role === 'BRANCH_USER' && branchIds.length === 0) {
        return { ok: false, error: 'حداقل یک انبار شعبه برای کاربر انتخاب کنید.' };
      }
      const newUser: User = {
        id: `usr-${Date.now()}`,
        username,
        fullName,
        password: params.password,
        role: params.role,
        assignedWarehouseIds: branchIds,
        mustChangePassword: params.mustChangePassword,
        createdAt: getTodayIsoDate(),
      };
      setState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
      }));
      return { ok: true };
    },
    [currentUser, state.users, state.warehouses],
  );

  const adminResetUserPassword = useCallback(
    (userId: string, tempPassword: string, resolveRequestId?: string) => {
      if (!currentUser || currentUser.role !== 'ADMIN') {
        return { ok: false, error: 'دسترسی غیرمجاز.' };
      }
      if (tempPassword.trim().length < 6) {
        return { ok: false, error: 'رمز عبور موقت باید حداقل ۶ کاراکتر باشد.' };
      }
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === userId
            ? { ...u, password: tempPassword.trim(), mustChangePassword: true }
            : u,
        ),
        passwordResetRequests: resolveRequestId
          ? prev.passwordResetRequests.map((r) =>
              r.id === resolveRequestId
                ? { ...r, status: 'RESOLVED', resolvedAt: getTodayIsoDate() }
                : r,
            )
          : prev.passwordResetRequests,
      }));
      return { ok: true };
    },
    [currentUser],
  );

  const updateUserWarehouses = useCallback(
    (userId: string, assignedWarehouseIds: string[]) => {
      if (!currentUser || currentUser.role !== 'ADMIN') return;
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === userId && u.role === 'BRANCH_USER'
            ? { ...u, assignedWarehouseIds }
            : u,
        ),
      }));
    },
    [currentUser],
  );

  const submitStockIn = useCallback(
    (input: Omit<StockInInput, 'user'>) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = applyStockIn(state, { ...input, user: currentUser });
        setState(result.nextState);
        eventBus.publish('STOCK_IN_CREATED', {
          record: result.record,
          batch: result.batch,
        });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در ثبت ورود کالا.',
        };
      }
    },
    [currentUser, state],
  );

  const submitTransfer = useCallback(
    (params: {
      sourceWarehouseId: string;
      destinationWarehouseId: string;
      date: string;
      note?: string;
      items: TransferCreateItemInput[];
      initiatedFromStockIn?: boolean;
    }) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = createTransferVoucher(state, { ...params, user: currentUser });
        setState(result.nextState);
        eventBus.publish('TRANSFER_CREATED', { voucher: result.voucher });
        return { ok: true, voucher: result.voucher };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در ثبت حواله بین انبارها.',
        };
      }
    },
    [currentUser, state],
  );

  const confirmTransferItemAction = useCallback(
    (voucherId: string, itemId: string) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = confirmTransferItem(state, {
          voucherId,
          itemId,
          user: currentUser,
        });
        setState(result.nextState);
        const confirmedItem = result.voucher.items.find((i) => i.id === itemId);
        if (confirmedItem) {
          eventBus.publish('TRANSFER_ITEM_CONFIRMED', {
            voucher: result.voucher,
            item: confirmedItem,
          });
        }
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در تایید وصول کالا.',
        };
      }
    },
    [currentUser, state],
  );

  const submitSale = useCallback(
    (params: {
      sourceWarehouseId: string;
      customerName: string;
      date: string;
      note?: string;
      items: SaleCreateItemInput[];
    }) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = createSalesInvoice(state, { ...params, user: currentUser });
        setState(result.nextState);
        eventBus.publish('SALE_CREATED', { invoice: result.invoice });
        return { ok: true, invoice: result.invoice };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در ثبت فاکتور فروش.',
        };
      }
    },
    [currentUser, state],
  );

  const confirmSaleDeliveryAction = useCallback(
    (invoiceId: string, itemId: string) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = confirmSaleItemDelivery(state, {
          invoiceId,
          itemId,
          user: currentUser,
        });
        setState(result.nextState);
        const deliveredItem = result.invoice.items.find((i) => i.id === itemId);
        if (deliveredItem) {
          eventBus.publish('SALE_ITEM_DELIVERED', {
            invoice: result.invoice,
            item: deliveredItem,
          });
        }
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در تایید تحویل به مشتری.',
        };
      }
    },
    [currentUser, state],
  );

  const saveSaleItemPriceAction = useCallback(
    (invoiceId: string, itemId: string, salePrice: number) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const nextState = updateSaleItemPrice(state, {
          invoiceId,
          itemId,
          salePrice,
          user: currentUser,
        });
        setState(nextState);
        eventBus.publish('SALE_PRICE_UPDATED', { invoiceId, itemId, salePrice });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در ثبت قیمت فروش.',
        };
      }
    },
    [currentUser, state],
  );

  const submitCustomerReturn = useCallback(
    (params: {
      receivingWarehouseId: string;
      originalInvoiceId: string;
      date: string;
      reason: string;
      items: CustomerReturnCreateItemInput[];
    }) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = createCustomerReturn(state, { ...params, user: currentUser });
        setState(result.nextState);
        eventBus.publish('RETURN_CREATED', { returnDoc: result.returnDoc });
        return { ok: true, returnDoc: result.returnDoc };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در ثبت سند عودت از خریدار.',
        };
      }
    },
    [currentUser, state],
  );

  const confirmReturnItemAction = useCallback(
    (returnDocId: string, itemId: string) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = confirmReturnItem(state, {
          returnDocId,
          itemId,
          user: currentUser,
        });
        setState(result.nextState);
        eventBus.publish('RETURN_ITEM_CONFIRMED', {
          returnDoc: result.returnDoc,
          item: result.item,
        });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در تایید وصول عودتی.',
        };
      }
    },
    [currentUser, state],
  );

  const submitCustomerOrder = useCallback(
    (params: {
      customerName: string;
      date?: string;
      items: CustomerOrderCreateItemInput[];
    }) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = createCustomerOrder(state, { ...params, user: currentUser });
        setState(result.nextState);
        eventBus.publish('ORDER_SUBMITTED', { order: result.order });
        return { ok: true, order: result.order };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در ثبت سفارش.',
        };
      }
    },
    [currentUser, state],
  );

  const reviewCustomerOrderAction = useCallback(
    (params: { orderId: string; decisions: OrderItemReviewDecision[] }) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = reviewCustomerOrder(state, { ...params, user: currentUser });
        setState(result.nextState);
        eventBus.publish('ORDER_REVIEWED', {
          order: result.order,
          generatedInvoices: result.generatedInvoices,
        });
        for (const inv of result.generatedInvoices) {
          eventBus.publish('SALE_CREATED', { invoice: inv });
        }
        return {
          ok: true,
          order: result.order,
          generatedInvoices: result.generatedInvoices,
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در بررسی و صدور فاکتور فروش.',
        };
      }
    },
    [currentUser, state],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      currentUser,
      login,
      logout,
      changeOwnPassword,
      submitForgotPasswordRequest,
      addWarehouse,
      addSupplier,
      addReturnReason,
      createUser,
      adminResetUserPassword,
      updateUserWarehouses,
      submitStockIn,
      submitTransfer,
      confirmTransferItemAction,
      submitSale,
      confirmSaleDeliveryAction,
      saveSaleItemPriceAction,
      submitCustomerReturn,
      confirmReturnItemAction,
      submitCustomerOrder,
      reviewCustomerOrderAction,
    }),
    [
      state,
      currentUser,
      login,
      logout,
      changeOwnPassword,
      submitForgotPasswordRequest,
      addWarehouse,
      addSupplier,
      addReturnReason,
      createUser,
      adminResetUserPassword,
      updateUserWarehouses,
      submitStockIn,
      submitTransfer,
      confirmTransferItemAction,
      submitSale,
      confirmSaleDeliveryAction,
      saveSaleItemPriceAction,
      submitCustomerReturn,
      confirmReturnItemAction,
      submitCustomerOrder,
      reviewCustomerOrderAction,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
