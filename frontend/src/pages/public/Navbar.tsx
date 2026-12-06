
import { useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { Logo } from "../../components/common";

const SECTIONS = ["home", "features", "about"];

export function Navbar() {
  const [open, setOpen] = useState(false);

  const link = (id: string) => (
    <a
      key={id}
      href={`#${id}`}
      onClick={() => setOpen(false)}
      className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium capitalize text-slate-600 transition-colors hover:bg-brand-50 hover:text-brand-600"
    >
      {id}
    </a>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">

      {/* Main Navigation */}

      <nav
        aria-label="Public navigation"
        className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6"
      >
        {/* Logo */}

        <div className="mr-auto">
          <Logo />
        </div>

        {/* Desktop Navigation */}

        <div className="hidden items-center gap-2 md:flex">
          {SECTIONS.map(link)}

          <span className="mx-2 h-6 w-px bg-slate-200" />

          <Link
            to="/login"
            className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-brand-600"
          >
            Login
          </Link>
        </div>

        {/* Primary Action */}

        <Link
          to="/signup"
          className="btn-primary whitespace-nowrap"
        >
          Get Started
        </Link>

        {/* Mobile Menu Button */}

        <button
          type="button"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-line bg-white text-slate-600 transition-colors hover:bg-slate-50 md:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="public-mobile-menu"
          onClick={() => setOpen(!open)}
        >
          {open ? (
            <X size={21} strokeWidth={1.8} />
          ) : (
            <Menu size={21} strokeWidth={1.8} />
          )}
        </button>
      </nav>

      {/* Mobile Navigation */}

      {open && (
        <div
          id="public-mobile-menu"
          className="space-y-1 border-t border-line bg-white px-4 py-3 md:hidden"
        >
          {SECTIONS.map(link)}

          <div className="my-2 border-t border-line" />

          <Link
            to="/login"
            onClick={() => setOpen(false)}
            className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-brand-600 transition-colors hover:bg-brand-50"
          >
            Login
          </Link>
        </div>
      )}
    </header>
  );
}
