
const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');

const {
  getDashboardData,
} = require('../controllers/dashboardController');

router.use(verifyToken);

router.get('/', getDashboardData);

module.exports = router;
