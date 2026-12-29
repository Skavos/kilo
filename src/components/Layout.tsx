import { useLayoutEffect, type CSSProperties, type ReactNode } from 'react';
import { CalendarDays, ClipboardList, TrendingUp } from 'lucide-react';

export type NavTab = 'today' | 'plans' | 'progress';

interface LayoutProps {
  /** Changes with every screen: each one starts at the top */
  viewKey: string;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  hideBottomNav?: boolean;
  /** The rest between two sets has just ended */
  restOver?: boolean;
  /** Colour of the training day while a workout is open */
  areaStyle?: CSSProperties;
  children: ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof CalendarDays }[] = [
  { id: 'today', label: 'Heute', icon: CalendarDays },
  { id: 'plans', label: 'Plan', icon: ClipboardList },
  { id: 'progress', label: 'Fortschritt', icon: TrendingUp },
];

/** Stands before the page itself, so a page that wants to begin further down has the last word */
function FromTheTop({ viewKey }: { viewKey: string }) {
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [viewKey]);
  return null;
}

export function Layout({
  viewKey,
  activeTab,
  onSelectTab,
  hideBottomNav = false,
  restOver = false,
  areaStyle,
  children,
}: LayoutProps) {
  return (
    <div className="min-h-dvh w-full flex justify-center" style={areaStyle}>
      <div className="relative w-full max-w-[480px] min-h-dvh flex flex-col bg-ground overflow-x-clip sm:border-x sm:border-line">
        {restOver && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-50 max-w-[480px] mx-auto animate-rest-over"
          />
        )}

        <main
          className="flex-1 flex flex-col"
          style={{ paddingBottom: hideBottomNav ? 'calc(var(--bottom-bar-h, 0px) + var(--banner-h, 0px) + 1.5rem)' : '6rem' }}
        >
          <FromTheTop viewKey={viewKey} />
          {children}
        </main>

        {!hideBottomNav && (
          <nav
            aria-label="Hauptnavigation"
            data-bottom-bar
            className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 bg-ground border-t border-line"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="grid grid-cols-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`-mt-px flex flex-col items-center justify-center gap-1 min-h-[64px] border-t-[3px] ${
                      isActive ? 'border-ink text-ink font-bold' : 'border-transparent text-ink-2 font-medium'
                    }`}
                  >
                    <Icon aria-hidden="true" className="w-[21px] h-[21px]" strokeWidth={isActive ? 2.3 : 1.75} />
                    <span className="text-[min(0.875rem,4.8vw)] leading-none whitespace-nowrap">{item.label}</span>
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
