const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateSimulationInput,
  simulateAgainstProjection,
} = require('../src/services/purchaseSimulation');

const projection = {
  summary: {
    actualBalance: 10000,
    projectedBalance: 9500,
    reserveLimit: 2000,
  },
  futureCashFlows: [
    { date: '2026-12-10', type: 'income', amount: 1000 },
    { date: '2026-12-10', type: 'expense', amount: 500 },
    { date: '2026-12-20', type: 'installment', amount: 1000 },
  ],
};

test('validates simulation input and rejects invalid date, amount and frequency', () => {
  const valid = validateSimulationInput({
    purchaseName: 'Laptop',
    purchaseAmount: 1000,
    installmentCount: 2,
    paymentFrequency: 'monthly',
    firstDueDate: '2026-12-05',
  }, '2026-12-01');
  assert.equal(valid.valid, true);

  const invalid = validateSimulationInput({
    purchaseName: 'x',
    purchaseAmount: -1,
    installmentCount: 0,
    paymentFrequency: 'yearly',
    firstDueDate: '2026-02-31',
  }, '2026-12-01');
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.purchaseName);
  assert.ok(invalid.errors.purchaseAmount);
  assert.ok(invalid.errors.installmentCount);
  assert.ok(invalid.errors.paymentFrequency);
  assert.ok(invalid.errors.firstDueDate);
});

test('includes existing future income, expenses and installments in scenario balance', () => {
  const result = simulateAgainstProjection(projection, {
    purchaseName: 'Phone',
    purchaseAmount: 1200,
    installmentCount: 2,
    paymentFrequency: 'monthly',
    firstDueDate: '2026-12-10',
  });

  assert.equal(result.paymentSchedule[0].paymentAmount, 600);
  assert.equal(result.paymentSchedule[1].paymentAmount, 600);
  assert.equal(result.paymentSchedule[0].projectedBalance, 9900);
  assert.equal(result.lowestProjectedBalance, 8300);
  assert.equal(result.projectedBalanceAfterPurchase, 8300);
  assert.equal(result.remainingBalanceAfterPurchase, 8800);
});

test('allocates the final installment remainder exactly to the cent', () => {
  const result = simulateAgainstProjection(projection, {
    purchaseName: 'Accessory',
    purchaseAmount: 10,
    installmentCount: 3,
    paymentFrequency: 'weekly',
    firstDueDate: '2026-12-05',
  });

  const total = result.paymentSchedule.reduce((sum, payment) => sum + payment.paymentAmount, 0);
  assert.equal(total, 10);
  assert.deepEqual(
    result.paymentSchedule.map((payment) => payment.paymentAmount),
    [3.33, 3.33, 3.34]
  );
});

test('classifies a scenario below the reserve as high financial risk', () => {
  const result = simulateAgainstProjection(projection, {
    purchaseName: 'Large purchase',
    purchaseAmount: 9000,
    installmentCount: 1,
    paymentFrequency: 'monthly',
    firstDueDate: '2026-12-05',
  });

  assert.equal(result.status.className, 'warning');
  assert.ok(result.lowestProjectedBalance < result.reserveLimit);
});
