"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeaderCreditsBadge } from "@/components/search-credits/HeaderCreditsBadge";
import type { HomeChromeCopy } from "@/lib/home/home-landing-types";

export type NavLink = { href: string; label: string };

/**
 * Mobile header menu: a hamburger button that toggles a dropdown of the nav
 * links. Shown below md; the desktop inline nav takes over at md+.
 */
export function MobileNav({
  links,
  chrome,
  openMenu = "Open menu",
  closeMenu = "Close menu",
}: {
  links: NavLink[];
  chrome?: HomeChromeCopy;
  openMenu?: string;
  closeMenu?: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-label={open ? closeMenu : openMenu}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-10 touch-manipulation items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
      >
        {open ? (
          <svg
            className="h-6 w-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 6l12 12M18 6L6 18"
            />
          </svg>
        ) : (
          <svg
            className="h-6 w-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 7h16M4 12h16M4 17h16"
            />
          </svg>
        )}
      </button>

      {open && (
        <>
          {/* click-away backdrop */}
          <button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-30 cursor-default bg-transparent"
          />
          <nav
            aria-label="Mobile"
            className="absolute right-3 top-full z-40 mt-1 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
          >
            {links.map((l) => (
              <Link
                key={l.href + l.label}
                href={l.href}
                aria-current={pathname === l.href ? "page" : undefined}
                onClick={() => setOpen(false)}
                className="block px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600"
              >
                {l.label}
              </Link>
            ))}
            <HeaderCreditsBadge
              variant="mobile"
              chrome={chrome}
              onNavigate={() => setOpen(false)}
            />
          </nav>
        </>
      )}
    </div>
  );
}
