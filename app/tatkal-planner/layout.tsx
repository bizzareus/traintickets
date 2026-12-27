import { Header } from "@/components/Header";

export default function TatkalPlannerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-[100dvh] min-h-screen bg-slate-50/50 text-gray-900 antialiased">
      <Header />
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:max-w-4xl">
        {children}
      </div>
    </div>
  );
}
