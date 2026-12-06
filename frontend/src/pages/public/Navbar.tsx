import { useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { Logo } from "../../components/common";

const SECTIONS = ["home", "features", "about"];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const link = (id: string) => <a key={id} href={`#${id}`} onClick={() => setOpen(false)} className="flex min-h-11 items-center rounded-lg px-2 capitalize transition hover:text-brand-600">{id}</a>;
  return (
    <header className="sticky top-0 z-10 border-b border-white/60 bg-white/80 backdrop-blur-xl">
      <nav className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 text-sm font-medium">
        <div className="mr-auto"><Logo /></div>
        <div className="hidden items-center gap-3 md:flex">{SECTIONS.map(link)}<Link to="/login" className="px-2 transition hover:text-brand-600">Login</Link></div>
        <Link to="/signup" className="btn-primary whitespace-nowrap">Get Started</Link>
        <button className="grid h-11 w-11 place-items-center rounded-xl border border-slate-200 bg-white md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
      </nav>
      {open && <div className="border-t border-slate-200 bg-white px-4 py-2 text-sm font-medium shadow-lg md:hidden" style={{ animation: "rise .25s backwards" }}>
        {SECTIONS.map(link)}<Link to="/login" onClick={() => setOpen(false)} className="flex min-h-11 items-center px-2 text-brand-700">Login</Link>
      </div>}
    </header>
  );
}
