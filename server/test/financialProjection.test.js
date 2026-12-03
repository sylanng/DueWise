
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  calculateFinancialProjection,
  getNextPaymentDate,
} = require('../src/services/financialProjectionCalculator');

const TODAY = '2026-12-02';

test('calculates opening balance, allowances, expenses and paid BNPL transactions', () => {
  const result = calculateFinancialProjection({
    today: TODAY,
    settings: {
      openingBalance: 10000,
      reserveLimit: 2000,
      trackingStartDate: '2026-12-01',
    },
    allowances: [
      { dateReceived: '2026-12-02', amount: 1500 },
    ],
    expenses: [
      { date: '2026-12-02', amount: 250 },
    ],
    transactions: [
      {
        installmentId: 'bnpl-1',
        amount: 100,
        status: 'paid',
        paidAt: '2026-12-02',
      },
    ],
    installments: [],
  });

  assert.equal(result.summary.startingBalance, 10000);
  assert.equal(result.summary.totalReceived, 1500);
  assert.equal(result.summary.totalExpenses, 250);
  assert.equal(result.summary.totalBNPLPaid, 100);
  assert.equal(result.summary.actualBalance, 11150);
  assert.equal(result.summary.isBelowReserve, false);
});

test('calculates remaining balance and schedule for a partially paid installment', () => {
  const result = calculateFinancialProjection({
    today: TODAY,
    settings: {
      openingBalance: 10000,
      trackingStartDate: TODAY,
    },
    installments: [
      {
        id: 'bnpl-1',
        description: 'Sample Laptop',
        provider: 'Atome',
        status: 'partially_paid',
        totalAmount: 900,
        totalPayments: 3,
        paidPayments: 1,
        amountPerPayment: 300,
        paymentFrequency: 'weekly',
        nextDueDate: '2026-12-09',
      },
    ],
    transactions: [
      {
        installmentId: 'bnpl-1',
        amount: 300,
        status: 'paid',
        paidAt: TODAY,
      },
    ],
  });

  assert.equal(result.summary.remainingBNPLBalance, 600);
  assert.equal(result.futureCashFlows.length, 2);
  assert.equal(result.futureCashFlows[0].date, '2026-12-09');
  assert.equal(result.futureCashFlows[1].date, '2026-12-16');
  assert.equal(result.futureCashFlows[0].amount, 300);
  assert.equal(result.futureCashFlows[1].amount, 300);
  assert.equal(result.summary.projectedBalance, 9100);
});

test('does not count a fully paid installment as a remaining obligation', () => {
  const result = calculateFinancialProjection({
    today: TODAY,
    settings: {
      openingBalance: 10000,
      trackingStartDate: TODAY,
    },
    installments: [
      {
        id: 'bnpl-2',
        status: 'paid',
        totalAmount: 900,
        totalPayments: 3,
        paidPayments: 3,
        amountPerPayment: 300,
      },
    ],
    transactions: [
      {
        installmentId: 'bnpl-2',
        amount: 300,
        status: 'paid',
        paidAt: '2026-11-29',
      },
      {
        installmentId: 'bnpl-2',
        amount: 300,
        status: 'paid',
        paidAt: '2026-11-30',
      },
      {
        installmentId: 'bnpl-2',
        amount: 300,
        status: 'paid',
        paidAt: '2026-12-01',
      },
    ],
  });

  assert.equal(result.summary.remainingBNPLBalance, 0);
  assert.equal(result.futureCashFlows.length, 0);
  assert.equal(result.summary.projectedBalance, 10000);
});

test('flags a fully paid installment when payment transactions are missing', () => {
  const result = calculateFinancialProjection({
    today: TODAY,
    settings: {
      openingBalance: 10000,
      trackingStartDate: TODAY,
    },
    installments: [
      {
        id: 'bnpl-5',
        status: 'paid',
        totalAmount: 900,
        totalPayments: 3,
        paidPayments: 3,
        amountPerPayment: 300,
      },
    ],
    transactions: [],
  });

  assert.equal(result.summary.remainingBNPLBalance, 0);
  assert.equal(result.futureCashFlows.length, 0);
  assert.equal(result.summary.projectedBalance, 10000);
  assert.equal(result.reconciliationIssues.length, 1);
  assert.equal(
    result.reconciliationIssues[0].installmentId,
    'bnpl-5'
  );
});

test('flags missing payment transactions without estimating unconfirmed payments', () => {
  const result = calculateFinancialProjection({
    today: TODAY,
    settings: {
      openingBalance: 10000,
      trackingStartDate: TODAY,
    },
    installments: [
      {
        id: 'bnpl-3',
        status: 'partially_paid',
        totalAmount: 900,
        totalPayments: 3,
        paidPayments: 1,
        amountPerPayment: 300,
        paymentFrequency: 'weekly',
        nextDueDate: '2026-12-09',
      },
    ],
    transactions: [],
  });

  assert.equal(result.summary.remainingBNPLBalance, 900);
  assert.equal(result.summary.actualBalance, 10000);
  assert.equal(result.futureCashFlows.length, 3);
  assert.equal(result.reconciliationIssues.length, 1);
  assert.equal(
    result.reconciliationIssues[0].installmentId,
    'bnpl-3'
  );
});

test('preserves overdue contractual dates while applying overdue cash flows today', () => {
  const result = calculateFinancialProjection({
    today: TODAY,
    settings: {
      openingBalance: 10000,
      trackingStartDate: TODAY,
    },
    installments: [
      {
        id: 'bnpl-4',
        status: 'unpaid',
        totalAmount: 900,
        totalPayments: 3,
        paidPayments: 0,
        amountPerPayment: 300,
        paymentFrequency: 'weekly',
        nextDueDate: '2026-11-25',
      },
    ],
    transactions: [],
  });

  assert.equal(result.futureCashFlows.length, 3);

  assert.equal(result.futureCashFlows[0].date, '2026-11-25');
  assert.equal(result.futureCashFlows[0].projectionDate, TODAY);
  assert.equal(result.futureCashFlows[0].isOverdue, true);

  assert.equal(result.futureCashFlows[1].date, '2026-12-02');
  assert.equal(result.futureCashFlows[1].projectionDate, TODAY);
  assert.equal(result.futureCashFlows[1].isOverdue, false);

  assert.equal(result.futureCashFlows[2].date, '2026-12-09');
  assert.equal(result.futureCashFlows[2].projectionDate, '2026-12-09');
  assert.equal(result.futureCashFlows[2].isOverdue, false);

  assert.equal(result.summary.remainingBNPLBalance, 900);
  assert.equal(result.summary.projectedBalance, 9100);
});

test('handles monthly payment dates at the end of a month', () => {
  assert.equal(
    getNextPaymentDate('2027-01-31', 'monthly'),
    '2027-02-28'
  );

  assert.equal(
    getNextPaymentDate('2027-03-31', 'monthly'),
    '2027-04-30'
  );
});

test('identifies when the current balance is below the reserve limit', () => {
  const result = calculateFinancialProjection({
    today: TODAY,
    settings: {
      openingBalance: 1000,
      reserveLimit: 1500,
      trackingStartDate: TODAY,
    },
  });

  assert.equal(result.summary.actualBalance, 1000);
  assert.equal(result.summary.isBelowReserve, true);
});

test('rejects invalid financial settings', () => {
  assert.throws(
    () =>
      calculateFinancialProjection({
        today: TODAY,
        settings: {
          openingBalance: -100,
        },
      }),
    /Invalid financial settings/
  );
});
