import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  acknowledgeCustomerReturn,
  addCustomerToState,
  addProductToCatalog,
  addReturnReasonToState,
  addSupplierToState,
  addUnitToState,
  applyStockIn,
  confirmCheckDocReceipt,
  confirmInvoiceCashCollected,
  confirmReturnItem,
  confirmSaleItemDelivery,
  confirmTransferItem,
  createCheckDoc,
  createCustomerOrder,
  createCustomerReturn,
  createSalesInvoice,
  createTransferVoucher,
  deleteCustomerFromState,
  deleteProductFromState,
  deleteRejectedOrder,
  deleteReturnReasonFromState,
  deleteSupplierFromState,
  deleteUnitFromState,
  getTodayShamsiDate,
  renameProductInState,
  renameReturnReasonInState,
  renameSupplierInState,
  renameUnitInState,
  resubmitRejectedOrder,
  reviewCustomerOrder,
  updateCustomerInState,
  updateSaleItemPrice,
  type CustomerOrderCreateItemInput,
  type CustomerReturnCreateItemInput,
  type OrderItemReviewDecision,
  type ResubmitOrderItemEdit,
  type SaleCreateItemInput,
  type StockInInput,
  type TransferCreateItemInput,
} from '../core/domainLogic';
import { eventBus } from '../core/eventBus';
import { dataAdapter } from '../core/storageAdapter';
import type {
  AppState,
  CheckDocRecord,
  CheckDocType,
  Customer,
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
  addWarehouse: (
    name: string,
    code: string,
    city?: string,
  ) => { ok: boolean; error?: string; warehouse?: Warehouse };
  // Master-list CRUD actions
  addProduct: (name: string) => { ok: boolean; error?: string; product?: string };
  renameProduct: (oldName: string, newName: string) => { ok: boolean; error?: string; product?: string };
  deleteProduct: (name: string) => { ok: boolean; error?: string };
  addSupplier: (name: string) => { ok: boolean; error?: string; supplier?: string };
  renameSupplier: (oldName: string, newName: string) => { ok: boolean; error?: string; supplier?: string };
  deleteSupplier: (name: string) => { ok: boolean; error?: string };
  addReturnReason: (reason: string) => { ok: boolean; error?: string; reason?: string };
  renameReturnReason: (oldReason: string, newReason: string) => { ok: boolean; error?: string; reason?: string };
  deleteReturnReason: (reason: string) => { ok: boolean; error?: string };
  addUnit: (unit: string) => { ok: boolean; error?: string; unit?: string };
  renameUnit: (oldUnit: string, newUnit: string) => { ok: boolean; error?: string; unit?: string };
  deleteUnit: (unit: string) => { ok: boolean; error?: string };
  addCustomer: (params: {
    name: string;
    shortCode: string;
    phone: string;
    address: string;
  }) => { ok: boolean; error?: string; customer?: Customer };
  updateCustomer: (params: {
    id: string;
    name: string;
    shortCode: string;
    phone: string;
    address: string;
  }) => { ok: boolean; error?: string; customer?: Customer };
  deleteCustomer: (customerId: string) => { ok: boolean; error?: string };
  // Users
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
  // Inventory & Transactions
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
    customerId?: string;
    customerShortCode?: string;
    customerName: string;
    customerPhone?: string;
    customerAddress?: string;
    paymentTermDays?: number;
    requestedDeliveryDate?: string;
    deliveryTimeWindow?: string;
    date: string;
    note?: string;
    items: SaleCreateItemInput[];
  }) => { ok: boolean; error?: string; invoice?: SalesInvoice };
  confirmSaleDeliveryAction: (
    invoiceId: string,
    itemId: string,
    actualDeliveryDate?: string,
    actualDeliveryTime?: string,
  ) => { ok: boolean; error?: string };
  confirmInvoiceCashCollectedAction: (invoiceId: string) => { ok: boolean; error?: string };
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
  acknowledgeCustomerReturnAction: (returnDocId: string) => { ok: boolean; error?: string };
  submitCustomerOrder: (params: {
    customerId?: string;
    customerShortCode?: string;
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    paymentTermDays: number;
    requestedDeliveryDate: string;
    deliveryTimeWindow: string;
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
  deleteRejectedOrderAction: (orderId: string) => { ok: boolean; error?: string };
  resubmitRejectedOrderAction: (params: {
    orderId: string;
    paymentTermDays: number;
    requestedDeliveryDate: string;
    deliveryTimeWindow: string;
    items: ResubmitOrderItemEdit[];
  }) => { ok: boolean; error?: string; order?: CustomerOrder };
  submitCheckDoc: (params: {
    type: CheckDocType;
    description: string;
    documentNumber?: string;
    docDate?: string;
    amount?: number | null;
    destinationWarehouseId: string;
    sentDate: string;
  }) => { ok: boolean; error?: string; doc?: CheckDocRecord };
  confirmCheckDocReceiptAction: (docId: string) => { ok: boolean; error?: string };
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
        requestedAt: getTodayShamsiDate(),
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
    (name: string, code: string, city?: string) => {
      if (!currentUser || currentUser.role !== 'ADMIN') {
        return { ok: false, error: 'فقط مدیر کل مجاز به ایجاد انبار جدید است.' };
      }
      const trimmed = name.trim();
      if (!trimmed) {
        return { ok: false, error: 'نام انبار را وارد کنید.' };
      }
      const cleanCode = (code ?? '').trim().toUpperCase();
      if (!/^[A-Z]{2,3}$/.test(cleanCode)) {
        return {
          ok: false,
          error: 'کد اختصاری انبار باید ۲ یا ۳ حرف انگلیسی بزرگ باشد (مثلاً SH یا TEH).',
        };
      }
      if (state.warehouses.some((w) => w.name === trimmed)) {
        return { ok: false, error: 'انباری با این نام از قبل وجود دارد.' };
      }
      if (state.warehouses.some((w) => w.code.toUpperCase() === cleanCode)) {
        return { ok: false, error: `کد اختصاری ${cleanCode} قبلاً برای انبار دیگری ثبت شده است.` };
      }
      const headerLabel = trimmed.startsWith('انبار ')
        ? trimmed.replace(/^انبار\s+/, 'موجودی ')
        : `موجودی ${trimmed}`;
      const warehouse: Warehouse = {
        id: `wh-${Date.now()}`,
        name: trimmed,
        code: cleanCode,
        columnHeader: headerLabel,
        isCentral: false,
        city: city?.trim() || undefined,
        createdAt: getTodayShamsiDate(),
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

  // Master-List CRUD wrappers
  const addProduct = useCallback(
    (name: string) => {
      try {
        const res = addProductToCatalog(state, name);
        setState(res.nextState);
        return { ok: true, product: res.product };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در افزودن محصول.' };
      }
    },
    [state],
  );

  const renameProduct = useCallback(
    (oldName: string, newName: string) => {
      try {
        const res = renameProductInState(state, oldName, newName);
        setState(res.nextState);
        return { ok: true, product: res.product };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در ویرایش نام محصول.' };
      }
    },
    [state],
  );

  const deleteProduct = useCallback(
    (name: string) => {
      try {
        const next = deleteProductFromState(state, name);
        setState(next);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در حذف محصول.' };
      }
    },
    [state],
  );

  const addSupplier = useCallback(
    (name: string) => {
      try {
        const res = addSupplierToState(state, name);
        setState(res.nextState);
        return { ok: true, supplier: res.supplier };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در افزودن فروشنده.' };
      }
    },
    [state],
  );

  const renameSupplier = useCallback(
    (oldName: string, newName: string) => {
      try {
        const res = renameSupplierInState(state, oldName, newName);
        setState(res.nextState);
        return { ok: true, supplier: res.supplier };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در ویرایش فروشنده.' };
      }
    },
    [state],
  );

  const deleteSupplier = useCallback(
    (name: string) => {
      try {
        setState(deleteSupplierFromState(state, name));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در حذف فروشنده.' };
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
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در ثبت دلیل عودت.' };
      }
    },
    [state],
  );

  const renameReturnReason = useCallback(
    (oldReason: string, newReason: string) => {
      try {
        const res = renameReturnReasonInState(state, oldReason, newReason);
        setState(res.nextState);
        return { ok: true, reason: res.reason };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در ویرایش دلیل عودت.' };
      }
    },
    [state],
  );

  const deleteReturnReason = useCallback(
    (reason: string) => {
      try {
        setState(deleteReturnReasonFromState(state, reason));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در حذف دلیل عودت.' };
      }
    },
    [state],
  );

  const addUnit = useCallback(
    (unit: string) => {
      try {
        const res = addUnitToState(state, unit);
        setState(res.nextState);
        return { ok: true, unit: res.unit };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در افزودن واحد.' };
      }
    },
    [state],
  );

  const renameUnit = useCallback(
    (oldUnit: string, newUnit: string) => {
      try {
        const res = renameUnitInState(state, oldUnit, newUnit);
        setState(res.nextState);
        return { ok: true, unit: res.unit };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در ویرایش واحد.' };
      }
    },
    [state],
  );

  const deleteUnit = useCallback(
    (unit: string) => {
      try {
        setState(deleteUnitFromState(state, unit));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'خطا در حذف واحد.' };
      }
    },
    [state],
  );

  const addCustomer = useCallback(
    (params: { name: string; shortCode: string; phone: string; address: string }) => {
      try {
        const res = addCustomerToState(state, params);
        setState(res.nextState);
        eventBus.publish('CUSTOMER_CREATED', { customer: res.customer });
        return { ok: true, customer: res.customer };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در ثبت خریدار جدید.',
        };
      }
    },
    [state],
  );

  const updateCustomer = useCallback(
    (params: { id: string; name: string; shortCode: string; phone: string; address: string }) => {
      try {
        const res = updateCustomerInState(state, params);
        setState(res.nextState);
        return { ok: true, customer: res.customer };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در ویرایش مشخصات خریدار.',
        };
      }
    },
    [state],
  );

  const deleteCustomer = useCallback(
    (customerId: string) => {
      try {
        const next = deleteCustomerFromState(state, customerId);
        setState(next);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در حذف خریدار.',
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
        createdAt: getTodayShamsiDate(),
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
                ? { ...r, status: 'RESOLVED', resolvedAt: getTodayShamsiDate() }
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
      customerId?: string;
      customerShortCode?: string;
      customerName: string;
      customerPhone?: string;
      customerAddress?: string;
      paymentTermDays?: number;
      requestedDeliveryDate?: string;
      deliveryTimeWindow?: string;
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
    (
      invoiceId: string,
      itemId: string,
      actualDeliveryDate?: string,
      actualDeliveryTime?: string,
    ) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = confirmSaleItemDelivery(state, {
          invoiceId,
          itemId,
          user: currentUser,
          actualDeliveryDate,
          actualDeliveryTime,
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

  const confirmInvoiceCashCollectedAction = useCallback(
    (invoiceId: string) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = confirmInvoiceCashCollected(state, {
          invoiceId,
          user: currentUser,
        });
        setState(result.nextState);
        eventBus.publish('CASH_COLLECTED', { invoice: result.invoice });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در تایید وصول نقدینگی.',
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

  const acknowledgeCustomerReturnAction = useCallback(
    (returnDocId: string) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = acknowledgeCustomerReturn(state, {
          returnDocId,
          user: currentUser,
        });
        setState(result.nextState);
        eventBus.publish('RETURN_ACKNOWLEDGED', { returnDoc: result.returnDoc });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در تایید مشاهده عودت.',
        };
      }
    },
    [currentUser, state],
  );

  const submitCustomerOrder = useCallback(
    (params: {
      customerId?: string;
      customerShortCode?: string;
      customerName: string;
      customerPhone: string;
      customerAddress: string;
      paymentTermDays: number;
      requestedDeliveryDate: string;
      deliveryTimeWindow: string;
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

  const deleteRejectedOrderAction = useCallback(
    (orderId: string) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const nextState = deleteRejectedOrder(state, { orderId, user: currentUser });
        setState(nextState);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در حذف سفارش ردشده.',
        };
      }
    },
    [currentUser, state],
  );

  const resubmitRejectedOrderAction = useCallback(
    (params: {
      orderId: string;
      paymentTermDays: number;
      requestedDeliveryDate: string;
      deliveryTimeWindow: string;
      items: ResubmitOrderItemEdit[];
    }) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = resubmitRejectedOrder(state, { ...params, user: currentUser });
        setState(result.nextState);
        eventBus.publish('ORDER_RESUBMITTED', { order: result.order });
        return { ok: true, order: result.order };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در ارسال مجدد سفارش.',
        };
      }
    },
    [currentUser, state],
  );

  const submitCheckDoc = useCallback(
    (params: {
      type: CheckDocType;
      description: string;
      documentNumber?: string;
      docDate?: string;
      amount?: number | null;
      destinationWarehouseId: string;
      sentDate: string;
    }) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = createCheckDoc(state, { ...params, user: currentUser });
        setState(result.nextState);
        eventBus.publish('CHECK_DOC_SENT', { doc: result.doc });
        return { ok: true, doc: result.doc };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در ارسال چک / سند.',
        };
      }
    },
    [currentUser, state],
  );

  const confirmCheckDocReceiptAction = useCallback(
    (docId: string) => {
      if (!currentUser) return { ok: false, error: 'کاربر وارد نشده است.' };
      try {
        const result = confirmCheckDocReceipt(state, { docId, user: currentUser });
        setState(result.nextState);
        eventBus.publish('CHECK_DOC_RECEIVED', { doc: result.doc });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'خطا در تایید وصول سند.',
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
      addProduct,
      renameProduct,
      deleteProduct,
      addSupplier,
      renameSupplier,
      deleteSupplier,
      addReturnReason,
      renameReturnReason,
      deleteReturnReason,
      addUnit,
      renameUnit,
      deleteUnit,
      addCustomer,
      updateCustomer,
      deleteCustomer,
      createUser,
      adminResetUserPassword,
      updateUserWarehouses,
      submitStockIn,
      submitTransfer,
      confirmTransferItemAction,
      submitSale,
      confirmSaleDeliveryAction,
      confirmInvoiceCashCollectedAction,
      saveSaleItemPriceAction,
      submitCustomerReturn,
      confirmReturnItemAction,
      acknowledgeCustomerReturnAction,
      submitCustomerOrder,
      reviewCustomerOrderAction,
      deleteRejectedOrderAction,
      resubmitRejectedOrderAction,
      submitCheckDoc,
      confirmCheckDocReceiptAction,
    }),
    [
      state,
      currentUser,
      login,
      logout,
      changeOwnPassword,
      submitForgotPasswordRequest,
      addWarehouse,
      addProduct,
      renameProduct,
      deleteProduct,
      addSupplier,
      renameSupplier,
      deleteSupplier,
      addReturnReason,
      renameReturnReason,
      deleteReturnReason,
      addUnit,
      renameUnit,
      deleteUnit,
      addCustomer,
      updateCustomer,
      deleteCustomer,
      createUser,
      adminResetUserPassword,
      updateUserWarehouses,
      submitStockIn,
      submitTransfer,
      confirmTransferItemAction,
      submitSale,
      confirmSaleDeliveryAction,
      confirmInvoiceCashCollectedAction,
      saveSaleItemPriceAction,
      submitCustomerReturn,
      confirmReturnItemAction,
      acknowledgeCustomerReturnAction,
      submitCustomerOrder,
      reviewCustomerOrderAction,
      deleteRejectedOrderAction,
      resubmitRejectedOrderAction,
      submitCheckDoc,
      confirmCheckDocReceiptAction,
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
