const PERIOD_MONTHS = {
  jun_nov: ['06', '07', '08', '09', '10', '11'],
  q4: ['10', '11'],
};

const MONTH_LABELS = {
  '06': 'Jun',
  '07': 'Jul',
  '08': 'Aug',
  '09': 'Sep',
  '10': 'Oct',
  '11': 'Nov',
};

function nonNegativeNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function getCompletedDate(request) {
  const value =
    request.actualReturnDate ||
    request.returnedDate ||
    request.expectedReturnDate ||
    request.returnVerifiedAt ||
    request.updatedAt ||
    '';
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value?.toDate === 'function') return value.toDate().toISOString();
  if (Number.isFinite(value?._seconds)) {
    return new Date(value._seconds * 1000).toISOString();
  }
  return '';
}

function getReusableQuantity(request) {
  const value =
    request.usableQuantity ??
    request.verification?.reusable ??
    request.returnedQuantity;
  return Number.isSafeInteger(Number(value)) && Number(value) >= 0
    ? Number(value)
    : 0;
}

export function calculateSustainabilityMetrics({
  requests,
  resources,
  clubId,
  period = 'jun_nov',
}) {
  const months = PERIOD_MONTHS[period] || PERIOD_MONTHS.jun_nov;
  const resourceById = new Map(
    resources.map((resource) => [
      resource.resourceId || resource.id,
      resource,
    ])
  );
  const monthly = new Map(
    months.map((month) => [
      month,
      { month: MONTH_LABELS[month], cycles: 0, units: 0 },
    ])
  );
  const categoryUnits = new Map([
    ['Furniture', 0],
    ['Equipment', 0],
    ['Decorations', 0],
    ['Others', 0],
  ]);
  let completedCycles = 0;
  let unitsReused = 0;
  let purchaseIntentCycles = 0;
  let expenditureAvoided = 0;
  let weightReused = 0;

  for (const request of requests) {
    if (request.status !== 'Completed') continue;
    if (
      clubId &&
      request.ownerClubId !== clubId &&
      (request.borrowerClubId || request.requesterClubId) !== clubId
    ) {
      continue;
    }

    const completedDate = getCompletedDate(request);
    const year = completedDate.slice(0, 4);
    const month = completedDate.slice(5, 7);
    if (year !== '2026' || !months.includes(month)) continue;

    completedCycles += 1;
    const reused = getReusableQuantity(request);
    unitsReused += reused;

    const resource = resourceById.get(request.resourceId);
    const unitWeight = nonNegativeNumber(
      request.estimatedUnitWeightAtBorrowing ?? resource?.estimatedUnitWeight
    );
    weightReused += reused * unitWeight;

    const category = resource?.category;
    if (category === 'Furniture') {
      categoryUnits.set('Furniture', categoryUnits.get('Furniture') + reused);
    } else if (['Audio Equipment', 'Electronics'].includes(category)) {
      categoryUnits.set('Equipment', categoryUnits.get('Equipment') + reused);
    } else if (['Decorations', 'Lighting'].includes(category)) {
      categoryUnits.set('Decorations', categoryUnits.get('Decorations') + reused);
    } else {
      categoryUnits.set('Others', categoryUnits.get('Others') + reused);
    }

    const monthlyEntry = monthly.get(month);
    monthlyEntry.cycles += 1;
    monthlyEntry.units += reused;

    if (
      request.wouldHavePurchased === true ||
      request.wouldOtherwisePurchase === true
    ) {
      purchaseIntentCycles += 1;
      const unitCost = nonNegativeNumber(
        request.estimatedUnitCostAtBorrowing ?? resource?.estimatedUnitCost
      );
      expenditureAvoided += reused * unitCost;
    }
  }

  return {
    completedCycles,
    unitsReused,
    expenditureAvoided: Math.round(expenditureAvoided * 100) / 100,
    purchaseIntentCycles,
    weightReused: Math.round(weightReused * 100) / 100,
    monthlyTrend: [...monthly.values()],
    categoryBreakdown: [...categoryUnits].map(([category, units]) => ({
      category,
      units,
    })),
    completedTransactions: completedCycles,
    totalReusedUnits: unitsReused,
    estimatedCostSavedRM: Math.round(expenditureAvoided * 100) / 100,
    estimatedWasteAvoidedKg: Math.round(weightReused * 100) / 100,
  };
}
