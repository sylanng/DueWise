
const roundMoney = (amount) =>
  Math.round((amount + Number.EPSILON) * 100) / 100;

// Convert dates into YYYY-MM-DD using Philippine time.
const getDateKey = (value) => {
  if (!value) return null;

  if (typeof value === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return value;
    }

    value = new Date(value);
  }

  if (typeof value.toDate === 'function') {
    value = value.toDate();
  }

  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    return null;
  }

  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);

  const dateParts = Object.fromEntries(
    parts.map(({ type, value }) => [type, value])
  );

  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
};

// Calculate the next installment date.
const getNextPaymentDate = (dateString, frequency) => {
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (frequency === 'weekly') {
    date.setUTCDate(date.getUTCDate() + 7);
  } else if (frequency === 'biweekly') {
    date.setUTCDate(date.getUTCDate() + 14);
  } else if (frequency === 'monthly') {
    const nextMonth = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
    );

    const lastDay = new Date(
      Date.UTC(
        nextMonth.getUTCFullYear(),
        nextMonth.getUTCMonth() + 1,
        0
      )
    ).getUTCDate();

    nextMonth.setUTCDate(Math.min(day, lastDay));

    return nextMonth.toISOString().slice(0, 10);
  } else {
    throw new Error('Unsupported installment payment frequency.');
  }

  return date.toISOString().slice(0, 10);
};

// Calculate recorded and estimated payments.
const getInstallmentPaymentInfo = (installment, transactions) => {
  const relatedTransactions = transactions.filter(
    (item) =>
      item.installmentId === installment.id &&
      item.status === 'paid'
  );

  const recordedAmount = roundMoney(
    relatedTransactions.reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    )
  );

  const recordedPaymentCount = relatedTransactions.length;
  const paidPayments = Number(installment.paidPayments || 0);

  return {
    recordedAmount,
    recordedPaymentCount,
    paidPayments,
    requiresReconciliation: paidPayments !== recordedPaymentCount,
  };
};

// Only confirmed transaction amounts count as paid.
const getAmountAlreadyPaid = (installment, transactions) =>
  getInstallmentPaymentInfo(installment, transactions).recordedAmount;

// Pure financial projection calculation.
// This function does not access Firebase or modify database records.
const calculateFinancialProjection = ({
  allowances = [],
  expenses = [],
  installments = [],
  transactions = [],
  settings = {},
  today,
}) => {
  if (!today || !/^\d{4}-\d{2}-\d{2}$/.test(today)) {
    throw new Error('A valid projection date is required.');
  }

  const trackingStartDate = settings.trackingStartDate || today;
  const startingBalance = Number(settings.openingBalance || 0);
  const reserveLimit = Number(settings.reserveLimit || 0);

  if (
    !Number.isFinite(startingBalance) ||
    startingBalance < 0 ||
    !Number.isFinite(reserveLimit) ||
    reserveLimit < 0
  ) {
    throw new Error('Invalid financial settings.');
  }

  // Actual allowance income.
  const actualAllowances = allowances.filter((item) => {
    const date = getDateKey(item.dateReceived);

    return date && date >= trackingStartDate && date <= today;
  });

  const totalReceived = roundMoney(
    actualAllowances.reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    )
  );

  // Actual expenses.
  const actualExpenses = expenses.filter((item) => {
    const date = getDateKey(item.date);

    return date && date >= trackingStartDate && date <= today;
  });

  const totalExpenses = roundMoney(
    actualExpenses.reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    )
  );

  // Confirmed BNPL payments.
  const actualTransactions = transactions.filter((item) => {
    const date = getDateKey(item.paidAt);

    return (
      item.status === 'paid' &&
      date &&
      date >= trackingStartDate &&
      date <= today
    );
  });

  const totalBNPLPaid = roundMoney(
    actualTransactions.reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    )
  );

  // Current available balance.
  const actualBalance = roundMoney(
    startingBalance +
    totalReceived -
    totalExpenses -
    totalBNPLPaid
  );

  const futureCashFlows = [];

  // Future allowances.
  allowances.forEach((item) => {
    const date = getDateKey(item.dateReceived);

    if (date && date > today && date >= trackingStartDate) {
      futureCashFlows.push({
        date,
        type: 'income',
        description: item.source || 'Allowance',
        amount: roundMoney(Number(item.amount || 0)),
      });
    }
  });

  // Future expenses.
  expenses.forEach((item) => {
    const date = getDateKey(item.date);

    if (date && date > today && date >= trackingStartDate) {
      futureCashFlows.push({
        date,
        type: 'expense',
        description: item.title || 'Expense',
        amount: roundMoney(Number(item.amount || 0)),
      });
    }
  });

  // Remaining BNPL obligations.
  let remainingBNPLBalance = 0;
  const reconciliationIssues = [];

  installments.forEach((installment) => {
    const totalPayments = Number(installment.totalPayments);
    const paidPayments = Number(installment.paidPayments || 0);
    const amountPerPayment = Number(installment.amountPerPayment);
    const totalAmount = Number(installment.totalAmount);

    if (
      !Number.isInteger(totalPayments) ||
      !Number.isInteger(paidPayments) ||
      totalPayments <= 0 ||
      paidPayments < 0 ||
      paidPayments > totalPayments ||
      !Number.isFinite(amountPerPayment) ||
      amountPerPayment <= 0 ||
      !Number.isFinite(totalAmount) ||
      totalAmount <= 0
    ) {
      throw new Error(
        `Invalid payment information for installment ${installment.id}.`
      );
    }

    const paymentInfo = getInstallmentPaymentInfo(
    installment,
    transactions
    );

    const amountAlreadyPaid = paymentInfo.recordedAmount;

    if (paymentInfo.requiresReconciliation) {
    reconciliationIssues.push({
        installmentId: installment.id,
        description: installment.description || 'BNPL Payment',
        recordedPaidPayments: paymentInfo.paidPayments,
        confirmedTransactionCount: paymentInfo.recordedPaymentCount,
        message:
        'Recorded paid payment count does not match confirmed payment transactions.',
    });
    }

    // Fully paid installments still require payment-history verification.
    // They are excluded from future obligations after reconciliation.
    if (installment.status === 'paid') return;

    const remainingAmount = roundMoney(
        Math.max(0, totalAmount - amountAlreadyPaid)
    );

    if (remainingAmount <= 0) return;

    remainingBNPLBalance = roundMoney(
    remainingBNPLBalance + remainingAmount
    );

    let nextDueDate = getDateKey(
    installment.nextDueDate || installment.dueDate
    );

    if (!nextDueDate) {
    throw new Error(
        `Invalid due date for installment ${installment.id}.`
    );
    }

    const remainingPayments =
    totalPayments - paymentInfo.recordedPaymentCount;

    if (remainingPayments <= 0) {
    throw new Error(
        `Unable to schedule remaining balance for installment ${installment.id}. Please reconcile its payment records.`
    );
    }

    let scheduledBalance = remainingAmount;

    for (let index = 0; index < remainingPayments; index += 1) {
      if (scheduledBalance <= 0) break;

      const paymentAmount =
        index === remainingPayments - 1
          ? scheduledBalance
          : Math.min(amountPerPayment, scheduledBalance);

      const isOverdue = nextDueDate < today;
      const scheduledDate = nextDueDate;
      const projectionDate = isOverdue ? today : nextDueDate;

      futureCashFlows.push({
        date: scheduledDate,
        originalDueDate: nextDueDate,
        projectionDate,
        isOverdue,
        type: 'installment',
        description: installment.description || 'BNPL Payment',
        provider: installment.provider || 'Unknown Provider',
        installmentId: installment.id,
        amount: roundMoney(paymentAmount),
      });

      scheduledBalance = roundMoney(
        scheduledBalance - paymentAmount
      );

      if (index < remainingPayments - 1) {
        nextDueDate = getNextPaymentDate(
          nextDueDate,
          installment.paymentFrequency
        );
      }
    }
  });

  // Sort future events by date.
  futureCashFlows.sort((a, b) => {
    const dateA = a.projectionDate || a.date;
    const dateB = b.projectionDate || b.date;

    return (
        dateA.localeCompare(dateB) ||
        a.date.localeCompare(b.date)
    );
  });

  // Calculate projected balance after every future event.
  let projectedBalance = actualBalance;

  const projectionTimeline = futureCashFlows.map((event) => {
    if (event.type === 'income') {
      projectedBalance += event.amount;
    } else {
      projectedBalance -= event.amount;
    }

    projectedBalance = roundMoney(projectedBalance);

    return {
      ...event,
      projectedBalance,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    trackingStartDate,
    summary: {
      startingBalance: roundMoney(startingBalance),
      totalReceived,
      totalExpenses,
      totalBNPLPaid,
      actualBalance,
      remainingBNPLBalance: roundMoney(remainingBNPLBalance),
      projectedBalance,
      reserveLimit: roundMoney(reserveLimit),
      isBelowReserve: actualBalance < reserveLimit,
    },
    futureCashFlows,
    projectionTimeline,
    reconciliationIssues,
  };
};

module.exports = {
  calculateFinancialProjection,
  getDateKey,
  getNextPaymentDate,
  getAmountAlreadyPaid,
  getInstallmentPaymentInfo,
  roundMoney,
};
