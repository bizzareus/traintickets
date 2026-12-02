export type FaqItem = {
  question: string;
  answer: string;
};

/**
 * Renders visible FAQ entries matching FAQPage JSON-LD so structured data and
 * on-page content stay in sync for Google Rich Results and AI citation blocks.
 */
export function FaqSection({
  title = "Frequently Asked Questions",
  faqs,
  className = "",
}: {
  title?: string;
  faqs: ReadonlyArray<FaqItem>;
  className?: string;
}) {
  if (faqs.length === 0) return null;

  return (
    <section
      className={`rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 ${className}`.trim()}
    >
      <h2 className="mb-4 text-xl font-bold text-slate-900">{title}</h2>
      <div className="space-y-4">
        {faqs.map((faq) => (
          <div
            key={faq.question}
            className="rounded-xl border border-slate-100 bg-slate-50/60 p-4"
          >
            <h3 className="font-semibold text-slate-900">{faq.question}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
              {faq.answer}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
