import React from 'react';
import { LogOut } from 'lucide-react';
import type { User } from '../core/types';
import { MjMonogram } from './MjMonogram';

export type TopSection = 'CENTRAL' | 'BRANCHES';

interface TopNavProps {
  currentUser: User;
  activeSection: TopSection;
  onSelectSection: (section: TopSection) => void;
  onLogout: () => void;
  branchPendingTotal: number;
}

export const TopNav: React.FC<TopNavProps> = ({
  currentUser,
  activeSection,
  onSelectSection,
  onLogout,
  branchPendingTotal,
}) => {
  const isAdmin = currentUser.role === 'ADMIN';

  return (
    <header className="no-print bg-white border-b border-[#E6E4DD] sticky top-0 z-30">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Brand Title (Single Line, fits 390px mobile cleanly) */}
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <MjMonogram size={28} className="sm:w-8 sm:h-8" />
          <span className="text-sm sm:text-lg font-bold text-[#18181B] tracking-tight">
            <span className="hidden sm:inline">هولدینگ بازرگانی MJ</span>
            <span className="sm:hidden">هولدینگ MJ</span>
          </span>
        </div>

        {/* Zone 2: Primary Top-Level Navigation */}
        <nav aria-label="ناوبری اصلی" className="flex items-center gap-3 sm:gap-6 h-full min-w-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onSelectSection('CENTRAL')}
              className={`h-full inline-flex items-center text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 px-0.5 sm:px-1 ${
                activeSection === 'CENTRAL'
                  ? 'border-[#B68D40] text-[#0F3D3E]'
                  : 'border-transparent text-[#64645F] hover:text-[#18181B]'
              }`}
            >
              انبار مرکزی
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectSection('BRANCHES')}
            className={`h-full inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 px-0.5 sm:px-1 ${
              activeSection === 'BRANCHES'
                ? 'border-[#B68D40] text-[#0F3D3E]'
                : 'border-transparent text-[#64645F] hover:text-[#18181B]'
            }`}
          >
            <span>سایر انبارها</span>
            {branchPendingTotal > 0 && (
              <span
                className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-semibold tabular-nums rounded-full bg-[#DC2626] text-white"
                aria-label={`${branchPendingTotal} مورد در انتظار در کارتابل شعب`}
              >
                {branchPendingTotal}
              </span>
            )}
          </button>
        </nav>

        {/* Zone 3: User Identity & Single Action */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden md:inline text-xs text-[#64645F] whitespace-nowrap">
            {currentUser.fullName}
          </span>
          <button
            type="button"
            onClick={onLogout}
            aria-label="خروج از سامانه"
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#18181B] border border-[#E6E4DD] hover:border-[#0F3D3E] hover:text-[#0F3D3E] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>خروج</span>
          </button>
        </div>
      </div>
    </header>
  );
};
