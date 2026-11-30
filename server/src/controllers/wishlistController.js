
const wishlistService = require('../services/wishlistService');
const { validateWishlistItem } = require('../utils/wishlistValidator');
const { db } = require('../config/firebaseAdmin');

// CREATE WISHLIST ITEM
const createWishlistItem = async (req, res) => {
  try {
    const validation = validateWishlistItem(req.body);

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed.',
        errors: validation.errors,
      });
    }

    const item = await wishlistService.createWishlistItem(
      req.user.uid,
      req.body
    );

    try {
      await db
        .collection('users')
        .doc(req.user.uid)
        .collection('notifications')
        .add({
          type: 'wishlist_added',
          title: 'Added to Wishlist',
          message: `${item.itemName} has been successfully saved to your Wishlist.`,
          wishlistItemId: item.id,
          itemName: item.itemName,
          estimatedPrice: item.estimatedPrice ?? null,
          imageUrl: item.imageUrl || null,
          read: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
    } catch (notificationError) {
      console.error('Wishlist Notification Error:', notificationError);
    }

    return res.status(201).json({
      success: true,
      message: 'Wishlist item created successfully.',
      data: item,
    });
  } catch (error) {
    console.error('Create Wishlist Item Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to create Wishlist item.',
    });
  }
};

// GET ALL WISHLIST ITEMS
const getAllWishlistItems = async (req, res) => {
  try {
    const items = await wishlistService.getAllWishlistItems(
      req.user.uid
    );

    return res.status(200).json({
      success: true,
      count: items.length,
      data: items,
    });
  } catch (error) {
    console.error('Get Wishlist Items Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve Wishlist items.',
    });
  }
};

// GET ONE WISHLIST ITEM
const getWishlistItemById = async (req, res) => {
  try {
    const item = await wishlistService.getWishlistItemById(
      req.user.uid,
      req.params.id
    );

    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Wishlist item not found.',
      });
    }

    return res.status(200).json({
      success: true,
      data: item,
    });
  } catch (error) {
    console.error('Get Wishlist Item Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve Wishlist item.',
    });
  }
};

// UPDATE WISHLIST ITEM
const updateWishlistItem = async (req, res) => {
  try {
    if (Object.keys(req.body || {}).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide at least one field to update.',
      });
    }

    const validation = validateWishlistItem(req.body, true);

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed.',
        errors: validation.errors,
      });
    }

    const item = await wishlistService.updateWishlistItem(
      req.user.uid,
      req.params.id,
      req.body
    );

    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Wishlist item not found.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Wishlist item updated successfully.',
      data: item,
    });
  } catch (error) {
    console.error('Update Wishlist Item Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to update Wishlist item.',
    });
  }
};

// DELETE WISHLIST ITEM
const deleteWishlistItem = async (req, res) => {
  try {
    const deleted = await wishlistService.deleteWishlistItem(
      req.user.uid,
      req.params.id
    );

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Wishlist item not found.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Wishlist item deleted successfully.',
    });
  } catch (error) {
    console.error('Delete Wishlist Item Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to delete Wishlist item.',
    });
  }
};

module.exports = {
  createWishlistItem,
  getAllWishlistItems,
  getWishlistItemById,
  updateWishlistItem,
  deleteWishlistItem,
};
