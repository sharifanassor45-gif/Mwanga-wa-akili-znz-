import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clock,
  Coins,
  Layers,
  PlusCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  activatePlanOrTopUp,
  fetchCreditTransactions,
  getEffectiveWalletState,
} from '../lib/firebase';
import {
  CreditTransaction,
  LIMITS,
  PLAN_OPTIONS,
  PlanOption,
  TOPUP_PACKS,
  TopUpPack,
  UserProfile,
} from '../types';

interface PlansViewProps {
  profile: UserProfile;
  onProfileUpdate: (updated: UserProfile) => void;
  onGoToStudio: () => void;
}

type PendingCheckout =
  | { kind: 'plan'; item: PlanOption }
  | { kind: 'topup'; item: TopUpPack };

export const PlansView: React.FC<PlansViewProps> = ({
  profile,
  onProfileUpdate,
  onGoToStudio,
}) => {
  const [selectedBillingTab, setSelectedBillingTab] = useState<'plans' | 'topup'>('plans');
  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckout | null>(null);
  const [processing, setProcessing] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loadingTx, setLoadingTx] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const wallet = getEffectiveWalletState(profile, nowMs);

  useEffect(() => {
    if (wallet.secondsUntilMinuteReset <= 0) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [wallet.secondsUntilMinuteReset]);

  const loadHistory = async () => {
    setLoadingTx(true);
    try {
      const list = await fetchCreditTransactions(profile.uid);
      setTransactions(list);
    } catch {
      // Handled gracefully
    } finally {
      setLoadingTx(false);
    }
  };

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.uid]);

  const handleConfirmPurchase = async () => {
    if (!pendingCheckout) return;
    setProcessing(true);
    setErrorMsg(null);
    setSuccessBanner(null);

    try {
      let updated: UserProfile;
      if (pendingCheckout.kind === 'plan') {
        const plan = pendingCheckout.item;
        updated = await activatePlanOrTopUp(profile, {
          type: plan.key === 'weekly' ? 'plan_weekly' : 'plan_monthly',
          creditsAdded: plan.creditsAdded,
          durationDays: plan.durationDays,
          description: `${plan.title} (+${plan.creditsAdded} masalio)`,
        });
        setSuccessBanner(`${plan.title} kimewashwa! Masalio ${plan.creditsAdded} yameongezwa.`);
      } else {
        const pack = pendingCheckout.item;
        updated = await activatePlanOrTopUp(profile, {
          type: 'topup',
          creditsAdded: pack.credits,
          description: `Top-up ya masalio +${pack.credits}`,
        });
        setSuccessBanner(`Masalio ${pack.credits} ya ziada yameongezwa kwenye akaunti yako.`);
      }

      onProfileUpdate(updated);
      setPendingCheckout(null);
      await loadHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Imeshindikana kukamilisha muamala.');
    } finally {
      setProcessing(false);
    }
  };

  const planLabel =
    wallet.effectivePlan === 'weekly'
      ? 'Kifurushi cha Wiki'
      : wallet.effectivePlan === 'monthly'
      ? 'Kifurushi cha Mwezi'
      : 'Bure (Kila Siku)';

  const planExpiryText =
    wallet.effectivePlan !== 'free' && profile.planExpiresAtMs > nowMs
      ? new Date(profile.planExpiresAtMs).toLocaleDateString('sw-TZ', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-6 sm:py-8 pb-28 lg:pb-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#121417]">
            Masalio na Vifurushi
          </h1>
          <p className="mt-1 text-sm text-[#5B6068]">
            Kila siku unapata masalio 50 bure. Ongeza kifurushi au masalio ya ziada muda wowote.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToStudio}
          className="min-h-[44px] rounded-xl bg-[#121417] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#23272D] transition-colors whitespace-nowrap shrink-0"
        >
          Rudi Kwenye Studio
        </button>
      </div>

      {successBanner && (
        <div
          role="status"
          className="mb-5 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-800 hover:text-emerald-950"
            aria-label="Funga ujumbe"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mb-5 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
        >
          {errorMsg}
        </div>
      )}

      {/* Wallet Overview */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="rounded-2xl bg-[#121417] text-white p-5">
          <div className="flex items-center justify-between gap-2 text-xs text-white/75">
            <span>Salio Lako Lililobaki</span>
            <Coins className="w-4 h-4 text-[#E5A93B]" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tabular-nums">
            {wallet.totalAvailable}
          </div>
          <div className="mt-2 text-xs text-white/80 flex flex-wrap items-center gap-x-2">
            <span className="font-mono tabular-nums">
              Bure leo: {wallet.dailyFree}/{LIMITS.DAILY_FREE_CREDITS}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Ziada: {wallet.bonus}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-5">
          <div className="flex items-center justify-between gap-2 text-xs text-[#5B6068]">
            <span>Kikomo cha Dakika</span>
            <Clock className="w-4 h-4 text-[#C87D12]" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#121417]">
            {wallet.minuteRemaining}
            <span className="text-base font-normal text-[#5B6068]">/{LIMITS.MINUTE_RATE_LIMIT}</span>
          </div>
          <p className="mt-2 text-xs text-[#5B6068]">
            {wallet.secondsUntilMinuteReset > 0
              ? `Umetumia ${wallet.minuteUsed} dakika hii · Inaweka upya baada ya sekunde ${wallet.secondsUntilMinuteReset}`
              : 'Hadi masalio 10 yanaruhusiwa kwa dakika'}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-5">
          <div className="flex items-center justify-between gap-2 text-xs text-[#5B6068]">
            <span>Kifurushi cha Sasa</span>
            <Layers className="w-4 h-4 text-[#0D9488]" />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-[#121417]">
            {planLabel}
          </div>
          <p className="mt-2 text-xs text-[#5B6068]">
            {planExpiryText
              ? `Kinatumika hadi ${planExpiryText}`
              : 'Masalio 50 bure yanaongezwa kila siku'}
          </p>
        </div>
      </section>

      {/* Segmented Switch: Vifurushi (Wiki/Mwezi) vs Ongeza Masalio (Top-Up) */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EAE6DD] rounded-xl mb-6">
        <button
          type="button"
          onClick={() => setSelectedBillingTab('plans')}
          className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
            selectedBillingTab === 'plans'
              ? 'bg-white text-[#121417] shadow-xs'
              : 'text-[#5B6068] hover:text-[#121417]'
          }`}
        >
          Vifurushi (Wiki na Mwezi)
        </button>
        <button
          type="button"
          onClick={() => setSelectedBillingTab('topup')}
          className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
            selectedBillingTab === 'topup'
              ? 'bg-white text-[#121417] shadow-xs'
              : 'text-[#5B6068] hover:text-[#121417]'
          }`}
        >
          Ongeza Masalio (Top-Up)
        </button>
      </div>

      {selectedBillingTab === 'plans' ? (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
          {PLAN_OPTIONS.map((plan) => {
            const isCurrent = wallet.effectivePlan === plan.key;
            return (
              <div
                key={plan.key}
                className={`rounded-2xl border p-6 flex flex-col justify-between ${
                  plan.key === 'monthly'
                    ? 'bg-white border-[#121417]'
                    : 'bg-white border-[#E6E2DA]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5B6068]">
                    <span>{plan.periodLabel}</span>
                    {isCurrent && (
                      <span className="font-semibold text-[#0D9488]">Kifurushi Kinachotumika</span>
                    )}
                  </div>
                  <h2 className="mt-1 font-display text-2xl font-bold text-[#121417]">
                    {plan.title}
                  </h2>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-bold tabular-nums text-[#121417]">
                      {plan.priceLabel}
                    </span>
                    <span className="text-xs text-[#5B6068]">
                      / +{plan.creditsAdded} masalio
                    </span>
                  </div>

                  <ul className="mt-5 space-y-2.5 text-sm text-[#363A40]">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#C87D12] shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => setPendingCheckout({ kind: 'plan', item: plan })}
                  className={`mt-6 w-full min-h-[48px] rounded-xl px-5 py-3 text-sm font-semibold transition-colors ${
                    plan.key === 'monthly'
                      ? 'bg-[#C87D12] text-white hover:bg-[#B06C0D]'
                      : 'bg-[#121417] text-white hover:bg-[#23272D]'
                  }`}
                >
                  {isCurrent ? `Ongeza Muda (${plan.title})` : `Chagua ${plan.title}`}
                </button>
              </div>
            );
          })}
        </section>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {TOPUP_PACKS.map((pack) => (
            <div
              key={pack.id}
              className="rounded-2xl bg-white border border-[#E6E2DA] p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-2xl font-bold tabular-nums text-[#121417]">
                    +{pack.credits}
                  </span>
                  <PlusCircle className="w-5 h-5 text-[#C87D12]" />
                </div>
                <p className="text-xs font-medium text-[#5B6068] mt-0.5">Masalio ya Ziada</p>
                <p className="mt-3 font-mono text-lg font-bold tabular-nums text-[#121417]">
                  {pack.priceLabel}
                </p>
                <p className="mt-1 text-xs text-[#5B6068]">{pack.note}</p>
              </div>

              <button
                type="button"
                onClick={() => setPendingCheckout({ kind: 'topup', item: pack })}
                className="mt-5 w-full min-h-[46px] rounded-xl bg-[#121417] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#23272D] transition-colors"
              >
                Ongeza +{pack.credits}
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Credit Cost Reference Table */}
      <section className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 mb-8">
        <h2 className="font-display text-lg font-bold text-[#121417] mb-1">
          Mwongozo wa Gharama za Masalio
        </h2>
        <p className="text-xs text-[#5B6068] mb-4">
          Gharama inategemea muda wa video (sekunde 2–10) na ubora (360p au 720p).
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E6E2DA] text-[#5B6068]">
                <th className="py-2 pr-4 font-medium">Muda wa Video</th>
                <th className="py-2 px-4 font-medium">360p (Kawaida)</th>
                <th className="py-2 pl-4 font-medium">720p (HD Angavu)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE4] font-mono tabular-nums">
              {[2, 4, 6, 8, 10].map((sec) => (
                <tr key={sec}>
                  <td className="py-2.5 pr-4 font-sans font-medium text-[#121417]">
                    Sekunde {sec}
                  </td>
                  <td className="py-2.5 px-4 text-[#363A40]">
                    {Math.max(1, Math.ceil(sec / 2))} masalio
                  </td>
                  <td className="py-2.5 pl-4 text-[#121417] font-semibold">
                    {sec} masalio
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Transaction History */}
      <section className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold text-[#121417] mb-4">
          Historia ya Masalio
        </h2>
        {loadingTx ? (
          <p className="text-sm text-[#5B6068]">Inapakia historia...</p>
        ) : transactions.length === 0 ? (
          <p className="text-sm text-[#5B6068]">Bado hakuna miamala ya masalio.</p>
        ) : (
          <div className="divide-y divide-[#F0ECE4]">
            {transactions.map((tx) => {
              const isPositive = tx.amount >= 0;
              return (
                <div
                  key={tx.id}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isPositive ? 'bg-emerald-50 text-emerald-700' : 'bg-[#F3F1EC] text-[#121417]'
                      }`}
                    >
                      {isPositive ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#121417] truncate">
                        {tx.description}
                      </p>
                      <p className="text-xs text-[#5B6068]">
                        {new Date(tx.createdAtMs).toLocaleString('sw-TZ', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-mono text-sm font-bold tabular-nums whitespace-nowrap shrink-0 ${
                      isPositive ? 'text-emerald-700' : 'text-[#121417]'
                    }`}
                  >
                    {isPositive ? `+${tx.amount}` : tx.amount}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Confirmation Modal */}
      {pendingCheckout && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E2DA] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-[#121417]">
                Thibitisha Muamala
              </h3>
              <button
                type="button"
                disabled={processing}
                onClick={() => setPendingCheckout(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6068] hover:bg-[#F3F1EC]"
                aria-label="Funga"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#5B6068]">Chaguo</span>
                <span className="font-semibold text-[#121417]">
                  {pendingCheckout.kind === 'plan'
                    ? pendingCheckout.item.title
                    : `Top-Up +${pendingCheckout.item.credits} Masalio`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5B6068]">Masalio yatakayoongezwa</span>
                <span className="font-mono font-bold tabular-nums text-emerald-700">
                  +
                  {pendingCheckout.kind === 'plan'
                    ? pendingCheckout.item.creditsAdded
                    : pendingCheckout.item.credits}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5B6068]">Gharama</span>
                <span className="font-mono font-bold tabular-nums text-[#121417]">
                  {pendingCheckout.item.priceLabel}
                </span>
              </div>
            </div>

            <p className="mt-3 text-xs text-[#5B6068] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
              <span>
                Masalio mapya yataongezwa mara moja kwenye salio la akaunti yako ya Mwangaza ZNZ.
              </span>
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={processing}
                onClick={() => setPendingCheckout(null)}
                className="min-h-[48px] rounded-xl border border-[#E6E2DA] bg-white px-4 py-2.5 text-sm font-semibold text-[#121417] hover:bg-[#F3F1EC]"
              >
                Ghairi
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={handleConfirmPurchase}
                className="min-h-[48px] rounded-xl bg-[#C87D12] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B06C0D] disabled:opacity-60"
              >
                {processing ? 'Inawasha...' : 'Thibitisha'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
