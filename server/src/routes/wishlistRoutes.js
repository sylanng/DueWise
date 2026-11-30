const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');

const {
  createWishlistItem,
  getAllWishlistItems,
  getWishlistItemById,
  updateWishlistItem,
  deleteWishlistItem,
} = require('../controllers/wishlistController');

// Require authentication for all Wishlist routes
router.use(verifyToken);

// Get all Wishlist items
router.get('/', getAllWishlistItems);

// Create a Wishlist item
router.post('/', createWishlistItem);

// Get one Wishlist item
router.get('/:id', getWishlistItemById);

// Update a Wishlist item
router.put('/:id', updateWishlistItem);

// Delete a Wishlist item
router.delete('/:id', deleteWishlistItem);

module.exports = router;