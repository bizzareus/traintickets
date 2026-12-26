"use client";

import { useState, useRef, useEffect, Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, Bell, Link2, Flame, Ticket } from "lucide-react";
import AdminLockButton from "./AdminLockButton";

function AdminNavContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [openMenu, setOpenMenu] = useState<"analytics" | "marketing" | null>(
    null,
  );
  const navRef = useRef<HTMLElement>(null);

  const isAnalytics =
    pathname?.startsWith("/admin/analytics") ||
    pathname?.startsWith("/admin/short-links");
  const isCreditsRetargeting = pathname?.startsWith(
    "/admin/marketing/credit-retargeting",
  );
  const isBookingRetargeting = pathname === "/admin/marketing";
  const isMarketing = Boolean(pathname?.startsWith("/admin/marketing"));
  const currentTab = searchParams?.get("tab") || "notifications";

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const closeMenu = () => setOpenMenu(null);
  const toggleMenu = (menu: "analytics" | "marketing") =>
    setOpenMenu((current) => (current === menu ? null : menu));

  return (
    <nav ref={navRef} className="flex flex-wrap items-center gap-4">
      {/* Analytics Dropdown */}
      <div className="relative">
        <button
          type="button"
          onClick={() => toggleMenu("analytics")}
          className={`inline-flex items-center gap-1.5 text-sm font-medium transition ${
            isAnalytics
              ? "font-semibold text-indigo-600"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <span>Analytics</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ${
              openMenu === "analytics"
                ? "rotate-180 text-indigo-600"
                : "text-slate-400"
            }`}
          />
        </button>

        {openMenu === "analytics" && (
          <div className="absolute left-0 top-full z-50 mt-2 w-52 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl transition">
            <Link
              href="/admin/analytics?tab=notifications"
              onClick={closeMenu}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                isAnalytics && currentTab !== "short-links"
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100/70 text-indigo-600">
                <Bell className="h-4 w-4" />
              </div>
              <div className="flex flex-col">
                <span>Notifications</span>
                <span className="text-[10px] font-normal text-slate-400">
                  Delivery & user alerts
                </span>
              </div>
            </Link>

            <Link
              href="/admin/analytics?tab=short-links"
              onClick={closeMenu}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                isAnalytics && currentTab === "short-links"
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100/70 text-emerald-600">
                <Link2 className="h-4 w-4" />
              </div>
              <div className="flex flex-col">
                <span>Short Links</span>
                <span className="text-[10px] font-normal text-slate-400">
                  Day-on-Day & clicks
                </span>
              </div>
            </Link>
          </div>
        )}
      </div>

      <Link
        href="/admin/alerts"
        className={`text-sm font-medium transition ${
          pathname === "/admin/alerts"
            ? "font-semibold text-indigo-600"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        Alerts
      </Link>
      <Link
        href="/admin/cache-status"
        className={`text-sm font-medium transition ${
          pathname === "/admin/cache-status"
            ? "font-semibold text-indigo-600"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        Cache
      </Link>
      <Link
        href="/admin/unsubscribes"
        className={`text-sm font-medium transition ${
          pathname === "/admin/unsubscribes"
            ? "font-semibold text-indigo-600"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        Unsubscribes
      </Link>
      <Link
        href="/admin/refunds"
        className={`text-sm font-medium transition ${
          pathname === "/admin/refunds"
            ? "font-semibold text-indigo-600"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        Refunds
      </Link>
      <Link
        href="/admin/split-bookings"
        className={`text-sm font-medium transition ${
          pathname === "/admin/split-bookings" && currentTab !== "cancellations"
            ? "font-semibold text-indigo-600"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        Split Bookings
      </Link>
      <Link
        href="/admin/split-bookings?tab=cancellations"
        className={`text-sm font-medium transition ${
          pathname === "/admin/split-bookings" && currentTab === "cancellations"
            ? "font-semibold text-indigo-600"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        Cancellations
      </Link>
      <div className="relative">
        <button
          type="button"
          onClick={() => toggleMenu("marketing")}
          className={`inline-flex items-center gap-1.5 text-sm font-medium transition ${
            isMarketing
              ? "font-semibold text-indigo-600"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <span>Marketing</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ${
              openMenu === "marketing"
                ? "rotate-180 text-indigo-600"
                : "text-slate-400"
            }`}
          />
        </button>

        {openMenu === "marketing" && (
          <div className="absolute left-0 top-full z-50 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
            <Link
              href="/admin/marketing/credit-retargeting"
              onClick={closeMenu}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                isCreditsRetargeting
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-100/70 text-orange-600">
                <Flame className="h-4 w-4" />
              </div>
              <div className="flex flex-col">
                <span>Credits Retargeting</span>
                <span className="text-[10px] font-normal text-slate-400">
                  Abandoned credit purchases
                </span>
              </div>
            </Link>
            <Link
              href="/admin/marketing"
              onClick={closeMenu}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                isBookingRetargeting
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100/70 text-indigo-600">
                <Ticket className="h-4 w-4" />
              </div>
              <div className="flex flex-col">
                <span>Booking Retargeting</span>
                <span className="text-[10px] font-normal text-slate-400">
                  Abandoned booking checkouts
                </span>
              </div>
            </Link>
          </div>
        )}
      </div>
      <Link
        href="/admin/search-credits"
        className={`text-sm font-medium transition ${
          pathname === "/admin/search-credits"
            ? "font-semibold text-indigo-600"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        Search Credits
      </Link>
      <Link
        href="/admin/flight-leads"
        className={`text-sm font-medium transition ${
          pathname === "/admin/flight-leads"
            ? "font-semibold text-indigo-600"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        Flight Leads
      </Link>
      <AdminLockButton />
    </nav>
  );
}

export default function AdminNav() {
  return (
    <Suspense
      fallback={
        <nav className="flex items-center gap-4 text-sm text-slate-600">
          Loading...
        </nav>
      }
    >
      <AdminNavContent />
    </Suspense>
  );
}
