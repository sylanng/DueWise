
const { db } = require('../config/firebaseAdmin');

const {
  calculateFinancialProjection,
} = require('./financialProjectionCalculator');

const {
  validateSimulationInput,
  simulateAgainstProjection,
} = require('./purchaseSimulation');

// Get a user's Firestore collection.
const getUserCollection = (uid, collectionName) =>
  db.collection('users').doc(uid).collection(collectionName);

// Get the user's settings document.
const getSettingsDocument = (uid) =>
  db
    .collection('users')
    .doc(uid)
    .collection('settings')
    .doc('preferences');

// Get today's date using Philippine time.
const getToday = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

// Retrieve financial records and calculate the projection.
const getFinancialProjection = async (uid) => {
  const [
    allowancesSnapshot,
    expensesSnapshot,
    installmentsSnapshot,
    transactionsSnapshot,
    settingsDocument,
  ] = await Promise.all([
    getUserCollection(uid, 'allowances').get(),
    getUserCollection(uid, 'expenses').get(),
    getUserCollection(uid, 'installments').get(),
    getUserCollection(uid, 'transactions').get(),
    getSettingsDocument(uid).get(),
  ]);

  const allowances = allowancesSnapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));

  const expenses = expensesSnapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));

  const installments = installmentsSnapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));

  const transactions = transactionsSnapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));

  const settings = settingsDocument.exists
    ? settingsDocument.data()
    : {};

  return calculateFinancialProjection({
    allowances,
    expenses,
    installments,
    transactions,
    settings,
    today: getToday(),
  });
};

// Simulate a purchase against the user's financial projection.
const simulatePurchase = async (uid, input) => {
  const validation = validateSimulationInput(input || {}, getToday());

  if (!validation.valid) {
    const error = new Error('Invalid purchase simulation details.');
    error.code = 'INVALID_SIMULATION';
    error.errors = validation.errors;
    throw error;
  }

  const projection = await getFinancialProjection(uid);

  return simulateAgainstProjection(projection, validation.value);
};

module.exports = {
  getFinancialProjection,
  simulatePurchase,
};
