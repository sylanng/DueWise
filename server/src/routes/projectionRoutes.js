
const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');

const {
  getFinancialProjection,
  simulatePurchase,
} = require('../controllers/projectionController');

router.use(verifyToken);

router.get('/', getFinancialProjection);
router.post('/simulate', simulatePurchase);

module.exports = router;
