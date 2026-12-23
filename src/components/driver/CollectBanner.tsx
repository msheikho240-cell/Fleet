import { collectBreakdown, formatMoney, paymentMethodLabel } from "@/lib/tracking";

/**
 * The money line a driver must not miss. Shown on the next-stop card and the stop page.
 * - due > 0: big yellow "Collect £x"
 * - collected: quiet green confirmation
 */
export default function CollectBanner({
  amountToCollect,
  amountCollected,
  paymentMethod,
  paymentCollectedAt,
  sellingPrice,
  services,
  className = "",
}: {
  amountToCollect: number | null;
  sellingPrice?: number | null;
  services?: { name: string; price: number }[];
  amountCollected?: number | null;
  paymentMethod?: string | null;
  paymentCollectedAt?: string | null;
  className?: string;
}) {
  if (!amountToCollect || amountToCollect <= 0) return null;

  if (paymentCollectedAt) {
    return (
      <div className={`flex items-center justify-between gap-3 rounded-lg bg-brand-50 border border-brand-100 px-3.5 py-2.5 ${className}`}>
        <span className="text-sm font-semibold text-brand-800">Payment collected</span>
        <span className="text-sm font-bold text-brand-800 tabular">
          {formatMoney(amountCollected ?? amountToCollect)} · {paymentMethodLabel(paymentMethod)}
        </span>
      </div>
    );
  }

  const lines = collectBreakdown({ sellingPrice, services });
  return (
    <div role="alert" className={`rounded-lg bg-signal-400 text-ink px-4 py-3 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-bold">Collect payment</span>
        <span className="text-2xl font-extrabold font-wide tabular">{formatMoney(amountToCollect)}</span>
      </div>
      {lines.length > 1 && (
        <ul className="mt-1.5 pt-1.5 border-t border-ink/15 space-y-0.5 text-sm">
          {lines.map((l, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span>{l.label}</span>
              <span className="font-semibold tabular">{formatMoney(l.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs font-medium mt-1.5">Cash, card or bank transfer. You can&apos;t finish the delivery without it.</p>
    </div>
  );
}
