import { LayoutDashboard, LayoutTemplate, LogOut, Users, type LucideIcon } from "lucide-react";
import { NavLink, Outlet, useMatches } from "react-router-dom";
import { Logo } from "@/components/brand/Logo";
import { useAuth } from "@/lib/auth";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const NAV: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/patients", label: "Patients", icon: Users },
  { to: "/templates", label: "Templates", icon: LayoutTemplate },
];

export function AppShell() {
  const { doctor, logout } = useAuth();
  // Routes with `handle: { wide: true }` need more width than the reading measure, e.g. the three-pane report editor.
  const wide = useMatches().some((match) => (match.handle as { wide?: boolean } | undefined)?.wide);

  return (
    <div className="min-h-screen pl-[72px] lg:pl-64">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-card px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      <aside className="on-ink fixed inset-y-0 left-0 z-40 flex w-[72px] flex-col bg-ink text-white lg:w-64">
        <div className="flex h-16 items-center justify-center px-5 lg:justify-start">
          <NavLink to="/" className="rounded-md" aria-label="CareVoice home">
            <Logo tone="inverse" size={30} className="lg:hidden" wordmark={false} />
            <Logo tone="inverse" size={30} className="hidden lg:inline-flex" />
          </NavLink>
        </div>

        <nav aria-label="Main" className="mt-4 flex-1 px-3">
          <ul className="grid gap-1">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  title={label}
                  className={({ isActive }) =>
                    cn(
                      "group relative flex h-10 items-center justify-center gap-3 rounded-md px-3 text-sm font-medium transition-colors lg:justify-start",
                      isActive ? "bg-white/[0.08] text-white" : "text-white/65 hover:bg-white/[0.04] hover:text-white",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute -left-3 top-2 h-6 w-[3px] rounded-r-full bg-accent transition-opacity",
                          isActive ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                      <span className="sr-only lg:not-sr-only">{label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {doctor && (
          <div className="flex flex-col items-center gap-2 border-t border-white/10 p-3 lg:flex-row lg:gap-3 lg:px-4 lg:py-4">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-accent/15 text-[13px] font-semibold text-accent"
            >
              {initials(doctor.name)}
            </span>
            <div className="hidden min-w-0 flex-1 lg:block">
              <p className="truncate text-sm font-medium text-white">{doctor.name}</p>
              <p className="truncate text-xs text-white/60">{doctor.specialty}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              className="grid size-9 shrink-0 place-items-center rounded-md text-white/65 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <LogOut className="size-[18px]" aria-hidden="true" />
              <span className="sr-only">Sign out</span>
            </button>
          </div>
        )}
      </aside>

      <main
        id="main"
        tabIndex={-1}
        className={cn(
          "mx-auto w-full px-6 py-8 outline-none md:px-8 lg:py-12",
          wide ? "max-w-[90rem] xl:px-10" : "max-w-6xl lg:px-12",
        )}
      >
        <Outlet />
      </main>
    </div>
  );
}
