
import {
  useState,
  type MouseEvent,
  type FocusEvent,
} from "react";

import { NavLink } from "react-router-dom";
import { Avatar } from "../common/Avatar";

import {
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  ChevronsUpDown,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  icon: LucideIcon;
  to?: string;
  tag?: string;
}

interface Props {
  items: NavItem[];
  collapsed: boolean;
  userName: string;
  email: string;
  onToggle?(): void;
  onNavigate?(): void;
  onLogout(): void;
}

export function Sidebar({
  items,
  collapsed,
  userName,
  email,
  onToggle,
  onNavigate,
  onLogout,
}: Props) {
  const [tip, setTip] = useState<{
    text: string;
    top: number;
    left: number;
  } | null>(null);

  const [menu, setMenu] = useState(false);

  /* Collapsed sidebar tooltips */

  const hint = (text: string) => {
    const show = (
      e: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>
    ) => {
      if (!collapsed) return;

      const box = e.currentTarget.getBoundingClientRect();

      setTip({
        text,
        top: box.top + box.height / 2,
        left: box.right + 10,
      });
    };

    return {
      onMouseEnter: show,
      onFocus: show,
      onMouseLeave: () => setTip(null),
      onBlur: () => setTip(null),
    };
  };

  const row = `flex min-h-11 w-full items-center
    gap-2.5 rounded-lg text-sm
    ${collapsed ? "justify-center" : "px-2.5"}`;

  return (
    <div className="flex h-full flex-col gap-4 bg-white p-3">

      {/* Brand and sidebar controls */}

      <div className="flex min-h-12 items-center gap-2">

        {collapsed ? (
          <button
            type="button"
            className="brand-gradient group mx-auto grid h-10 w-10 place-items-center rounded-lg text-white transition hover:opacity-90"
            aria-label="Expand sidebar"
            onClick={() => {
              setTip(null);
              onToggle?.();
            }}
            {...hint("Expand sidebar")}
          >
            <Sparkles
              size={20}
              strokeWidth={1.8}
              className="group-hover:hidden group-focus-visible:hidden"
            />

            <PanelLeftOpen
              size={20}
              className="hidden group-hover:block group-focus-visible:block"
            />
          </button>
        ) : (
          <>
            <NavLink
              to="/dashboard"
              onClick={onNavigate}
              className="flex min-w-0 flex-1 items-center gap-2"
            >
              <span className="brand-gradient grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white">
                <Sparkles
                  size={19}
                  strokeWidth={1.8}
                />
              </span>

              <span className="gradient-text text-lg font-bold tracking-tight">
                Evoltrixa
              </span>
            </NavLink>

            {onToggle && (
              <button
                type="button"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-slate-100 hover:text-ink"
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                onClick={onToggle}
              >
                <PanelLeftClose
                  size={18}
                  strokeWidth={1.8}
                />
              </button>
            )}
          </>
        )}
      </div>

      {/* Navigation */}

      <nav
        aria-label="Main navigation"
        className="min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden"
        onScroll={() => setTip(null)}
      >
        {!collapsed && (
          <p className="mb-3 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Workspace
          </p>
        )}

        {items.map(({ label, icon: Icon, to, tag }) => {

          const body = (isActive = false) => (
            <>
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-md ${
                  isActive
                    ? "brand-gradient text-white"
                    : to
                      ? "text-brand-600"
                      : "text-slate-400"
                }`}
              >
                <Icon
                  size={18}
                  strokeWidth={1.8}
                />
              </span>

              {!collapsed && (
                <span className="min-w-0 flex-1 leading-tight">
                  {label}
                </span>
              )}

              {!collapsed && tag && (
                <span className="shrink-0 rounded-md border border-line bg-canvas px-1.5 py-0.5 text-[10px] font-medium text-muted">
                  {tag === "Coming Soon" ? "Soon" : tag}
                </span>
              )}
            </>
          );

          return to ? (
            <NavLink
              key={label}
              to={to}
              aria-label={label}
              onClick={() => {
                setTip(null);
                onNavigate?.();
              }}
              {...hint(label)}
              className={({ isActive }) =>
                `${row} font-medium transition-colors duration-150 ${
                  isActive
                    ? "bg-brand-50 text-brand-700"
                    : "text-slate-600 hover:bg-slate-50 hover:text-ink"
                }`
              }
            >
              {({ isActive }) => body(isActive)}
            </NavLink>
          ) : (
            <div
              key={label}
              role="link"
              aria-disabled="true"
              aria-label={`${label}, ${tag}`}
              tabIndex={0}
              {...hint(`${label} (${tag})`)}
              className={`${row} cursor-not-allowed text-slate-400`}
            >
              {body()}
            </div>
          );
        })}
      </nav>

      {/* User account */}

      <div className="relative border-t border-line pt-3">

        {menu && (
          <>
            <button
              type="button"
              aria-label="Close account menu"
              className="fixed inset-0 z-10 cursor-default"
              onClick={() => setMenu(false)}
            />

            <div
              role="menu"
              className={`absolute bottom-full z-20 mb-2 w-56 rounded-lg border border-line bg-white p-1.5 shadow-elevated ${
                collapsed
                  ? "left-full ml-2"
                  : "left-0"
              }`}
            >
              <div className="mb-1 border-b border-line px-3 py-2.5">
                <p className="truncate text-sm font-semibold text-ink">
                  {userName}
                </p>

                <p className="mt-0.5 truncate text-xs text-muted">
                  {email}
                </p>
              </div>

              <NavLink
                role="menuitem"
                to="/settings"
                onClick={() => {
                  setMenu(false);
                  onNavigate?.();
                }}
                className="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm text-slate-600 transition-colors hover:bg-brand-50 hover:text-brand-700"
              >
                <Settings
                  size={17}
                  strokeWidth={1.8}
                />
                Account settings
              </NavLink>

              <button
                type="button"
                role="menuitem"
                onClick={onLogout}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-sm text-red-600 transition-colors hover:bg-red-50"
              >
                <LogOut
                  size={17}
                  strokeWidth={1.8}
                />
                Log out
              </button>
            </div>
          </>
        )}

        <button
          type="button"
          className={`${row} transition-colors hover:bg-slate-50`}
          aria-haspopup="menu"
          aria-expanded={menu}
          aria-label="Account menu"
          onClick={() => {
            setTip(null);
            setMenu(!menu);
          }}
          {...hint("Account")}
        >
          <Avatar name={userName} />

          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-semibold text-ink">
                  {userName}
                </span>

                <span className="block text-xs text-muted">
                  My account
                </span>
              </span>

              <ChevronsUpDown
                size={15}
                className="shrink-0 text-muted"
              />
            </>
          )}
        </button>
      </div>

      {/* Tooltip */}

      {tip && collapsed && (
        <div
          role="tooltip"
          style={{
            top: tip.top,
            left: tip.left,
          }}
          className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-white shadow-subtle"
        >
          {tip.text}
        </div>
      )}
    </div>
  );
}
