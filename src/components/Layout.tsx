import type { ReactNode } from 'react';
import { CalendarDays, ClipboardList, TrendingUp, SlidersHorizontal } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';

export type NavTab = 'today' | 'plans' | 'progress' | 'settings';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  hideBottomNav?: boolean;
  ambientPulse?: boolean;
  children: ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof CalendarDays }[] = [
  { id: 'today', label: 'Heute', icon: CalendarDays },
  { id: 'plans', label: 'Pläne', icon: ClipboardList },
  { id: 'progress', label: 'Fortschritt', icon: TrendingUp },
  { id: 'settings', label: 'Einstellungen', icon: SlidersHorizontal },
];

export function Layout({
  activeTab,
  onSelectTab,
  hideBottomNav = false,
  ambientPulse = false,
  children,
}: LayoutProps) {
  return (
    <div className="min-h-dvh w-full bg-[#0F172A] text-[#F8FAFC] flex justify-center">
      <div
        className={`relative w-full max-w-[480px] min-h-dvh flex flex-col bg-[#0F172A] sm:border-x sm:border-[#334155]/60 ${
          ambientPulse ? 'animate-ambient-pulse' : ''
        }`}
      >
        {ambientPulse && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-50 max-w-[480px] mx-auto animate-ambient-pulse"
          />
        )}

        <main
          className={`flex-1 flex flex-col ${
            hideBottomNav ? 'pb-40' : 'pb-24'
          }`}
        >
          {children}
        </main>

        {!hideBottomNav && (
          <nav
            aria-label={`${APP_CONFIG.name} Hauptnavigation`}
            className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 bg-[#0F172A]/95 backdrop-blur-sm border-t border-[#334155] pb-safe"
          >
            <div className="grid grid-cols-4 h-16">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
                      isActive ? 'text-[#38BDF8]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 left-4 right-4 h-[2px] bg-[#38BDF8]"
                      />
                    )}
                    <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.75} />
                    <span className="text-[11px] font-medium tracking-wide">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
