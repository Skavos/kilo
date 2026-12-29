import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useBottomBar } from '../hooks/useBottomBar';

export type NavTab = 'today' | 'plans' | 'progress';

interface LayoutProps {
  /** Changes with every screen: each one starts at the top */
  viewKey: string;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  hideBottomNav?: boolean;
  /** The rest between two sets has just ended */
  restOver?: boolean;
  children: ReactNode;
}

/** Words, no signs: three of them are read faster than a symbol is guessed */
const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'today', label: 'Heute' },
  { id: 'plans', label: 'Plan' },
  { id: 'progress', label: 'Fortschritt' },
];

/** Stands before the page itself, so a page that wants to begin further down has the last word */
function FromTheTop({ viewKey }: { viewKey: string }) {
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [viewKey]);
  return null;
}

function Nav({ activeTab, onSelectTab }: Pick<LayoutProps, 'activeTab' | 'onSelectTab'>) {
  const ref = useRef<HTMLElement | null>(null);
  useBottomBar(ref, '--nav-h');
  return (
    <nav
      ref={ref}
      aria-label="Hauptnavigation"
      data-bottom-bar
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 bg-ground px-2 grid grid-cols-3"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {NAV_ITEMS.map((item) => {
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`cast min-h-[60px] text-[min(1.125rem,5.2vw)] leading-none whitespace-nowrap ${isActive ? 'text-ink' : 'text-steel'}`}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}

export function Layout({
  viewKey,
  activeTab,
  onSelectTab,
  hideBottomNav = false,
  restOver = false,
  children,
}: LayoutProps) {
  return (
    <div className="min-h-dvh w-full flex justify-center">
      <div className="relative w-full max-w-[480px] min-h-dvh flex flex-col bg-ground overflow-x-clip sm:border-x sm:border-line">
        {restOver && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-50 max-w-[480px] mx-auto animate-rest-over"
          />
        )}

        <main
          className="flex-1 flex flex-col"
          style={{ paddingBottom: 'calc(var(--nav-h, var(--bottom-bar-h, 0px)) + var(--banner-h, 0px))' }}
        >
          <FromTheTop viewKey={viewKey} />
          {children}
        </main>

        {!hideBottomNav && <Nav activeTab={activeTab} onSelectTab={onSelectTab} />}
      </div>
    </div>
  );
}
