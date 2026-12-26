import React, { useState } from 'react';
import { Moon, Plus, Sun } from '@phosphor-icons/react';
import { PrimaryPillButton } from './BezelCard';

export type ActiveTab = 'overview' | 'history' | 'reports';

interface HeaderNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenQuickLog: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'history', label: 'History' },
  { id: 'reports', label: 'Reports' },
];

export const HeaderNav = React.memo(function HeaderNav({
  activeTab,
  onSelectTab,
  onOpenQuickLog,
  theme,
  onToggleTheme,
}: HeaderNavProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (tab: ActiveTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-30 w-full bg-[#F6F6F3]/90 dark:bg-[#08090B]/90 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.07] pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          <button
            type="button"
            onClick={() => handleNavClick('overview')}
            className="min-w-0 truncate font-display text-base sm:text-lg font-bold tracking-tight text-[#111315] dark:text-[#F4F5F7] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
          >
            Electricity Overview
          </button>

          <nav
            aria-label="Main navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium shrink-0"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-2 whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded ${
                    isActive
                      ? 'text-[#111315] dark:text-[#F4F5F7] font-semibold'
                      : 'text-[#5B616A] hover:text-[#111315] dark:text-[#949BA6] dark:hover:text-[#F4F5F7]'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 right-0 -bottom-[1px] h-[2px] rounded-full bg-emerald-600 dark:bg-emerald-400 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] origin-left ${
                      isActive ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-[#4B525B] hover:text-[#111315] hover:bg-black/[0.05] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun size={18} weight="light" />
              ) : (
                <Moon size={18} weight="light" />
              )}
            </button>

            <PrimaryPillButton
              size="sm"
              onClick={onOpenQuickLog}
              icon={<Plus size={14} weight="light" />}
              aria-label="Log Entry"
            >
              <span>
                Log<span className="hidden min-[380px]:inline"> Entry</span>
              </span>
            </PrimaryPillButton>

            {/* Mobile Hamburger Morph */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden relative w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center bg-black/[0.04] dark:bg-white/[0.07] text-[#111315] dark:text-[#F4F5F7] cursor-pointer"
            >
              <span
                className={`absolute w-4 h-[1.5px] bg-current rounded-full transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  mobileMenuOpen ? 'rotate-45 translate-y-0' : '-translate-y-1.5'
                }`}
              />
              <span
                className={`absolute w-4 h-[1.5px] bg-current rounded-full transition-opacity duration-200 ${
                  mobileMenuOpen ? 'opacity-0' : 'opacity-100'
                }`}
              />
              <span
                className={`absolute w-4 h-[1.5px] bg-current rounded-full transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  mobileMenuOpen ? '-rotate-45 translate-y-0' : 'translate-y-1.5'
                }`}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Full-Screen Frosted Overlay */}
      <div
        aria-hidden={!mobileMenuOpen}
        className={`md:hidden fixed inset-x-0 bottom-0 top-14 sm:top-16 z-40 bg-[#F6F6F3]/95 dark:bg-[#08090B]/95 backdrop-blur-2xl transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          mobileMenuOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        <nav aria-label="Mobile navigation" className="px-6 py-8 flex flex-col gap-3">
          {NAV_ITEMS.map((item, index) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                tabIndex={mobileMenuOpen ? 0 : -1}
                onClick={() => handleNavClick(item.id)}
                style={{ transitionDelay: mobileMenuOpen ? `${index * 45}ms` : '0ms' }}
                className={`w-full text-left py-3.5 px-4 rounded-2xl font-display text-2xl font-semibold transition-all duration-400 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                  mobileMenuOpen ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
                } ${
                  isActive
                    ? 'bg-emerald-600/10 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'text-[#111315] dark:text-[#F4F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
});
