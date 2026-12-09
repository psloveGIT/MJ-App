import React, { useState } from 'react';
import { HelpCircle, KeyRound, Lock, User as UserIcon, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MjMonogram } from './MjMonogram';

export const LoginScreen: React.FC = () => {
  const { login, submitForgotPasswordRequest } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotNote, setForgotNote] = useState('');
  const [forgotFeedback, setForgotFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [showDemoPopover, setShowDemoPopover] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('لطفاً نام کاربری و رمز عبور را وارد کنید.');
      return;
    }
    const res = login(username, password);
    if (!res.ok) {
      setError(res.error ?? 'ورود ناموفق بود.');
    }
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotFeedback(null);
    const res = submitForgotPasswordRequest(forgotUsername, forgotNote);
    if (!res.ok) {
      setForgotFeedback({ type: 'error', text: res.error ?? 'خطا در ثبت درخواست.' });
      return;
    }
    setForgotFeedback({
      type: 'success',
      text: 'درخواست بازیابی رمز عبور برای مدیر کل ثبت شد. پس از تنظیم رمز موقت با شما تماس گرفته می‌شود.',
    });
    setForgotUsername('');
    setForgotNote('');
  };

  const applyDemoCredentials = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setError(null);
    setShowDemoPopover(false);
  };

  return (
    <main className="min-h-screen bg-[#F8F7F4] flex flex-col items-center justify-center p-6 relative">
      <div className="w-full max-w-[420px] bg-white border border-[#E6E4DD] rounded-xl p-8 sm:p-10">
        <div className="flex flex-col items-center text-center mb-8">
          <MjMonogram size={54} className="mb-4" />
          <h1 className="text-2xl font-bold text-[#18181B] tracking-tight">
            هولدینگ بازرگانی MJ
          </h1>
          <p className="text-sm text-[#64645F] mt-2">
            سامانه مدیریت موجودی، حواله‌های انبار و فروش
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div>
            <label
              htmlFor="login-username"
              className="block text-sm font-medium text-[#18181B] mb-1.5"
            >
              نام کاربری
            </label>
            <div className="relative">
              <UserIcon
                className="w-4 h-4 text-[#64645F] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="login-username"
                type="text"
                dir="ltr"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg pr-10 pl-3.5 py-2.5 text-sm text-[#18181B] font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white transition-colors"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-[#18181B] mb-1.5"
            >
              رمز عبور
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-[#64645F] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="login-password"
                type="password"
                dir="ltr"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg pr-10 pl-3.5 py-2.5 text-sm text-[#18181B] font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white transition-colors"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs rounded-lg px-3.5 py-2.5"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-[#0F3D3E] hover:bg-[#0A2B2C] text-white font-medium text-sm py-2.5 px-4 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F3D3E]"
          >
            ورود به سامانه
          </button>

          <div className="pt-2 flex items-center justify-center border-t border-[#E6E4DD]">
            <button
              type="button"
              onClick={() => {
                setForgotFeedback(null);
                setShowForgotModal(true);
              }}
              className="text-xs text-[#64645F] hover:text-[#0F3D3E] transition-colors py-1.5 inline-flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>فراموشی رمز عبور</span>
            </button>
          </div>
        </form>
      </div>

      {/* Unobtrusive bottom-corner ? demo credentials button */}
      <div className="fixed bottom-5 left-5 z-20">
        {showDemoPopover && (
          <div className="mb-2.5 w-72 bg-white border border-[#E6E4DD] rounded-xl p-4 text-right">
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[#E6E4DD]">
              <span className="text-xs font-semibold text-[#18181B]">
                اطلاعات ورود آزمایشی
              </span>
              <button
                type="button"
                aria-label="بستن راهنمای ورود"
                onClick={() => setShowDemoPopover(false)}
                className="text-[#64645F] hover:text-[#18181B] p-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <button
                type="button"
                onClick={() => applyDemoCredentials('admin', 'admin123')}
                className="w-full text-right p-2.5 rounded-lg border border-[#E6E4DD] hover:border-[#0F3D3E] transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="font-medium text-[#18181B]">مدیر کل (انبار مرکزی)</div>
                  <div className="text-[#64645F] font-latin mt-0.5" dir="ltr">
                    admin / admin123
                  </div>
                </div>
                <span className="text-[#0F3D3E] font-medium">انتخاب</span>
              </button>
              <button
                type="button"
                onClick={() => applyDemoCredentials('sari_user', '123456')}
                className="w-full text-right p-2.5 rounded-lg border border-[#E6E4DD] hover:border-[#0F3D3E] transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="font-medium text-[#18181B]">مسئول انبار ساری</div>
                  <div className="text-[#64645F] font-latin mt-0.5" dir="ltr">
                    sari_user / 123456
                  </div>
                </div>
                <span className="text-[#0F3D3E] font-medium">انتخاب</span>
              </button>
              <button
                type="button"
                onClick={() => applyDemoCredentials('rasht_user', '123456')}
                className="w-full text-right p-2.5 rounded-lg border border-[#E6E4DD] hover:border-[#0F3D3E] transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="font-medium text-[#18181B]">مسئول انبار رشت</div>
                  <div className="text-[#64645F] font-latin mt-0.5" dir="ltr">
                    rasht_user / 123456
                  </div>
                </div>
                <span className="text-[#0F3D3E] font-medium">انتخاب</span>
              </button>
              <button
                type="button"
                onClick={() => applyDemoCredentials('golestan_user', '123456')}
                className="w-full text-right p-2.5 rounded-lg border border-[#E6E4DD] hover:border-[#0F3D3E] transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="font-medium text-[#18181B]">مسئول انبار گلستان</div>
                  <div className="text-[#64645F] font-latin mt-0.5" dir="ltr">
                    golestan_user / 123456
                  </div>
                </div>
                <span className="text-[#0F3D3E] font-medium">انتخاب</span>
              </button>
              <button
                type="button"
                onClick={() => applyDemoCredentials('marketer_user', '123456')}
                className="w-full text-right p-2.5 rounded-lg border border-[#E6E4DD] hover:border-[#0F3D3E] transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="font-medium text-[#18181B]">بازاریاب فروش</div>
                  <div className="text-[#64645F] font-latin mt-0.5" dir="ltr">
                    marketer_user / 123456
                  </div>
                </div>
                <span className="text-[#0F3D3E] font-medium">انتخاب</span>
              </button>
            </div>
          </div>
        )}
        <button
          type="button"
          aria-label="راهنمای حساب‌های آزمایشی"
          aria-expanded={showDemoPopover}
          onClick={() => setShowDemoPopover((v) => !v)}
          className="w-10 h-10 rounded-full bg-white border border-[#E6E4DD] hover:border-[#0F3D3E] text-[#64645F] hover:text-[#0F3D3E] flex items-center justify-center transition-colors"
        >
          <HelpCircle className="w-5 h-5" />
        </button>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div
          className="fixed inset-0 z-40 bg-black/35 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-modal-title"
        >
          <div className="w-full max-w-md bg-white border border-[#E6E4DD] rounded-xl p-6">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#E6E4DD]">
              <h2 id="forgot-modal-title" className="text-base font-semibold text-[#18181B]">
                درخواست بازیابی رمز عبور
              </h2>
              <button
                type="button"
                aria-label="بستن پنجره فراموشی رمز"
                onClick={() => setShowForgotModal(false)}
                className="text-[#64645F] hover:text-[#18181B] p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#64645F] leading-relaxed mb-4">
              نام کاربری خود را وارد کنید تا درخواست بازیابی رمز عبور در بخش مدیریت کاربران برای مدیر کل ثبت شود.
            </p>

            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="forgot-username"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  نام کاربری
                </label>
                <input
                  id="forgot-username"
                  type="text"
                  dir="ltr"
                  value={forgotUsername}
                  onChange={(e) => setForgotUsername(e.target.value)}
                  placeholder="sari_user"
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm font-latin text-left focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="forgot-note"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  توضیحات (اختیاری)
                </label>
                <input
                  id="forgot-note"
                  type="text"
                  value={forgotNote}
                  onChange={(e) => setForgotNote(e.target.value)}
                  placeholder="شماره تماس یا توضیح کوتاه"
                  className="w-full bg-[#F8F7F4] border border-[#E6E4DD] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0F3D3E] focus:bg-white"
                />
              </div>

              {forgotFeedback && (
                <div
                  role="status"
                  className={`text-xs rounded-lg px-3 py-2.5 border ${
                    forgotFeedback.type === 'success'
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                      : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                  }`}
                >
                  {forgotFeedback.text}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#64645F] hover:text-[#18181B] border border-[#E6E4DD] rounded-lg"
                >
                  بستن
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F3D3E] hover:bg-[#0A2B2C] rounded-lg"
                >
                  ارسال درخواست
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
