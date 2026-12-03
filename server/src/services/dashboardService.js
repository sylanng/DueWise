
const { db } = require('../config/firebaseAdmin');

const {
  calculateFinancialProjection,
} = require('./financialProjectionCalculator');

const {
  buildUnifiedFinancialActivity,
} = require('./transactionService');

// Get a user's Firestore collection.
const getUserCollection = (uid, collectionName) =>
  db.collection('users').doc(uid).collection(collectionName);

// Get the user's financial preferences.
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

// Retrieve all Dashboard data using one read per collection.
const getDashboardData = async (uid) => {
  const today = getToday();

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

  // Convert Firestore documents into the format
  // expected by the financial projection calculator.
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

  const rawTransactions = transactionsSnapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));

  const settings = settingsDocument.exists
    ? settingsDocument.data()
    : {};

  // Calculate the financial projection using existing logic.
  const projection = calculateFinancialProjection({
    allowances,
    expenses,
    installments,
    transactions: rawTransactions,
    settings,
    today,
  });

  // Reuse the existing transaction formatting logic.
  const transactions = buildUnifiedFinancialActivity({
    allowancesSnapshot,
    expensesSnapshot,
    transactionsSnapshot,
    installmentsSnapshot,
    today,
  });

  return {
    projection,
    allowances,
    expenses,
    installments,
    transactions,
  };
};

module.exports = {
  getDashboardData,
};
