const roundMoney = (amount) =>
  Math.round((amount + Number.EPSILON) * 100) / 100;

const isValidDateKey = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const addPaymentDate = (firstDate, index, frequency) => {
  const [year, month, day] = firstDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (frequency === 'weekly') {
    date.setUTCDate(date.getUTCDate() + index * 7);
  } else if (frequency === 'biweekly') {
    date.setUTCDate(date.getUTCDate() + index * 14);
  } else {
    const targetMonth = month - 1 + index;
    const lastDay = new Date(Date.UTC(year, targetMonth + 1, 0)).getUTCDate();
    date.setUTCFullYear(year, targetMonth, Math.min(day, lastDay));
  }

  return date.toISOString().slice(0, 10);
};

const validateSimulationInput = (input, today) => {
  const errors = {};
  const purchaseName = typeof input.purchaseName === 'string'
    ? input.purchaseName.trim()
    : '';
  const purchaseAmount = Number(input.purchaseAmount);
  const installmentCount = Number(input.installmentCount);
  const frequency = input.paymentFrequency;
  const firstDueDate = input.firstDueDate;

  if (purchaseName.length < 2 || purchaseName.length > 100) {
    errors.purchaseName = 'Purchase name must contain 2 to 100 characters.';
  }

  if (!Number.isFinite(purchaseAmount) || purchaseAmount <= 0 || purchaseAmount > 10000000) {
    errors.purchaseAmount = 'Purchase amount must be greater than ₱0 and no more than ₱10,000,000.';
  } else if (Math.round(purchaseAmount * 100) !== purchaseAmount * 100) {
    errors.purchaseAmount = 'Purchase amount must have no more than 2 decimal places.';
  }

  if (!Number.isInteger(installmentCount) || installmentCount < 1 || installmentCount > 60) {
    errors.installmentCount = 'Installment count must be a whole number from 1 to 60.';
  }

  if (!['weekly', 'biweekly', 'monthly'].includes(frequency)) {
    errors.paymentFrequency = 'Choose a supported payment frequency.';
  }

  if (!isValidDateKey(firstDueDate) || firstDueDate < today) {
    errors.firstDueDate = 'First payment date must be a valid date today or later.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    value: {
      purchaseName,
      purchaseAmount: roundMoney(purchaseAmount),
      installmentCount,
      paymentFrequency: frequency,
      firstDueDate,
    },
  };
};

const simulateAgainstProjection = (projection, input) => {
  const { summary } = projection;
  const cents = Math.round(input.purchaseAmount * 100);
  const baseCents = Math.floor(cents / input.installmentCount);
  let allocatedCents = 0;

  const paymentSchedule = Array.from(
    { length: input.installmentCount },
    (_, index) => {
      const paymentCents = index === input.installmentCount - 1
        ? cents - allocatedCents
        : baseCents;
      allocatedCents += paymentCents;

      return {
        paymentNumber: index + 1,
        dueDate: addPaymentDate(input.firstDueDate, index, input.paymentFrequency),
        paymentAmount: paymentCents / 100,
      };
    }
  );

  const dailyEvents = new Map();
  const addDailyEvent = (date, amount, type) => {
    if (!dailyEvents.has(date)) {
      dailyEvents.set(date, { income: 0, outflow: 0, scenarioOutflow: 0 });
    }
    const day = dailyEvents.get(date);
    if (type === 'income') day.income += amount;
    else {
      day.outflow += amount;
      if (type === 'scenario') day.scenarioOutflow += amount;
    }
  };

  (projection.futureCashFlows || []).forEach((event) => {
    const effectiveDate = event.projectionDate || event.date;

    addDailyEvent(
      effectiveDate,
      Number(event.amount) || 0,
      event.type
    );
  });
  paymentSchedule.forEach((payment) => {
    addDailyEvent(payment.dueDate, payment.paymentAmount, 'scenario');
  });

  const dates = [...dailyEvents.keys()].sort();
  let balance = Number(summary.actualBalance);
  let lowestProjectedBalance = balance;
  const timeline = [];
  const scheduleByDate = new Map();

  for (const date of dates) {
    const day = dailyEvents.get(date);
    balance = roundMoney(balance + day.income - day.outflow);
    lowestProjectedBalance = Math.min(lowestProjectedBalance, balance);
    timeline.push({
      date,
      income: roundMoney(day.income),
      outflow: roundMoney(day.outflow),
      scenarioOutflow: roundMoney(day.scenarioOutflow),
      projectedBalance: balance,
    });
    scheduleByDate.set(date, balance);
  }

  const resultSchedule = paymentSchedule.map((payment) => ({
    ...payment,
    projectedBalance: scheduleByDate.get(payment.dueDate),
  }));

  const status = lowestProjectedBalance < 0
    ? {
        label: 'Insufficient Funds',
        description: 'Your projected balance becomes negative during the proposed payment schedule.',
        className: 'danger',
      }
    : lowestProjectedBalance < Number(summary.reserveLimit)
      ? {
          label: 'High Financial Risk',
          description: 'At least one projected daily balance falls below your minimum reserve.',
          className: 'warning',
        }
      : {
          label: 'Affordable Based on Projection',
          description: 'Your projected balance stays at or above your minimum reserve throughout the modeled period.',
          className: 'healthy',
        };
  
// Identify the dates covered by the baseline and scenario projections.
// Use an empty array if the baseline timeline is unavailable.
const baselineTimeline = projection.projectionTimeline || [];

const baselineProjectionEndDate =
  baselineTimeline.length > 0
    ? baselineTimeline[baselineTimeline.length - 1].date
    : null;

const scenarioProjectionEndDate =
  timeline.length > 0
    ? timeline[timeline.length - 1].date
    : null;

  return {
    purchaseName: input.purchaseName,
    purchaseAmount: input.purchaseAmount,
    installmentCount: input.installmentCount,
    paymentFrequency: input.paymentFrequency,

    // Average amount, which may differ slightly from individual payments.
    paymentPerInstallment: roundMoney(
      input.purchaseAmount / input.installmentCount
    ),

    // Actual first payment from the rounded payment schedule.
    firstPaymentAmount: resultSchedule[0]?.paymentAmount ?? 0,

    projectedBalanceAfterPayment:
      resultSchedule[0]?.projectedBalance ?? summary.actualBalance,

    remainingBalanceAfterPurchase: roundMoney(
      Number(summary.actualBalance) - input.purchaseAmount
    ),

    baselineProjectedBalance: roundMoney(
      Number(summary.projectedBalance)
    ),

    baselineProjectionEndDate,
    scenarioProjectionEndDate,

    projectedBalanceAfterPurchase: roundMoney(balance),
    lowestProjectedBalance: roundMoney(lowestProjectedBalance),
    reserveLimit: roundMoney(Number(summary.reserveLimit)),

    paymentSchedule: resultSchedule,
    timeline,
    status,
  };
};

module.exports = {
  isValidDateKey,
  validateSimulationInput,
  simulateAgainstProjection,
};
