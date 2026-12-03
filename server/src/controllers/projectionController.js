
const financialProjectionService = require('../services/financialProjectionService');

const getFinancialProjection = async (req, res) => {
  try {
    const projection =
      await financialProjectionService.getFinancialProjection(
        req.user.uid
      );

    return res.status(200).json({
      success: true,
      data: projection,
    });
  } catch (error) {
    console.error('Get financial projection error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to calculate financial projection.',
    });
  }
};

const simulatePurchase = async (req, res) => {
  try {
    const result = await financialProjectionService.simulatePurchase(
      req.user.uid,
      req.body
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (error.code === 'INVALID_SIMULATION') {
      return res.status(400).json({
        success: false,
        message: error.message,
        errors: error.errors,
      });
    }

    console.error('Purchase simulation error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to calculate purchase simulation.',
    });
  }
};

module.exports = {
  getFinancialProjection,
  simulatePurchase,
};
