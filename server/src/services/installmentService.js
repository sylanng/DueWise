const { db } = require('../config/firebaseAdmin');
const { FieldValue } = require('firebase-admin/firestore');

// Get the authenticated user's installment collection
const getInstallmentCollection = (uid) => {
  return db
    .collection('users')
    .doc(uid)
    .collection('installments');
};

// Advance the payment date based on its frequency
const getNextDueDate = (currentDate, frequency) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(currentDate || '');

  if (!match) {
    throw new Error('Invalid installment due date.');
  }

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);

  const date = new Date(Date.UTC(year, month, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    throw new Error('Invalid installment due date.');
  }

  if (frequency === 'weekly') {
    date.setUTCDate(date.getUTCDate() + 7);
  } else if (frequency === 'biweekly') {
    date.setUTCDate(date.getUTCDate() + 14);
  } else if (frequency === 'monthly') {
    const originalDay = date.getUTCDate();

    const nextMonth = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
    );

    const lastDayOfNextMonth = new Date(
      Date.UTC(
        nextMonth.getUTCFullYear(),
        nextMonth.getUTCMonth() + 1,
        0
      )
    ).getUTCDate();

    nextMonth.setUTCDate(
      Math.min(originalDay, lastDayOfNextMonth)
    );

    return nextMonth.toISOString().slice(0, 10);
  } else {
    throw new Error('Unsupported payment frequency.');
  }

  return date.toISOString().slice(0, 10);
};

// CREATE: Add a new installment
const createInstallment = async (uid, installmentData) => {
  const collection = getInstallmentCollection(uid);

  const newInstallment = {
    ...installmentData,
    status: installmentData.status || 'unpaid',
    paidPayments: installmentData.paidPayments ?? 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  const document = await collection.add(newInstallment);

  return {
    id: document.id,
    ...newInstallment,
  };
};

  // CREATE: Add an installment from a Wishlist item
  const createInstallmentFromWishlist = async (
    uid,
    wishlistItemId,
    installmentData
  ) => {
    const userRef = db.collection('users').doc(uid);

    const wishlistRef = userRef
      .collection('wishlist')
      .doc(wishlistItemId);

    const installmentRef = userRef
      .collection('installments')
      .doc();

    return db.runTransaction(async (transaction) => {
      const wishlistDocument = await transaction.get(wishlistRef);

      if (!wishlistDocument.exists) {
        const error = new Error('Wishlist item not found.');
        error.code = 'WISHLIST_NOT_FOUND';
        throw error;
      }

      const wishlistItem = wishlistDocument.data();

      if (
        wishlistItem.installmentId ||
        wishlistItem.status === 'Added to Installments'
      ) {
        const error = new Error(
          'This Wishlist item already has an installment.'
        );
        error.code = 'INSTALLMENT_ALREADY_EXISTS';
        throw error;
      }

      const newInstallment = {
        ...installmentData,
        wishlistItemId,
        status: 'unpaid',
        paidPayments: 0,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      transaction.set(installmentRef, newInstallment);

      transaction.update(wishlistRef, {
        installmentId: installmentRef.id,
        status: 'Added to Installments',
        updatedAt: FieldValue.serverTimestamp(),
      });

      return {
        id: installmentRef.id,
        ...newInstallment,
      };
    });
  };

  // READ: Get all installments
  const getAllInstallments = async (uid) => {
    const snapshot = await getInstallmentCollection(uid).get();

    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  };

  // READ: Get one installment
  const getInstallmentById = async (uid, installmentId) => {
    const document = await getInstallmentCollection(uid)
      .doc(installmentId)
      .get();

    if (!document.exists) {
      return null;
    }

    return {
      id: document.id,
      ...document.data(),
    };
  };

  // UPDATE: Edit an installment
  const updateInstallment = async (
    uid,
    installmentId,
    updateData
  ) => {
    const documentRef = getInstallmentCollection(uid)
      .doc(installmentId);

    const document = await documentRef.get();

    if (!document.exists) {
      return null;
    }

    const currentData = document.data();

    // Prevent editing once any payment has been recorded
    if (
      Number(currentData.paidPayments || 0) > 0 ||
      currentData.status === 'partially_paid' ||
      currentData.status === 'paid'
    ) {
      const error = new Error(
        'This installment cannot be edited because payment has already started.'
      );
      error.code = 'INSTALLMENT_LOCKED';
      throw error;
    }

    await documentRef.update({
      ...updateData,
      updatedAt: FieldValue.serverTimestamp(),
    });

    const updatedDocument = await documentRef.get();

    return {
      id: updatedDocument.id,
      ...updatedDocument.data(),
    };
  };

  // RECORD PAYMENT: Atomically update installment and save transaction history
  const recordInstallmentPayment = async (uid, installmentId) => {
    const documentRef = getInstallmentCollection(uid).doc(installmentId);

    const transactionsRef = db
      .collection('users')
      .doc(uid)
      .collection('transactions');

    return db.runTransaction(async (transaction) => {
      const document = await transaction.get(documentRef);

      if (!document.exists) {
        return null;
      }

      const data = document.data();

      const wishlistRef = data.wishlistItemId
        ? db
            .collection('users')
            .doc(uid)
            .collection('wishlist')
            .doc(data.wishlistItemId)
        : null;

      const wishlistDocument = wishlistRef
        ? await transaction.get(wishlistRef)
        : null;

      const totalPayments = Number(data.totalPayments || 0);
      const paidPayments = Number(data.paidPayments || 0);

      if (data.status === 'paid' || paidPayments >= totalPayments) {
        const error = new Error(
          'All installment payments are already completed.'
        );
        error.code = 'PAYMENTS_COMPLETED';
        throw error;
      }

      if (
        !Number.isInteger(totalPayments) ||
        !Number.isInteger(paidPayments) ||
        totalPayments <= 0 ||
        paidPayments < 0
      ) {
        throw new Error('Invalid installment payment information.');
      }


      const amountPerPayment = Number(data.amountPerPayment);
      const totalAmount = Number(data.totalAmount);

      if (
        !Number.isFinite(amountPerPayment) ||
        amountPerPayment <= 0 ||
        !Number.isFinite(totalAmount) ||
        totalAmount <= 0
      ) {
        throw new Error('Invalid installment payment amount.');
      }

      const roundMoney = (amount) =>
        Math.round((amount + Number.EPSILON) * 100) / 100;

      const amountAlreadyPaid = roundMoney(
        paidPayments * amountPerPayment
      );

      const remainingAmount = roundMoney(
        totalAmount - amountAlreadyPaid
      );

      if (remainingAmount <= 0) {
        throw new Error('No remaining installment balance.');
      }

      const newPaidPayments = paidPayments + 1;
      const isCompleted = newPaidPayments >= totalPayments;

      const paymentAmount = isCompleted
        ? remainingAmount
        : Math.min(amountPerPayment, remainingAmount);


          const paymentDate = new Date();
          const paidAt = paymentDate.toISOString();

          const nextDueDate = isCompleted
            ? data.nextDueDate || data.dueDate
            : getNextDueDate(
                data.nextDueDate || data.dueDate,
                data.paymentFrequency
              );

          const updatedData = {
            paidPayments: newPaidPayments,
            status: isCompleted ? 'paid' : 'partially_paid',
            nextDueDate,
            updatedAt: FieldValue.serverTimestamp(),
          };

          const paymentRef = transactionsRef.doc();

          const paymentRecord = {
            installmentId,
            description: data.description || 'Installment Payment',
            provider: data.provider || 'Unknown Provider',
            amount: paymentAmount,
            status: 'paid',
            paidAt,
            createdAt: FieldValue.serverTimestamp(),
          };

          transaction.update(documentRef, updatedData);
          transaction.set(paymentRef, paymentRecord);

          if (
            isCompleted &&
            wishlistRef &&
            wishlistDocument?.exists
          ) {
            transaction.update(wishlistRef, {
              status: 'Purchased',
              updatedAt: FieldValue.serverTimestamp(),
            });
          }

          const remainingAmountAfterPayment = roundMoney(
            remainingAmount - paymentAmount
          );

          return {
            id: document.id,
            ...data,
            ...updatedData,

            // Details of the payment just recorded
            paymentAmount,
            paymentDate: paidAt,
            remainingAmount: remainingAmountAfterPayment,

            // Updated payment progress
            paidPayments: newPaidPayments,
            totalPayments,
            totalAmount,
          };
      });
    };

  // DELETE: Remove an installment
  
const deleteInstallment = async (uid, installmentId) => {
  const userRef = db.collection('users').doc(uid);

  const documentRef = userRef
    .collection('installments')
    .doc(installmentId);

  return db.runTransaction(async (transaction) => {
    const document = await transaction.get(documentRef);

    if (!document.exists) {
      return false;
    }

    const currentData = document.data();

    // Prevent deletion once any payment has been recorded.
    if (
      Number(currentData.paidPayments || 0) > 0 ||
      currentData.status === 'partially_paid' ||
      currentData.status === 'paid'
    ) {
      const error = new Error(
        'This installment cannot be deleted because payment has already started.'
      );
      error.code = 'INSTALLMENT_LOCKED';
      throw error;
    }

    // Find the linked Wishlist item, if this installment came from Wishlist.
    const wishlistRef = currentData.wishlistItemId
      ? userRef
          .collection('wishlist')
          .doc(currentData.wishlistItemId)
      : null;

    const wishlistDocument = wishlistRef
      ? await transaction.get(wishlistRef)
      : null;

    // Delete the installment.
    transaction.delete(documentRef);

    // Restore Wishlist only if it still links to this installment.
    if (
      wishlistRef &&
      wishlistDocument?.exists &&
      wishlistDocument.data().installmentId === installmentId
    ) {
      transaction.update(wishlistRef, {
        installmentId: FieldValue.delete(),
        status: 'Planning',
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return true;
  });
};

// PREVIEW: Inspect selected installments before cleanup
const previewTestInstallmentCleanup = async (uid, installmentIds) => {
  if (
    !Array.isArray(installmentIds) ||
    installmentIds.length === 0 ||
    installmentIds.length > 20
  ) {
    throw new Error('Provide between 1 and 20 installment IDs.');
  }

  const uniqueIds = [...new Set(installmentIds)];

  if (
    uniqueIds.some(
      (id) => typeof id !== 'string' || !id.trim()
    )
  ) {
    throw new Error('Invalid installment ID.');
  }

  const userRef = db.collection('users').doc(uid);
  const installmentsRef = userRef.collection('installments');
  const transactionsRef = userRef.collection('transactions');
  const notificationsRef = userRef.collection('notifications');
  const wishlistRef = userRef.collection('wishlist');

  const items = await Promise.all(
    uniqueIds.map(async (id) => {
      const installmentDoc = await installmentsRef.doc(id).get();

      if (!installmentDoc.exists) {
        return {
          installmentId: id,
          found: false,
        };
      }

      const data = installmentDoc.data();

      const [transactionSnapshot, notificationSnapshot, wishlistDoc] =
        await Promise.all([
          transactionsRef.where('installmentId', '==', id).get(),
          notificationsRef.where('installmentId', '==', id).get(),
          data.wishlistItemId
            ? wishlistRef.doc(data.wishlistItemId).get()
            : Promise.resolve(null),
        ]);

      const paidPayments = Number(data.paidPayments || 0);

      return {
        installmentId: id,
        found: true,
        description: data.description || 'Unnamed installment',
        provider: data.provider || 'Unknown provider',
        totalAmount: Number(data.totalAmount || 0),
        totalPayments: Number(data.totalPayments || 0),
        paidPayments,
        status: data.status || 'unpaid',
        hasRecordedPayments:
          paidPayments > 0 ||
          data.status === 'partially_paid' ||
          data.status === 'paid',
        linkedWishlist: wishlistDoc?.exists
          ? {
              id: wishlistDoc.id,
              name:
                wishlistDoc.data().name ||
                wishlistDoc.data().productName ||
                'Unnamed Wishlist item',
              status: wishlistDoc.data().status || 'Unknown',
              currentlyLinked:
                wishlistDoc.data().installmentId === id,
            }
          : null,
        linkedTransactions: transactionSnapshot.size,
        linkedNotifications: notificationSnapshot.size,
      };
    })
  );

  const existingItems = items.filter((item) => item.found);

  return {
    items,
    summary: {
      selectedInstallments: uniqueIds.length,
      foundInstallments: existingItems.length,
      missingInstallments: items.length - existingItems.length,
      installmentsWithPayments: existingItems.filter(
        (item) => item.hasRecordedPayments
      ).length,
      linkedTransactions: existingItems.reduce(
        (total, item) => total + item.linkedTransactions,
        0
      ),
      linkedNotifications: existingItems.reduce(
        (total, item) => total + item.linkedNotifications,
        0
      ),
      linkedWishlistItems: existingItems.filter(
        (item) => item.linkedWishlist?.currentlyLinked
      ).length,
    },
  };
};


// CLEANUP: Remove exactly nine explicitly selected test installments
const cleanupTestInstallments = async (
  uid,
  installmentIds,
  confirmation
) => {
  const requiredConfirmation = 'DELETE TEST INSTALLMENTS';

  if (confirmation !== requiredConfirmation) {
    const error = new Error('Explicit cleanup confirmation is required.');
    error.code = 'CLEANUP_CONFIRMATION_REQUIRED';
    throw error;
  }

  if (!Array.isArray(installmentIds) || installmentIds.length !== 9) {
    const error = new Error(
      'Exactly 9 installment IDs must be provided.'
    );
    error.code = 'CLEANUP_EXPECTED_NINE_IDS';
    throw error;
  }

  const uniqueIds = [...new Set(installmentIds)];

  if (
    uniqueIds.length !== 9 ||
    uniqueIds.some(
      (id) => typeof id !== 'string' || !id.trim()
    )
  ) {
    const error = new Error(
      'Provide 9 unique, valid installment IDs.'
    );
    error.code = 'CLEANUP_INVALID_IDS';
    throw error;
  }

  const userRef = db.collection('users').doc(uid);
  const installmentsRef = userRef.collection('installments');
  const transactionsRef = userRef.collection('transactions');
  const notificationsRef = userRef.collection('notifications');
  const wishlistRef = userRef.collection('wishlist');

  return db.runTransaction(async (transaction) => {
    // READ PHASE: Read all selected installments first.
    const installmentSnapshots = await Promise.all(
      uniqueIds.map((id) =>
        transaction.get(installmentsRef.doc(id))
      )
    );

    const missingInstallments = installmentSnapshots.filter(
      (snapshot) => !snapshot.exists
    );

    if (missingInstallments.length > 0) {
      const error = new Error(
        'Cleanup stopped: one or more selected installments no longer exist.'
      );
      error.code = 'CLEANUP_INSTALLMENT_NOT_FOUND';
      error.installmentIds = missingInstallments.map(
        (snapshot) => snapshot.id
      );
      throw error;
    }

    // Payment history is allowed ONLY in this explicitly confirmed
    // test-data cleanup. Normal installment deletion remains protected.
    const existingInstallments = installmentSnapshots;

    // Read linked transactions and notifications.
    const transactionSnapshots = await Promise.all(
      uniqueIds.map((id) =>
        transaction.get(
          transactionsRef.where('installmentId', '==', id)
        )
      )
    );

    const notificationSnapshots = await Promise.all(
      uniqueIds.map((id) =>
        transaction.get(
          notificationsRef.where('installmentId', '==', id)
        )
      )
    );

    // Collect unique Wishlist IDs so each Wishlist document is read once.
    const wishlistIds = [
      ...new Set(
        existingInstallments
          .map((snapshot) => snapshot.data().wishlistItemId)
          .filter(
            (id) => typeof id === 'string' && id.trim()
          )
      ),
    ];

    const wishlistSnapshots = await Promise.all(
      wishlistIds.map((id) =>
        transaction.get(wishlistRef.doc(id))
      )
    );

    // Count all planned writes before changing anything.
    const wishlistUpdates = wishlistSnapshots.filter(
      (snapshot) => {
        if (!snapshot.exists) return false;

        const wishlistData = snapshot.data();

        return (
          uniqueIds.includes(wishlistData.installmentId)
        );
      }
    ).length;

    const transactionCount = transactionSnapshots.reduce(
      (total, snapshot) => total + snapshot.size,
      0
    );

    const notificationCount = notificationSnapshots.reduce(
      (total, snapshot) => total + snapshot.size,
      0
    );

    const totalWrites =
      existingInstallments.length +
      wishlistUpdates +
      transactionCount +
      notificationCount;

    if (totalWrites > 450) {
      const error = new Error(
        'Cleanup blocked: too many related records. Split the cleanup into smaller batches.'
      );
      error.code = 'CLEANUP_WRITE_LIMIT';
      throw error;
    }

    // WRITE PHASE: All reads are complete.
    existingInstallments.forEach((snapshot) => {
      transaction.delete(snapshot.ref);
    });

    // Preserve every Wishlist document.
    // Remove only links to the selected installments.
    wishlistSnapshots.forEach((snapshot) => {
      if (!snapshot.exists) return;

      const wishlistData = snapshot.data();

      if (!uniqueIds.includes(wishlistData.installmentId)) {
        return;
      }

      const updates = {
        installmentId: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      // Reset only items that were waiting in installments.
      // Purchased and other statuses remain unchanged.
      if (wishlistData.status === 'Added to Installments') {
        updates.status = 'Planning';
      }

      transaction.update(snapshot.ref, updates);
    });

    // Delete only transactions linked to the selected installments.
    transactionSnapshots.forEach((snapshot) => {
      snapshot.docs.forEach((document) => {
        transaction.delete(document.ref);
      });
    });

    // Delete only notifications linked to the selected installments.
    notificationSnapshots.forEach((snapshot) => {
      snapshot.docs.forEach((document) => {
        transaction.delete(document.ref);
      });
    });

    return {
      deletedInstallments: existingInstallments.length,
      deletedTransactions: transactionCount,
      deletedNotifications: notificationCount,
      preservedWishlistItems: wishlistSnapshots.filter(
        (snapshot) => snapshot.exists
      ).length,
      updatedWishlistItems: wishlistUpdates,
    };
  });
};

  module.exports = {
    createInstallment,
    createInstallmentFromWishlist,
    getAllInstallments,
    getInstallmentById,
    updateInstallment,
    recordInstallmentPayment,
    deleteInstallment,
    previewTestInstallmentCleanup,
    cleanupTestInstallments,
  };