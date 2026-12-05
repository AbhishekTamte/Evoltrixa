import { useState, type ComponentType, type MouseEvent, type FocusEvent } from "react";
import { NavLink } from "react-router-dom";
import { LogOut, PanelLeftClose, PanelLeftOpen, Settings, Sparkles, User } from "lucide-react";

export interface NavItem { label: string; icon: ComponentType<{ size?: number; className?: string }>; to?: string; tag?: string }
interface Props { items: NavItem[]; collapsed: boolean; userName: string; email: string; onToggle?(): void; onNavigate?(): void; onLogout(): void }

export function Sidebar({ items, collapsed, userName, email, onToggle, onNavigate, onLogout }: Props) {
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);
  const [menu, setMenu] = useState(false);
  // Fixed positioning keeps tooltips visible even though the navigation scrolls.
  const hint = (text: string) => {
    const show = (e: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
      if (!collapsed) return;
      const box = e.currentTarget.getBoundingClientRect();
      setTip({ text, top: box.top + box.height / 2, left: box.right + 10 });
    };
    return { onMouseEnter: show, onFocus: show, onMouseLeave: () => setTip(null), onBlur: () => setTip(null) };
  };
  const row = `flex min-h-11 w-full items-center gap-3 rounded-xl text-sm ${collapsed ? "justify-center" : "px-3"}`;
  const initial = userName.trim()[0]?.toUpperCase() ?? "?";

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="flex items-center gap-2">
        {collapsed ? (
          <button className="group mx-auto grid h-11 w-11 place-items-center rounded-xl bg-brand-600 text-white" aria-label="Expand sidebar" onClick={() => { setTip(null); onToggle?.(); }} {...hint("Expand sidebar")}>
            <Sparkles size={20} className="group-hover:hidden group-focus-visible:hidden" /><PanelLeftOpen size={20} className="hidden group-hover:block group-focus-visible:block" />
          </button>
        ) : (<>
          <NavLink to="/dashboard" onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-2 text-lg font-bold">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white"><Sparkles size={19} /></span>Evoltrixa
          </NavLink>
          {onToggle && <button className="grid h-10 w-10 place-items-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="Collapse sidebar" title="Collapse sidebar" onClick={onToggle}><PanelLeftClose size={19} /></button>}
        </>)}
      </div>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden" onScroll={() => setTip(null)}>
        {items.map(({ label, icon: Icon, to, tag }) => {
          const body = <><Icon size={19} className="shrink-0" />{!collapsed && <span className="min-w-0 flex-1 leading-tight">{label}</span>}{!collapsed && tag && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">{tag === "Coming Soon" ? "Soon" : tag}</span>}</>;
          return to
            ? <NavLink key={label} to={to} aria-label={label} onClick={() => { setTip(null); onNavigate?.(); }} {...hint(label)} className={({ isActive }) => `${row} font-medium ${isActive ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100"}`}>{body}</NavLink>
            : <div key={label} role="link" aria-disabled="true" aria-label={`${label}, ${tag}`} tabIndex={0} {...hint(`${label} (${tag})`)} className={`${row} cursor-not-allowed text-slate-400`}>{body}</div>;
        })}
      </nav>
      <div className="relative border-t border-slate-200 pt-3">
        {menu && (<>
          <button aria-label="Close account menu" className="fixed inset-0 cursor-default" onClick={() => setMenu(false)} />
          <div role="menu" className={`absolute bottom-full mb-2 w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-xl ${collapsed ? "left-full ml-2" : "left-0"}`}>
            <p className="truncate px-3 py-2 text-xs text-slate-500">{email}</p>
            <NavLink role="menuitem" to="/profile" onClick={() => { setMenu(false); onNavigate?.(); }} className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm hover:bg-slate-100"><User size={16} />View and edit profile</NavLink>
            <NavLink role="menuitem" to="/settings" onClick={() => { setMenu(false); onNavigate?.(); }} className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm hover:bg-slate-100"><Settings size={16} />Account settings</NavLink>
            <button role="menuitem" onClick={onLogout} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm text-red-600 hover:bg-red-50"><LogOut size={16} />Log out</button>
          </div>
        </>)}
        <button className={`${row} hover:bg-slate-100`} aria-haspopup="menu" aria-expanded={menu} aria-label="Account menu" onClick={() => { setTip(null); setMenu(!menu); }} {...hint("Account")}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 font-semibold text-brand-700">{initial}</span>
          {!collapsed && <span className="min-w-0 flex-1 truncate text-left font-medium">{userName}</span>}
        </button>
      </div>
      {tip && collapsed && <div role="tooltip" style={{ top: tip.top, left: tip.left }} className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg">{tip.text}</div>}
    </div>
  );
}
