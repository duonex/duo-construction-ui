import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Settings, LogOut, Menu, X, ChevronDown, ChevronRight, Search, PanelLeftClose, PanelLeftOpen, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { navFor, type NavItem } from '@/lib/nav';
import { isAdmin, roleLabel } from '@/lib/access';
import { CommandPalette } from '@/components/CommandPalette';

const COLLAPSED_KEY = 'nav.collapsedGroups';
const RAIL_KEY = 'nav.rail';

function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value]);
  return [value, setValue] as const;
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useStoredState<string[]>(COLLAPSED_KEY, []);
  const [rail, setRail] = useStoredState<boolean>(RAIL_KEY, false);
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});
  const [railPopover, setRailPopover] = useState<{ item: NavItem; top: number; left: number } | null>(null);

  const groups = navFor(user);
  const isActive = (path: string) => (path === '/' ? location.pathname === '/' : location.pathname.startsWith(path));
  const activeItem = groups
    .flatMap((g) =>
      g.items.flatMap((i) =>
        i.children?.length
          ? i.children.map((c) => ({ ...c, group: g.title, parent: i }))
          : [{ ...i, group: g.title, parent: undefined as NavItem | undefined }],
      ),
    )
    .filter((i) => isActive(i.path))
    .sort((a, b) => b.path.length - a.path.length)[0];
  const current =
    activeItem?.label ??
    (location.pathname.startsWith('/settings/roles-permissions')
      ? 'Roles & Permissions'
      : location.pathname.startsWith('/settings')
        ? 'Settings'
        : 'Dashboard');
  const isDetail = activeItem && !activeItem.parent && location.pathname !== activeItem.path;

  useEffect(() => {
    setRailPopover(null);
    const activeParent = groups.flatMap((g) => g.items).find((i) => i.children?.some((c) => isActive(c.path)));
    if (activeParent) {
      setOpenMenus((prev) => (prev[activeParent.path] ? prev : { ...prev, [activeParent.path]: true }));
    }
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleGroup = (title: string) => setCollapsed((c) => (c.includes(title) ? c.filter((t) => t !== title) : [...c, title]));
  const toggleMenu = (path: string) => setOpenMenus((m) => ({ ...m, [path]: !m[path] }));
  const mac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform);

  return (
    <div className="h-screen w-screen overflow-hidden bg-background flex">
      {sidebarOpen && <div className="fixed inset-0 bg-foreground/55 z-40 lg:hidden backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />}

      <aside
        className={`sidebar fixed lg:static inset-y-0 left-0 z-50 h-full flex flex-col shrink-0 border-r border-sidebar-border transition-all duration-300 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } ${rail ? 'w-64 lg:w-[72px]' : 'w-64'}`}
      >
        <div className={`flex items-center justify-between py-5 border-b border-sidebar-border shrink-0 ${rail ? 'px-6 lg:px-4' : 'px-6'}`}>
          <Link to="/" className="flex items-center gap-3 group min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shadow-md shadow-black/20 ring-1 ring-sidebar-ring/35 group-hover:scale-105 transition-transform shrink-0 overflow-hidden">
              <img src="/logo.png" alt="Construction CRM" className="w-full h-full object-contain" />
            </div>
            <div className={rail ? 'lg:hidden' : ''}>
              <h1 className="font-bold text-white text-sm group-hover:text-sidebar-ring transition-colors">Construction CRM</h1>
              <p className="text-xs text-sidebar-ring/90 font-medium">Enterprise ERP</p>
            </div>
          </Link>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-sidebar-foreground/60 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-3 overflow-y-auto">
          {groups.map((group, gi) => {
            const hasActive = group.items.some((i) => isActive(i.path) || i.children?.some((c) => isActive(c.path)));
            const closed = !!group.title && collapsed.includes(group.title) && !hasActive && !rail;
            return (
              <div key={gi} className="space-y-0.5">
                {group.title && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.title!)}
                    className={`w-full flex items-center justify-between px-4 pb-1 pt-1 text-[10px] font-bold uppercase tracking-wider text-sidebar-foreground/60 hover:text-white transition-colors ${
                      rail ? 'lg:hidden' : ''
                    }`}
                  >
                    {group.title}
                    {closed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                )}
                {rail && gi > 0 && <div className="hidden lg:block mx-3 my-2 border-t border-sidebar-border" />}
                {!closed &&
                  group.items.map((item) => {
                    const Icon = item.icon;
                    if (item.children?.length) {
                      const hasActiveChild = item.children.some((c) => isActive(c.path));
                      const isOpen = !!openMenus[item.path];
                      return (
                        <div key={item.path} className="space-y-0.5">
                          <button
                            type="button"
                            aria-expanded={rail ? railPopover?.item.path === item.path : isOpen}
                            title={rail ? item.label : undefined}
                            onClick={(e) => {
                              if (rail) {
                                const rect = e.currentTarget.getBoundingClientRect();
                                setRailPopover((p) => (p?.item.path === item.path ? null : { item, top: rect.top, left: rect.right + 8 }));
                              } else {
                                toggleMenu(item.path);
                              }
                            }}
                            className={`sidebar-nav-item !py-2.5 text-sm w-full text-left ${
                              hasActiveChild && (!isOpen || rail)
                                ? 'active'
                                : hasActiveChild
                                  ? 'bg-sidebar-accent/70 text-white font-medium'
                                  : ''
                            } ${rail ? 'lg:justify-center lg:!px-0' : 'justify-between'}`}
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <Icon className="w-[18px] h-[18px] shrink-0" />
                              <span className={rail ? 'lg:hidden' : 'truncate'}>{item.label}</span>
                            </span>
                            {!rail && (isOpen ? <ChevronDown className="w-4 h-4 shrink-0 opacity-80" /> : <ChevronRight className="w-4 h-4 shrink-0 opacity-80" />)}
                          </button>
                          {!rail && isOpen && (
                            <div className="ml-4 pl-2.5 border-l border-sidebar-border/80 space-y-0.5">
                              {item.children.map((child) => {
                                const ChildIcon = child.icon;
                                const childActive = isActive(child.path);
                                return (
                                  <Link
                                    key={child.path}
                                    to={child.path}
                                    onClick={() => setSidebarOpen(false)}
                                    className={`sidebar-nav-item !py-2 !px-3 text-[13px] ${childActive ? 'active' : ''}`}
                                  >
                                    <ChildIcon className="w-4 h-4 shrink-0" />
                                    <span className="truncate">{child.label}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    }
                    const active =
                      isActive(item.path) && !group.items.some((o) => o.path !== item.path && o.path.length > item.path.length && isActive(o.path));
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        title={rail ? item.label : undefined}
                        onClick={() => setSidebarOpen(false)}
                        className={`sidebar-nav-item !py-2.5 text-sm ${active ? 'active' : ''} ${rail ? 'lg:justify-center lg:!px-0' : ''}`}
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0" />
                        <span className={rail ? 'lg:hidden' : ''}>{item.label}</span>
                      </Link>
                    );
                  })}
              </div>
            );
          })}
        </nav>

        <div className="px-3 py-4 border-t border-sidebar-border space-y-1 shrink-0">
          <button
            onClick={() => setRail(!rail)}
            className={`hidden lg:flex sidebar-nav-item !py-2.5 text-sm w-full text-left ${rail ? 'lg:justify-center lg:!px-0' : ''}`}
            title={rail ? 'Expand menu' : 'Collapse menu'}
          >
            {rail ? <PanelLeftOpen className="w-[18px] h-[18px]" /> : <PanelLeftClose className="w-[18px] h-[18px]" />}
            <span className={rail ? 'lg:hidden' : ''}>Collapse menu</span>
          </button>
          <Link
            to="/settings"
            title={rail ? 'Settings' : undefined}
            onClick={() => setSidebarOpen(false)}
            className={`sidebar-nav-item !py-2.5 text-sm ${location.pathname === '/settings' ? 'active' : ''} ${rail ? 'lg:justify-center lg:!px-0' : ''}`}
          >
            <Settings className="w-[18px] h-[18px]" />
            <span className={rail ? 'lg:hidden' : ''}>Settings</span>
          </Link>
          {isAdmin(user) && (
            <Link
              to="/settings/roles-permissions"
              title={rail ? 'Roles & Permissions' : undefined}
              onClick={() => setSidebarOpen(false)}
              className={`sidebar-nav-item !py-2.5 text-sm ${isActive('/settings/roles-permissions') ? 'active' : ''} ${rail ? 'lg:justify-center lg:!px-0' : ''}`}
            >
              <ShieldCheck className="w-[18px] h-[18px]" />
              <span className={rail ? 'lg:hidden' : ''}>Roles &amp; Permissions</span>
            </Link>
          )}
          <button
            onClick={logout}
            title={rail ? 'Logout' : undefined}
            className={`sidebar-nav-item !py-2.5 text-sm w-full text-left ${rail ? 'lg:justify-center lg:!px-0' : ''}`}
          >
            <LogOut className="w-[18px] h-[18px] text-rose-300" />
            <span className={rail ? 'lg:hidden' : ''}>Logout</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <header className="bg-card border-b border-border px-4 lg:px-6 py-3 flex items-center gap-3 shrink-0 shadow-sm z-10">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground">
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0">
            <nav className="flex items-center gap-1 text-xs text-muted-foreground" aria-label="Breadcrumb">
              <Link to="/" className="hover:text-foreground">
                Home
              </Link>
              {activeItem?.group && (
                <>
                  <ChevronRight className="w-3 h-3" />
                  <span>{activeItem.group}</span>
                </>
              )}
              {activeItem?.parent && (
                <>
                  <ChevronRight className="w-3 h-3" />
                  <span>{activeItem.parent.label}</span>
                </>
              )}
              {isDetail && (
                <>
                  <ChevronRight className="w-3 h-3" />
                  <Link to={activeItem.path} className="hover:text-foreground">
                    {activeItem.label}
                  </Link>
                </>
              )}
            </nav>
            <h2 className="text-lg font-bold text-foreground leading-tight truncate">{isDetail ? 'Details' : current}</h2>
          </div>

          <button
            onClick={() => setPaletteOpen(true)}
            className="hidden md:flex items-center gap-2 w-64 px-3 py-2 rounded-xl border border-border bg-background text-sm text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
          >
            <Search className="w-4 h-4" />
            <span className="flex-1 text-left">Search or jump to…</span>
            <kbd className="text-[10px] font-mono bg-muted border border-border rounded px-1.5 py-0.5">{mac ? '⌘' : 'Ctrl'} K</kbd>
          </button>
          <button onClick={() => setPaletteOpen(true)} className="md:hidden p-2 rounded-lg hover:bg-muted text-muted-foreground" aria-label="Search">
            <Search className="w-5 h-5" />
          </button>

          <div className="relative">
            <button
              onClick={() => setUserMenuOpen(!userMenuOpen)}
              className="flex items-center gap-3 p-1.5 rounded-xl hover:bg-muted transition-colors border border-transparent hover:border-border"
            >
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center font-bold text-primary text-sm border border-primary/20">
                {user?.name?.charAt(0) || 'U'}
              </div>
              <div className="hidden sm:block text-left max-w-[180px]">
                <p className="text-sm font-semibold text-foreground leading-tight truncate">{user?.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">{roleLabel(user)}</p>
              </div>
              <ChevronDown className="w-4 h-4 text-muted-foreground hidden sm:block" />
            </button>

            {userMenuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setUserMenuOpen(false)} />
                <div className="absolute right-0 top-full mt-2 w-56 bg-card rounded-xl shadow-xl border border-border z-20 py-2">
                  <div className="px-4 py-2 border-b border-border">
                    <p className="text-sm font-bold text-foreground">{user?.name}</p>
                    <p className="text-xs text-muted-foreground">{user?.email ?? user?.username}</p>
                    <p className="text-[11px] text-muted-foreground font-mono mt-0.5">{user?.code}</p>
                  </div>
                  <Link to="/settings" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-muted text-foreground">
                    <Settings className="w-4 h-4" />
                    Settings
                  </Link>
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                    className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-destructive/10 text-destructive w-full text-left font-medium"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 overflow-y-auto bg-background">
          <div className="max-w-[1600px] mx-auto">{children}</div>
        </main>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      {rail && railPopover && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setRailPopover(null)} />
          <div
            className="fixed z-50 w-56 rounded-xl bg-card border border-border shadow-xl py-2"
            style={{ top: railPopover.top, left: railPopover.left }}
          >
            <p className="px-3 pb-1.5 mb-1 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {railPopover.item.label}
            </p>
            <div className="px-1.5 space-y-0.5">
              {railPopover.item.children?.map((child) => {
                const ChildIcon = child.icon;
                const childActive = isActive(child.path);
                return (
                  <Link
                    key={child.path}
                    to={child.path}
                    onClick={() => setRailPopover(null)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                      childActive ? 'bg-primary text-primary-foreground font-medium' : 'text-foreground hover:bg-muted'
                    }`}
                  >
                    <ChildIcon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{child.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
