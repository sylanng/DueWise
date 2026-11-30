
const { db } = require('../config/firebaseAdmin');
const { FieldValue } = require('firebase-admin/firestore');

// Get the logged-in user's Wishlist collection
const getWishlistCollection = (uid) =>
  db.collection('users').doc(uid).collection('wishlist');

// CREATE WISHLIST ITEM
const createWishlistItem = async (uid, itemData) => {
  const collection = getWishlistCollection(uid);

  const newItem = {
    itemName: itemData.itemName.trim(),
    description: itemData.description?.trim() || '',
    estimatedPrice: itemData.estimatedPrice,
    priority: itemData.priority,
    targetDate: itemData.targetDate || null,
    status: itemData.status || 'Planning',
    source: itemData.source || 'manual',
    externalProductId: itemData.externalProductId || null,
    imageUrl: itemData.imageUrl || null,
    productCategory: itemData.productCategory || null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  const document = await collection.add(newItem);
  const savedDocument = await document.get();

  return {
    id: savedDocument.id,
    ...savedDocument.data(),
  };
};

// GET ALL WISHLIST ITEMS
const getAllWishlistItems = async (uid) => {
  const snapshot = await getWishlistCollection(uid).get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
};

// GET ONE WISHLIST ITEM
const getWishlistItemById = async (uid, id) => {
  const document = await getWishlistCollection(uid).doc(id).get();

  if (!document.exists) {
    return null;
  }

  return {
    id: document.id,
    ...document.data(),
  };
};

// UPDATE WISHLIST ITEM
const updateWishlistItem = async (uid, id, updateData) => {
  const documentRef = getWishlistCollection(uid).doc(id);
  const document = await documentRef.get();

  if (!document.exists) {
    return null;
  }

  const updates = {
    ...updateData,
    updatedAt: FieldValue.serverTimestamp(),
  };

  if (typeof updates.itemName === 'string') {
    updates.itemName = updates.itemName.trim();
  }

  if (typeof updates.description === 'string') {
    updates.description = updates.description.trim();
  }

  await documentRef.update(updates);

  const updatedDocument = await documentRef.get();

  return {
    id: updatedDocument.id,
    ...updatedDocument.data(),
  };
};

// DELETE WISHLIST ITEM
const deleteWishlistItem = async (uid, id) => {
  const documentRef = getWishlistCollection(uid).doc(id);
  const document = await documentRef.get();

  if (!document.exists) {
    return false;
  }

  await documentRef.delete();

  return true;
};

module.exports = {
  createWishlistItem,
  getAllWishlistItems,
  getWishlistItemById,
  updateWishlistItem,
  deleteWishlistItem,
};
