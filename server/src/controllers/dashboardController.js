
const dashboardService = require('../services/dashboardService');

const getDashboardData = async (req, res) => {
  try {
    const dashboardData = await dashboardService.getDashboardData(
      req.user.uid
    );

    return res.status(200).json({
      success: true,
      data: dashboardData,
    });
  } catch (error) {
    console.error('Get dashboard data error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to load dashboard data.',
    });
  }
};

module.exports = {
  getDashboardData,
};
