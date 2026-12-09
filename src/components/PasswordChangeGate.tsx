import React, { useState } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MjMonogram } from './MjMonogram';

export const PasswordChangeGate: React.FC = () => {
  const { currentUser, changeOwnPassword, logout } = useApp();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!currentUser) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.trim().length < 6) {
      setError('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('تکرار رمز عبور با رمز عبور جدید مطابقت ندارد.');
      return;
    }
    const res = changeOwnPassword(newPassword);
    if (!res.ok) {
      setError(res.error ?? 'تغییر رمز عبور ناموفق بود.');
    }
  };

  return (
    <main className="min-h-screen bg-[#F8F7F4] flex items-center justify-center p-6">
      <div className="w-full max-w-[440px] bg-white border border-[#E6E4DD] rounded-xl p-8">
        <div className="flex items-center gap-3 pb-5 mb-6 border-b border-[#E6E4DD]">
          <MjMonogram size={42} />
          <div>
            <h1 className="text-lg font-bold text-[#18181B]">تغییر رمز عبور اجباری</h1>
            <p className="text-xs text-[#64645F] mt-0.5">
              {currentUser.fullName} · <span className="font-latin">{currentUser.username}</span>
            </p>
          </div>
        </div>

        <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-xs rounded-lg p-3.5 mb-5 flex items-start gap-2.5 leading-relaxed">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            برای حفظ امنیت حساب کاربری، پیش از ورود به محیط انبار لازم است رمز عبور اولیه خود را تغییر دهید.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="gate-new-password"
              className="block text-sm font-medium text-[#18181B] mb-1.5"
            >
              رمز عبور جدید
            </label>
            <input
              id="gate-new-password"
              type="password"
              dir="ltr"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="حداقل ۶ کاراکتر"
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3.5 py-2.5 text-sm font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="gate-confirm-password"
              className="block text-sm font-medium text-[#18181B] mb-1.5"
            >
              تکرار رمز عبور جدید
            </label>
            <input
              id="gate-confirm-password"
              type="password"
              dir="ltr"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="تکرار رمز جدید"
              className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3.5 py-2.5 text-sm font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs rounded-lg px-3.5 py-2.5"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2.5 text-xs font-medium text-[#64645F] hover:text-[#18181B] border border-[#E6E4DD] rounded-lg inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>بازگشت</span>
            </button>
            <button
              type="submit"
              className="flex-1 bg-[#0F3D3E] hover:bg-[#0A2B2C] text-white text-sm font-medium py-2.5 px-4 rounded-lg transition-colors"
            >
              ثبت رمز جدید و ورود
            </button>
          </div>
        </form>
      </div>
    </main>
  );
};
