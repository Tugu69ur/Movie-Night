import { PLANS, formatMoney } from "@/lib/plans";

/** Prices are shown for context only; this app does not yet persist completed payments. */
export function RevenueStatus() {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-accent/20 bg-[linear-gradient(135deg,rgb(240_180_41_/_0.10),rgb(28_28_35_/_0.92)_55%)] p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-accent uppercase">Орлогын бүртгэл</p>
          <h2 className="mt-2 font-display text-2xl font-bold">Төлбөрийн мэдээлэл холбогдоогүй</h2>
        </div>
        <span className="shrink-0 rounded-pill border border-accent/25 bg-accent/10 px-3 py-1 text-[0.65rem] font-bold tracking-wide text-accent uppercase">
          Тохируулах шаардлагатай
        </span>
      </div>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">
        Одоогоор системд баталгаажсан төлбөрийн гүйлгээ хадгалагдахгүй байна. Доорх нь зөвхөн
        багцын үнэ бөгөөд бодит орлого биш.
      </p>
      <ul className="mt-5 flex flex-wrap gap-2">
        {PLANS.map((plan) => (
          <li key={plan.id} className="rounded-lg border border-white/[0.08] bg-ground/55 px-3 py-2 text-sm">
            <span className="font-semibold text-ink">{plan.months} сар</span>
            <span className="mx-2 text-ink-faint" aria-hidden="true">·</span>
            <span className="tabular-nums text-ink-muted">{formatMoney(plan.priceMnt)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
