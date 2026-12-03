
const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');

const {
  createInstallment,
  createInstallmentFromWishlist,
  getAllInstallments,
  getInstallmentById,
  updateInstallment,
  recordPayment,
  deleteInstallment,
  previewTestInstallments,
  cleanupTestInstallments,
} = require('../controllers/installmentController');

// Protect every installment route
router.use(verifyToken);

// GET: Retrieve all installments
router.get('/', getAllInstallments);

// POST: Create a new installment
router.post('/', createInstallment);

// POST: Create an installment from a Wishlist item
router.post('/from-wishlist', createInstallmentFromWishlist);

// POST: Preview selected test installments before cleanup
router.post(
  '/cleanup-test-data/preview',
  previewTestInstallments
);

// POST: Clean up explicitly selected test installments
router.post('/cleanup-test-data', cleanupTestInstallments);

// GET: Retrieve one installment
router.get('/:id', getInstallmentById);

// PUT: Update an installment
router.put('/:id', updateInstallment);

// POST: Record one installment payment
router.post('/:id/record-payment', recordPayment);

// DELETE: Delete an installment
router.delete('/:id', deleteInstallment);

module.exports = router;
