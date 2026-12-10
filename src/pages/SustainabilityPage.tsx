import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Calendar, Info, RefreshCw, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import type { BorrowRequest } from '../types/eventpool';

const MONTHS = [
  { value: '01', label: 'Jan' },
  { value: '02', label: 'Feb' },
  { value: '03', label: 'Mar' },
  { value: '04', label: 'Apr' },
  { value: '05', label: 'May' },
  { value: '06', label: 'Jun' },
  { value: '07', label: 'Jul' },
  { value: '08', label: 'Aug' },
  { value: '09', label: 'Sep' },
  { value: '10', label: 'Oct' },
  { value: '11', label: 'Nov' },
  { value: '12', label: 'Dec' },
];

function getCompletionMonth(request: BorrowRequest): string {
  return (
    request.actualReturnDate ||
    request.returnedDate ||
    request.returnVerifiedAt ||
    request.updatedAt ||
    request.expectedReturnDate ||
    ''
  ).slice(5, 7);
}

interface MetricsSummary {
  completedCycles: number;
  unitsReused: number;
  expenditureAvoided: number;
  purchaseIntentCycles: number;
  weightReused: number;
  monthlyTrend?: Array<{ month: string; cycles: number; units: number }>;
  categoryBreakdown?: Array<{ category: string; units: number }>;
}

export const SustainabilityPage: React.FC = () => {
  const { dataMode, clubs, resources, requests, currentUser, getClubById, getResourceById } =
    useApp();

  const isAdmin = currentUser?.role === 'admin';
  const isClubRep = currentUser?.role === 'club_rep' && Boolean(currentUser.clubId);
  const ownClub = getClubById(currentUser?.clubId);

  const getPeelProgress = (event: React.PointerEvent<HTMLButtonElement>) => {
    const sheet = event.currentTarget.closest('[data-peel-sheet]');
    if (!sheet) return 0;

    const bounds = sheet.getBoundingClientRect();
    const horizontal = (bounds.right - event.clientX) / bounds.width;
    const vertical = (bounds.bottom - event.clientY) / bounds.height;
    return Math.max(0, Math.min(1, (horizontal + vertical) / 2));
  };

  const beginPeel = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || stickersRemoved) return;
    setIsPeeling(true);
    setPeelProgress(getPeelProgress(event));
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const movePeel = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isPeeling) return;
    setPeelProgress(getPeelProgress(event));
  };

  const finishPeel = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isPeeling) return;

    const progress = getPeelProgress(event);
    setIsPeeling(false);
    if (progress > 0.5) {
      setPeelProgress(progress);
      setStickersRemoved(true);
      return;
    }
    setPeelProgress(0);
  };

  const cancelPeel = () => {
    setIsPeeling(false);
    setPeelProgress(0);
  };

  const [adminSelectedClubId, setAdminSelectedClubId] = useState<string>('all');
  const [startMonth, setStartMonth] = useState('06');
  const [endMonth, setEndMonth] = useState('12');
  const [remoteMetrics, setRemoteMetrics] = useState<MetricsSummary | null>(null);
  const [metricsStatus, setMetricsStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const [isPeeling, setIsPeeling] = useState(false);
  const [peelProgress, setPeelProgress] = useState(0);
  const [stickersRemoved, setStickersRemoved] = useState(false);

  // Club accounts are strictly scoped to their own club; Admin sees platform-wide + filter
  const effectiveClubId = isClubRep
    ? currentUser!.clubId!
    : adminSelectedClubId;
  const selectedMonths = useMemo(
    () =>
      MONTHS.slice(
        MONTHS.findIndex((month) => month.value === startMonth),
        MONTHS.findIndex((month) => month.value === endMonth) + 1
      ),
    [startMonth, endMonth]
  );
  const selectedMonthValues = useMemo(
    () => selectedMonths.map((month) => month.value),
    [selectedMonths]
  );
  const selectedPeriodLabel = `${selectedMonths[0]?.label}–${selectedMonths[selectedMonths.length - 1]?.label} 2026`;
  
  useEffect(() => {
    if (dataMode === 'demo') {
      setRemoteMetrics(null);
      setMetricsStatus('ready');
      return;
    }
    let active = true;
    setMetricsStatus('loading');
    api.metrics
      .getSummary({
        clubId: effectiveClubId === 'all' ? undefined : effectiveClubId,
        startMonth,
        endMonth,
      })
      .then((res) => {
        if (active && res.success && res.data) {
          setRemoteMetrics(res.data);
          setMetricsStatus('ready');
        } else if (active) {
          setRemoteMetrics(null);
          setMetricsStatus('error');
        }
      })
      .catch(() => {
        if (active) {
          setRemoteMetrics(null);
          setMetricsStatus('error');
        }
      });
    return () => {
      active = false;
    };
  }, [dataMode, effectiveClubId, startMonth, endMonth, reloadKey]);

  const completedRequests = useMemo(() => {
    return requests.filter((req) => {
      if (req.status !== 'Completed') return false;
      if (
        effectiveClubId !== 'all' &&
        req.ownerClubId !== effectiveClubId &&
        req.borrowerClubId !== effectiveClubId
      ) {
        return false;
      }
      return selectedMonthValues.includes(getCompletionMonth(req));
    });
  }, [requests, effectiveClubId, selectedMonthValues.join(',')]);

  const metrics = useMemo(() => {
    if (dataMode === 'live') {
      if (!remoteMetrics) return null;
      return {
        completedCycles: Number(remoteMetrics.completedCycles ?? 0),
        unitsReused: Number(remoteMetrics.unitsReused ?? 0),
        expenditureAvoided: Math.round(Number(remoteMetrics.expenditureAvoided ?? 0)),
        purchaseIntentCount: Number(remoteMetrics.purchaseIntentCycles ?? 0),
        weightReused: Math.max(0, Math.round(Number(remoteMetrics.weightReused ?? 0))),
      };
    }

    const completedCycles = completedRequests.length;
    const unitsReused = completedRequests.reduce(
      (sum, r) => sum + (r.verification?.reusable ?? r.requestedQuantity),
      0
    );

    const purchaseIntentCycles = completedRequests.filter(
      (r) => r.wouldOtherwisePurchase
    );
    const computedExpenditure = purchaseIntentCycles.reduce((sum, r) => {
      const res = getResourceById(r.resourceId);
      const qty = r.verification?.reusable ?? r.requestedQuantity;
      return sum + qty * (res?.estimatedUnitCostRM || 0);
    }, 0);

    const computedWeight = completedRequests.reduce((sum, r) => {
      const res = getResourceById(r.resourceId);
      const qty = r.verification?.reusable ?? r.requestedQuantity;
      return sum + qty * (res?.estimatedUnitWeightKg || 0);
    }, 0);

    return {
      completedCycles,
      unitsReused,
      expenditureAvoided: Math.round(computedExpenditure),
      purchaseIntentCount: purchaseIntentCycles.length,
      weightReused: Math.max(0, Math.round(computedWeight)),
    };
  }, [dataMode, remoteMetrics, completedRequests, getResourceById]);

  const monthlyData = useMemo(() => {
    if (
      dataMode === 'live' &&
      remoteMetrics?.monthlyTrend &&
      remoteMetrics.monthlyTrend.length > 0
    ) {
      return remoteMetrics.monthlyTrend;
    }

    return selectedMonths.map(({ value, label }) => {
      const matches = completedRequests.filter(
        (request) => getCompletionMonth(request) === value
      );
      return {
        month: label,
        cycles: matches.length,
        units: matches.reduce(
          (sum, r) => sum + (r.verification?.reusable ?? r.requestedQuantity),
          0
        ),
      };
    });
  }, [dataMode, remoteMetrics, completedRequests, selectedMonths]);

  const maxMonthlyUnits = Math.max(1, ...monthlyData.map((m) => m.units));

  const categoryBreakdown = useMemo(() => {
    if (
      dataMode === 'live' &&
      remoteMetrics?.categoryBreakdown &&
      remoteMetrics.categoryBreakdown.length > 0
    ) {
      return remoteMetrics.categoryBreakdown.map((c) => ({
        label: c.category,
        units: Number(c.units ?? 0),
      }));
    }

    const counts: Record<string, number> = {
      Furniture: 0,
      Equipment: 0,
      Decorations: 0,
      Others: 0,
    };

    completedRequests.forEach((req) => {
      const res = getResourceById(req.resourceId);
      const qty = req.verification?.reusable ?? req.requestedQuantity;
      if (res?.category === 'Furniture') counts.Furniture += qty;
      else if (
        res?.category === 'Audio Equipment' ||
        res?.category === 'Electronics'
      )
        counts.Equipment += qty;
      else if (res?.category === 'Decorations' || res?.category === 'Lighting')
        counts.Decorations += qty;
      else counts.Others += qty;
    });

    return Object.entries(counts).map(([label, units]) => ({ label, units }));
  }, [dataMode, remoteMetrics, completedRequests, getResourceById]);

  const totalCategoryUnits = Math.max(
    1,
    categoryBreakdown.reduce((s, c) => s + c.units, 0)
  );

  const scopedListingsCount = useMemo(() => {
    const active = resources.filter((r) => !r.archived);
    if (effectiveClubId === 'all') return active.length;
    return active.filter((r) => r.clubId === effectiveClubId).length;
  }, [resources, effectiveClubId]);

  if (dataMode === 'live' && metricsStatus !== 'ready') {
    return (
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white rounded-2xl border border-[#E5E2D9] p-6">
          {metricsStatus === 'loading' ? (
            <p role="status" className="text-sm text-[#4A554E]">
              Loading sustainability data from verified borrowing records...
            </p>
          ) : (
            <div role="alert" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-[#8C2220] shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-[#8C2220]">
                    Unable to load sustainability data
                  </p>
                  <p className="text-xs text-[#731A19] mt-1">
                    Metrics are unavailable. They have not been replaced with demo or estimated fallback values.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="inline-flex items-center gap-2 px-4 h-10 rounded-xl border border-[#D4D1C7] text-sm font-medium text-[#1F3626] hover:bg-[#FAF8F2]"
              >
                <RefreshCw className="w-4 h-4" />
                Retry
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const displayMetrics = metrics ?? {
    completedCycles: 0,
    unitsReused: 0,
    expenditureAvoided: 0,
    purchaseIntentCount: 0,
    weightReused: 0,
  };

  const metricCards = [
    {
      id: 'completed-cycles',
      label: 'Completed sharing cycles',
      value: String(displayMetrics.completedCycles),
      detail: 'Verified returns · recorded activity',
      surfaceClass: 'bg-white border-[#E5E2D9]',
      labelClass: 'text-[#4A554E]',
      detailClass: 'text-[#6B766E]',
    },
    {
      id: 'resources-reused',
      label: 'Individual resources reused',
      value: String(displayMetrics.unitsReused),
      detail: 'Units reused across completed cycles',
      surfaceClass: 'bg-white border-[#E5E2D9]',
      labelClass: 'text-[#4A554E]',
      detailClass: 'text-[#6B766E]',
    },
    {
      id: 'expenditure-avoided',
      label: 'Estimated expenditure avoided',
      value: `RM ${displayMetrics.expenditureAvoided.toLocaleString()}`,
      detail: `Purchase intent supported · ${displayMetrics.purchaseIntentCount} of ${displayMetrics.completedCycles} cycles`,
      surfaceClass: 'bg-[#DCE7D8] border-[#C9DBC4]',
      labelClass: 'text-[#2D4A35]',
      detailClass: 'text-[#3D4B41]',
    },
    {
      id: 'weight-reused',
      label: 'Estimated reused-resource weight',
      value: `${displayMetrics.weightReused} kg`,
      detail: `Reliable records across ${scopedListingsCount} active listings`,
      surfaceClass: 'bg-[#DCE7D8] border-[#C9DBC4]',
      labelClass: 'text-[#2D4A35]',
      detailClass: 'text-[#3D4B41]',
    },
  ];

  const renderMetricContent = (card: (typeof metricCards)[number]) => (
    <>
      <p className={`text-xs font-medium ${card.labelClass}`}>{card.label}</p>
      <p className="text-3xl font-bold text-[#1F3626] mt-2 tabular-nums">
        {card.value}
      </p>
      <p className={`text-xs mt-1 tabular-nums ${card.detailClass}`}>
        {card.detail}
      </p>
    </>
  );

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header & Role-Aware Scope Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#6B766E] mb-1">
            {isClubRep
              ? `Sustainability / ${ownClub?.acronym} Club Board`
              : isAdmin
              ? 'Sustainability / Platform-Wide Admin Board'
              : 'Home / Sustainability Overview'}
          </p>
          <h1 className="text-3xl font-bold text-[#1F3626] tracking-tight">
            {isClubRep
              ? `${ownClub?.acronym} Sustainability Overview`
              : 'Platform Sustainability Overview'}
          </h1>
          <p className="text-sm text-[#4A554E] mt-1">
            {isClubRep
              ? `Showing verified circular sharing impact strictly for ${ownClub?.name}.`
              : 'Small shares. Lasting change. Platform-wide impact across Universiti Malaya student clubs.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isClubRep ? (
            <span className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-[#DCE7D8] text-xs font-semibold text-[#1F3626]">
              <Users className="w-4 h-4 text-[#2D4A35]" />
              {ownClub?.acronym} Only
            </span>
          ) : (
            <div className="relative flex items-center">
              <Users className="w-4 h-4 text-[#4A554E] absolute left-3.5 pointer-events-none" />
              <select
                value={adminSelectedClubId}
                onChange={(e) => setAdminSelectedClubId(e.target.value)}
                aria-label="Filter by UM club"
                className="h-10 pl-9 pr-8 rounded-full bg-white border border-[#D4D1C7] text-xs font-semibold text-[#1F3626] cursor-pointer focus:border-[#2D4A35] focus:outline-none"
              >
                <option value="all">All UM clubs (Platform)</option>
                {clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.acronym}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 rounded-full border border-[#D4D1C7] bg-white px-3 py-1.5">
            <Calendar className="h-4 w-4 text-[#4A554E]" aria-hidden="true" />
            <label htmlFor="sustainability-start-month" className="text-xs text-[#4A554E]">
              From
            </label>
            <select
              id="sustainability-start-month"
              value={startMonth}
              onChange={(event) => setStartMonth(event.target.value)}
              aria-label="Start month"
              className="h-8 rounded-full bg-transparent px-1 text-xs font-semibold text-[#1F3626] cursor-pointer focus:outline-none"
            >
              {MONTHS.filter((month) => month.value <= endMonth).map((month) => (
                <option key={month.value} value={month.value}>
                  {month.label}
                </option>
              ))}
            </select>
            <label htmlFor="sustainability-end-month" className="text-xs text-[#4A554E]">
              To
            </label>
            <select
              id="sustainability-end-month"
              value={endMonth}
              onChange={(event) => setEndMonth(event.target.value)}
              aria-label="End month"
              className="h-8 rounded-full bg-transparent px-1 text-xs font-semibold text-[#1F3626] cursor-pointer focus:outline-none"
            >
              {MONTHS.filter((month) => month.value >= startMonth).map((month) => (
                <option key={month.value} value={month.value}>
                  {month.label}
                </option>
              ))}
            </select>
            <span className="text-xs font-semibold text-[#1F3626]">2026</span>
          </div>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="relative">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {metricCards.map((card) => (
            <div
              key={card.id}
              className={`min-w-0 rounded-2xl border p-5 ${card.surfaceClass}`}
            >
              {renderMetricContent(card)}
            </div>
          ))}
        </div>
        <div
          data-peel-sheet
          className={`metric-sticker${isPeeling ? ' is-peeling' : ''}${
            stickersRemoved ? ' is-removed' : ''
          }`}
          style={{ '--peel-cut': `${peelProgress * 100}%` } as React.CSSProperties}
          aria-hidden={stickersRemoved}
        >
          <div
            aria-hidden="true"
            className="metric-sticker__face"
          >
            <div className="metric-sticker__message">
              <p className="metric-sticker__eyebrow">Sustainability impact</p>
              <p className="metric-sticker__title">
                peel to reveal your achievement
              </p>
              <p className="metric-sticker__hint">
                Drag the curled corner to uncover your stats
              </p>
            </div>
          </div>
          <div
            aria-hidden="true"
            className="metric-sticker__backing"
          />
          <button
            type="button"
            className="metric-peel-handle"
            aria-label="Drag to peel away the sticker and reveal all four statistic cards"
            title="Drag this corner to reveal all four statistic cards"
            disabled={stickersRemoved}
            tabIndex={stickersRemoved ? -1 : 0}
            onPointerDown={beginPeel}
            onPointerMove={movePeel}
            onPointerUp={finishPeel}
            onPointerCancel={cancelPeel}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setStickersRemoved(true);
              }
            }}
          />
        </div>
      </div>

      {/* Middle Row: Bar Chart + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Sharing, Month by Month */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-[#E5E2D9] p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#1F3626]">
                Sharing, Month by Month
              </h2>
              <p className="text-xs text-[#6B766E] mt-1">
                Item reuse instances · Completed cycles shown below each month
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#DCE7D8] text-xs font-semibold text-[#23452C]">
              Recorded activity
            </span>
          </div>

          <div className="mt-8 flex items-end justify-between gap-3 sm:gap-6 h-52 pt-6 border-b border-[#EFECE3] pb-3 px-2">
            {monthlyData.map((item, idx) => {
              const heightPct =
                item.units === 0
                  ? 4
                  : Math.max(8, Math.round((item.units / maxMonthlyUnits) * 100));
              const isLatest = idx === monthlyData.length - 1;
              return (
                <div
                  key={item.month}
                  className="flex-1 flex flex-col items-center justify-end h-full group"
                >
                  <span className="text-xs font-semibold text-[#1F3626] mb-1.5 tabular-nums">
                    {item.units}
                  </span>
                  <div className="w-full max-w-[44px] flex-1 flex items-end">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-lg transition-all duration-200 ${
                        item.units === 0
                          ? 'bg-[#EFECE3]'
                         : isLatest
                          ? 'bg-[#2D4A35]'
                          : 'bg-[#81957D] group-hover:bg-[#5E7659]'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 sm:gap-6 pt-3 px-2">
            {monthlyData.map((item) => (
              <div key={item.month} className="flex-1 text-center">
                <p className="text-xs font-semibold text-[#1F3626]">
                  {item.month}
                </p>
                <p className="text-[11px] text-[#6B766E] tabular-nums">
                  {item.cycles} cycle{item.cycles === 1 ? '' : 's'}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* What we kept in use */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-[#E5E2D9] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-[#1F3626]">
                What we kept in use
              </h2>
              <span className="text-xs text-[#6B766E] tabular-nums">
                {displayMetrics.unitsReused} reuse instances
              </span>
            </div>

            <div className="space-y-5">
              {categoryBreakdown.map((cat) => {
                const pct = Math.round((cat.units / totalCategoryUnits) * 100);
                return (
                  <div key={cat.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-[#1F3626]">
                        {cat.label}
                      </span>
                      <span className="font-semibold text-[#1F3626] tabular-nums">
                        {cat.units} units
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#EFECE3] overflow-hidden">
                      <div
                        style={{ width: `${Math.max(4, pct)}%` }}
                        className="h-full rounded-full bg-[#2D4A35]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-xs text-[#6B766E] pt-6">
            Categorized from verified owner return logs{isClubRep ? ` for ${ownClub?.acronym}` : ' across UM clubs'}.
          </p>
        </div>
      </div>

      {/* Bottom: A transparent view of our impact (Updated expenditure calculation explanation!) */}
      <div className="bg-white rounded-3xl border border-[#E5E2D9] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[#2D4A35]" />
            <h2 className="text-base font-bold text-[#1F3626]">
              A transparent view of our impact
            </h2>
          </div>
          <span className="text-xs text-[#6B766E]">
            Selected period · {selectedPeriodLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-[#4A554E] leading-relaxed">
          <div>
            <p className="font-bold text-[#1F3626] mb-1">
              Activity &ne; estimates
            </p>
            <p>
              {displayMetrics.completedCycles} owner-verified completed cycles;{' '}
              {displayMetrics.unitsReused} reusable units returned. Repeat reuse counts
              again. Pending or unverified returns are excluded.
            </p>
          </div>
          <div>
            <p className="font-bold text-[#1F3626] mb-1">
              Expenditure · {displayMetrics.purchaseIntentCount} of{' '}
              {displayMetrics.completedCycles} cycles
            </p>
            <p>
              RM {displayMetrics.expenditureAvoided.toLocaleString()} total estimated
              replacement cost across cycles where the borrower confirmed they
              would otherwise purchase new. Peer-to-peer club sharing carries no
              borrowing fee.
            </p>
          </div>
          <div>
            <p className="font-bold text-[#1F3626] mb-1">
              Reused weight · Reliable item records
            </p>
            <p>
              {displayMetrics.weightReused} kg calculated from documented item unit
              weights across verified returns. Items without weight records are
              excluded rather than guessed.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
