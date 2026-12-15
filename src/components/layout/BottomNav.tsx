import { CalendarDays, Dumbbell, Flame, Home, Settings } from 'lucide-react';
import { NavLink } from 'react-router-dom';

interface BottomNavProps {
  backupDue?: boolean;
}

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/train', label: 'Train', icon: Flame },
  { to: '/history', label: 'History', icon: CalendarDays },
  { to: '/exercises', label: 'Exercises', icon: Dumbbell },
  { to: '/settings', label: 'Settings', icon: Settings },
] as const;

export function BottomNav({ backupDue = false }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.08] bg-[#09090B]/95 backdrop-blur-md pb-safe"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `relative flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${
                isActive ? 'text-[#3B82F6]' : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
              }`
            }
          >
            <div className="relative">
              <Icon className="h-5 w-5" aria-hidden="true" />
              {label === 'Settings' && backupDue && (
                <span
                  aria-label="Backup recommended"
                  className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-[#F59E0B]"
                />
              )}
            </div>
            <span>{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
