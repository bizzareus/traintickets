import Link from "next/link";

export default function AdminPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Admin</h1>
      <p className="mt-1 text-slate-600">
        Track user alerts and operational activity.
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        <Link
          href="/admin/analytics"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <h2 className="font-semibold text-slate-900">
            Analytics & Short Links
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Track notifications created & delivered, growth trends, and short
            link clicks tracking.
          </p>
        </Link>
        <Link
          href="/admin/alerts"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <h2 className="font-semibold text-slate-900">Alerts</h2>
          <p className="mt-1 text-sm text-slate-600">
            View all journey monitoring tasks and user alerts.
          </p>
        </Link>
        <Link
          href="/admin/cache-status"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <h2 className="font-semibold text-slate-900">DynamoDB cache</h2>
          <p className="mt-1 text-sm text-slate-600">
            Check cache freshness, valid item counts, and cached train numbers.
          </p>
        </Link>
        <Link
          href="/admin/split-bookings"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <h2 className="font-semibold text-slate-900">Split Bookings</h2>
          <p className="mt-1 text-sm text-slate-600">
            View booking requests, update status, add PNRs, upload ticket PDFs,
            and notify passengers.
          </p>
        </Link>
        <Link
          href="/admin/irctc-cookies"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <h2 className="font-semibold text-slate-900">IRCTC cookies</h2>
          <p className="mt-1 text-sm text-slate-600">
            View or replace the manually managed IRCTC cookie.
          </p>
        </Link>
        <Link
          href="/admin/search-credits"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <h2 className="font-semibold text-slate-900">Search Credits</h2>
          <p className="mt-1 text-sm text-slate-600">
            Inspect user wallets, Muzobox purchases, IP quotas, and grant
            credits or reset shared CGNAT IPs.
          </p>
        </Link>
      </ul>
    </div>
  );
}
