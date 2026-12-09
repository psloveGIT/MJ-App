import React, { useState } from 'react';
import { KeyRound, UserPlus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PluginComponentProps, Role } from '../core/types';

export const UsersPlugin: React.FC<PluginComponentProps> = ({ currentUser }) => {
  const {
    state,
    createUser,
    adminResetUserPassword,
    updateUserWarehouses,
  } = useApp();

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('123456');
  const [role, setRole] = useState<Role>('BRANCH_USER');
  const [assignedIds, setAssignedIds] = useState<string[]>([]);
  const [mustChange, setMustChange] = useState(true);
  const [formFeedback, setFormFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetTempPass, setResetTempPass] = useState('123456');
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);

  if (currentUser.role !== 'ADMIN') {
    return (
      <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-center text-sm text-[#DC2626]">
        دسترسی به مدیریت کاربران فقط برای مدیر کل مجاز است.
      </div>
    );
  }

  const branchWarehouses = state.warehouses.filter((w) => !w.isCentral);
  const pendingResetRequests = state.passwordResetRequests.filter(
    (r) => r.status === 'PENDING',
  );

  const toggleBranchSelection = (whId: string) => {
    setAssignedIds((prev) =>
      prev.includes(whId) ? prev.filter((id) => id !== whId) : [...prev, whId],
    );
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);
    const res = createUser({
      username,
      fullName,
      password,
      role,
      assignedWarehouseIds: assignedIds,
      mustChangePassword: mustChange,
    });
    if (!res.ok) {
      setFormFeedback({ type: 'error', text: res.error ?? 'خطا در ایجاد کاربر.' });
      return;
    }
    setFormFeedback({
      type: 'success',
      text: `کاربر ${fullName} با نام کاربری ${username} با موفقیت ایجاد شد.`,
    });
    setUsername('');
    setFullName('');
    setPassword('123456');
    setAssignedIds([]);
  };

  const handleConfirmReset = (userId: string, requestId?: string) => {
    setResetFeedback(null);
    const res = adminResetUserPassword(userId, resetTempPass, requestId);
    if (!res.ok) {
      setResetFeedback(res.error ?? 'خطا در بازنشانی رمز عبور.');
      return;
    }
    setResetFeedback(
      'رمز عبور موقت ثبت شد و کاربر در ورود بعدی ملزم به تغییر رمز عبور خواهد بود.',
    );
    setResetTargetId(null);
    setResetTempPass('123456');
  };

  return (
    <div className="space-y-6">
      {/* Pending Forgot-Password Requests */}
      {pendingResetRequests.length > 0 && (
        <section className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#B45309]">
            درخواست‌های بازیابی رمز عبور در انتظار رسیدگی ({pendingResetRequests.length})
          </h3>
          <div className="space-y-2.5">
            {pendingResetRequests.map((req) => {
              const matchedUser = state.users.find(
                (u) => u.username.toLowerCase() === req.username.toLowerCase(),
              );
              return (
                <div
                  key={req.id}
                  className="bg-white border border-[#E6E4DD] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-latin font-semibold text-[#18181B]" dir="ltr">
                      {req.username}
                    </span>
                    <span className="mx-2 text-[#64645F]">·</span>
                    <span className="text-[#64645F]">تاریخ: {req.requestedAt}</span>
                    {req.note && (
                      <span className="mr-2 text-[#64645F]">({req.note})</span>
                    )}
                  </div>
                  {matchedUser ? (
                    <button
                      type="button"
                      onClick={() => handleConfirmReset(matchedUser.id, req.id)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F3D3E] hover:bg-[#0A2B2C] rounded-md"
                    >
                      تنظیم رمز موقت (123456) و بستن درخواست
                    </button>
                  ) : (
                    <span className="text-[#DC2626]">کاربری با این نام یافت نشد</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Create New User Form */}
      <form
        onSubmit={handleCreateUser}
        className="bg-white border border-[#E6E4DD] rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center gap-2 pb-4 border-b border-[#E6E4DD]">
          <UserPlus className="w-4 h-4 text-[#0F3D3E]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#18181B]">افزودن کاربر جدید</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="new-user-fullname"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              نام و نام خانوادگی
            </label>
            <input
              id="new-user-fullname"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="مثلاً: مسئول انبار مشهد"
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="new-user-username"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              نام کاربری (لاتین)
            </label>
            <input
              id="new-user-username"
              type="text"
              dir="ltr"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="mashhad_user"
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="new-user-password"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              رمز عبور اولیه
            </label>
            <input
              id="new-user-password"
              type="text"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="new-user-role"
              className="block text-xs font-medium text-[#18181B] mb-1.5"
            >
              نقش کاربری
            </label>
            <select
              id="new-user-role"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            >
              <option value="BRANCH_USER">کاربر انبار شعبه (بدون دسترسی قیمت)</option>
              <option value="MARKETER">بازاریاب (فقط ثبت سفارش، بدون دسترسی انبار و قیمت)</option>
              <option value="ADMIN">مدیر کل (دسترسی کامل)</option>
            </select>
          </div>
        </div>

        {role === 'BRANCH_USER' && (
          <div>
            <span className="block text-xs font-medium text-[#18181B] mb-2">
              انبارهای مجاز شعبه
            </span>
            <div className="flex flex-wrap gap-3">
              {branchWarehouses.map((wh) => (
                <label
                  key={wh.id}
                  className="inline-flex items-center gap-2 text-xs text-[#18181B] bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={assignedIds.includes(wh.id)}
                    onChange={() => toggleBranchSelection(wh.id)}
                    className="accent-[#0F3D3E]"
                  />
                  <span>{wh.name}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <label className="inline-flex items-center gap-2 text-xs text-[#64645F] cursor-pointer">
            <input
              type="checkbox"
              checked={mustChange}
              onChange={(e) => setMustChange(e.target.checked)}
              className="accent-[#0F3D3E]"
            />
            <span>الزام به تغییر رمز عبور در اولین ورود</span>
          </label>

          <button
            type="submit"
            className="px-5 py-2 text-xs font-medium text-white bg-[#0F3D3E] hover:bg-[#0A2B2C] rounded-lg"
          >
            ثبت کاربر جدید
          </button>
        </div>

        {formFeedback && (
          <div
            role={formFeedback.type === 'error' ? 'alert' : 'status'}
            className={`text-xs rounded-lg px-3.5 py-2.5 border ${
              formFeedback.type === 'success'
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
            }`}
          >
            {formFeedback.text}
          </div>
        )}
      </form>

      {resetFeedback && (
        <div
          role="status"
          className="bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-xs rounded-lg px-4 py-3"
        >
          {resetFeedback}
        </div>
      )}

      {/* Existing Users Table */}
      <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6E4DD] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#18181B]">لیست کاربران سامانه</h3>
          <span className="text-xs text-[#64645F] tabular-nums">
            {state.users.length} کاربر
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-[#E6E4DD] bg-[#F8F7F4] text-xs font-semibold text-[#64645F]">
                <th className="py-3 px-4">نام و نام خانوادگی</th>
                <th className="py-3 px-4">نام کاربری</th>
                <th className="py-3 px-4">نقش</th>
                <th className="py-3 px-4">انبارهای مجاز</th>
                <th className="py-3 px-4">وضعیت رمز عبور</th>
                <th className="py-3 px-4 text-left">اقدامات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E4DD] text-sm">
              {state.users.map((u) => {
                const isResetting = resetTargetId === u.id;
                return (
                  <tr key={u.id} className="hover:bg-[#F8F7F4]/60">
                    <td className="py-3.5 px-4 font-medium text-[#18181B]">{u.fullName}</td>
                    <td className="py-3.5 px-4 font-latin text-xs text-[#64645F]" dir="ltr">
                      {u.username}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      {u.role === 'ADMIN'
                        ? 'مدیر کل'
                        : u.role === 'MARKETER'
                          ? 'بازاریاب'
                          : 'کاربر انبار شعبه'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#64645F]">
                      {u.role === 'ADMIN' ? (
                        <span>همه انبارها</span>
                      ) : u.role === 'MARKETER' ? (
                        <span>فقط ثبت سفارش (بدون دسترسی انبار)</span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {branchWarehouses.map((wh) => {
                            const checked = u.assignedWarehouseIds.includes(wh.id);
                            return (
                              <label
                                key={wh.id}
                                className="inline-flex items-center gap-1 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const next = checked
                                      ? u.assignedWarehouseIds.filter((id) => id !== wh.id)
                                      : [...u.assignedWarehouseIds, wh.id];
                                    if (next.length > 0) {
                                      updateUserWarehouses(u.id, next);
                                    }
                                  }}
                                  className="accent-[#0F3D3E]"
                                />
                                <span>{wh.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      {u.mustChangePassword ? (
                        <span className="text-[#B45309]">نیازمند تغییر در ورود بعدی</span>
                      ) : (
                        <span className="text-[#047857]">فعال</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-left whitespace-nowrap">
                      {isResetting ? (
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            aria-label={`رمز موقت برای ${u.username}`}
                            value={resetTempPass}
                            onChange={(e) => setResetTempPass(e.target.value)}
                            className="w-24 bg-white border border-[#E6E4DD] rounded px-2 py-1 text-xs font-latin text-left"
                          />
                          <button
                            type="button"
                            onClick={() => handleConfirmReset(u.id)}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-[#0F3D3E] rounded"
                          >
                            ثبت
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetTargetId(null)}
                            className="px-2 py-1 text-xs text-[#64645F]"
                          >
                            لغو
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setResetTargetId(u.id);
                            setResetTempPass('123456');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F3D3E] hover:underline underline-offset-4"
                        >
                          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>بازنشانی رمز</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
