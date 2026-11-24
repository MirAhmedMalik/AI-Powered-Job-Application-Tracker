import { lazy, Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ChevronsUpDown, MoreHorizontal, Search } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useConfirm } from "../../context/ConfirmContext";
import { Button, Logo, Menu, MenuContent, MenuItem, MenuTrigger, PageLoader, UserAvatar } from "../ui";
import { NAV_GROUPS, MOBILE_NAV, MORE_NAV } from "./nav";
import UserMenu from "./UserMenu";
import DemoBanner from "../demo/DemoBanner";

const CommandMenu = lazy(() => import("./CommandMenu"));
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

export default function AppLayout() {
  const { user, logout } = useAuth();
  const confirm = useConfirm();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const inMore = MORE_NAV.some((i) => pathname.startsWith(i.to));
  const [search, setSearch] = useState({ open: false, loaded: false });
  const setSearchOpen = (open) => setSearch({ open, loaded: true });

  // Ctrl+K / Cmd+K opens the command menu from anywhere
  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        setSearch((s) => ({ open: !s.open, loaded: true }));
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const onLogout = async () => {
    const ask = user?.isDemo
      ? { title: "Leave the demo?", message: "Your changes in this demo will be lost.", confirmText: "Leave demo", danger: false }
      : { title: "Log out?", message: "You will need to log in again to see your jobs.", confirmText: "Log out", danger: false };
    if (await confirm(ask)) logout(user?.isDemo ? "/" : "/login");
  };

  return (
    <div className="min-h-dvh">
      <a href="#main" className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-4 focus:py-2">
        Skip to content
      </a>

      {/* ---------- Desktop sidebar ---------- */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-60 flex-col border-r border-border bg-bg p-3">
        <div className="px-2 h-10 flex items-center">
          <Logo to="/dashboard" />
        </div>

        <button
          onClick={() => setSearchOpen(true)}
          className="mt-3 flex items-center gap-2.5 h-9 px-2.5 rounded-md border border-border bg-surface text-sm text-muted hover:border-border-strong transition-colors"
        >
          <Search className="size-4" aria-hidden />
          <span className="flex-1 text-left">Search</span>
          <kbd className="kbd">{isMac ? "⌘K" : "Ctrl K"}</kbd>
        </button>

        <nav aria-label="Main" className="mt-4 space-y-4 flex-1 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-2.5 mb-1 text-xs font-medium text-muted">{group.label}</p>
              <div className="flex flex-col gap-0.5">
                {group.items.map(({ to, label, icon: Icon }) => (
                  <NavLink key={to} to={to} className="nav-link">
                    <Icon className="size-4" aria-hidden /> {label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <UserMenu onLogout={onLogout} side="top" align="start">
          <button className="flex items-center gap-2.5 w-full rounded-md p-2 text-left hover:bg-surface-2 data-[state=open]:bg-surface-2 transition-colors">
            <UserAvatar name={user?.name} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium truncate">{user?.name}</span>
              <span className="block text-xs text-muted truncate">{user?.isDemo ? "Demo account" : user?.email}</span>
            </span>
            <ChevronsUpDown className="size-4 text-muted shrink-0" aria-hidden />
            <span className="sr-only">Account menu</span>
          </button>
        </UserMenu>
      </aside>

      {/* ---------- Mobile top bar ---------- */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between h-14 px-4 border-b border-border bg-bg/90 backdrop-blur">
        <Logo to="/dashboard" />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => setSearchOpen(true)} aria-label="Search">
            <Search className="size-5" />
          </Button>
          <UserMenu onLogout={onLogout} align="end">
            <button className="rounded-full p-1" aria-label="Account menu">
              <UserAvatar name={user?.name} />
            </button>
          </UserMenu>
        </div>
      </header>

      {user?.isDemo && <DemoBanner />}

      {/* ---------- Page ---------- */}
      <main id="main" tabIndex={-1} className="lg:pl-60 pb-24 lg:pb-12 outline-none">
        {/* key: each page starts with fresh state */}
        <div key={pathname} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8">
          <Suspense fallback={<PageLoader label="Loading page" />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      {/* ---------- Mobile bottom nav ---------- */}
      <nav
        aria-label="Main"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-bg/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="grid grid-cols-5">
          {MOBILE_NAV.map(({ to, short, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 h-16 text-[11px] font-medium transition-colors ${
                    isActive ? "text-fg [&>svg]:text-accent" : "text-muted"
                  }`
                }
              >
                <Icon className="size-5" aria-hidden />
                {short}
              </NavLink>
            </li>
          ))}
          <li>
            <Menu>
              <MenuTrigger>
                <button className={`w-full flex flex-col items-center justify-center gap-1 h-16 text-[11px] font-medium transition-colors ${inMore ? "text-fg [&>svg]:text-accent" : "text-muted"}`}>
                  <MoreHorizontal className="size-5" aria-hidden /> More
                </button>
              </MenuTrigger>
              <MenuContent side="top" align="end" className="mb-1">
                {MORE_NAV.map(({ to, label, icon }) => <MenuItem key={to} icon={icon} onSelect={() => navigate(to)}>{label}</MenuItem>)}
              </MenuContent>
            </Menu>
          </li>
        </ul>
      </nav>

      {search.loaded && (
        <Suspense fallback={null}>
          <CommandMenu open={search.open} onOpenChange={setSearchOpen} onLogout={onLogout} />
        </Suspense>
      )}
    </div>
  );
}
