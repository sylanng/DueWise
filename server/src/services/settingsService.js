
const { db } = require('../config/firebaseAdmin');
const { FieldValue } = require('firebase-admin/firestore');

const getSettingsDocument = (uid) => {
  return db
    .collection('users')
    .doc(uid)
    .collection('settings')
    .doc('preferences');
};

const getSettings = async (uid) => {
  const document = await getSettingsDocument(uid).get();

  if (!document.exists) {
    return null;
  }

  return {
    ...document.data(),
  };
};


const saveSettings = async (uid, settingsData) => {
  const documentRef = getSettingsDocument(uid);
  const userRef = db.collection('users').doc(uid);

  const settings = {
    ...settingsData,
    updatedAt: FieldValue.serverTimestamp(),
  };

  // Save all settings to the preferences document.
  await documentRef.set(settings, { merge: true });

  // Keep the main user profile name synchronized.
  if (settingsData.fullName !== undefined) {
    await userRef.set(
      {
        fullName: settingsData.fullName.trim(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }

  const updatedDocument = await documentRef.get();

  return updatedDocument.data();
};

module.exports = {
  getSettings,
  saveSettings,
};
