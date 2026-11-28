const express = require('express');
const {
  getDriverProfile,
  getDriverRequests,
  acceptRequest,
  declineRequest,
  updateRequestStatus,
  updateDriverLocation,
  updateAvailability,
} = require('../controllers/driverController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, authorize('driver'));

router.get('/profile', getDriverProfile);
router.get('/requests', getDriverRequests);
router.put('/requests/:id/accept', acceptRequest);
router.put('/requests/:id/decline', declineRequest);
router.put('/requests/:id/status', updateRequestStatus);
router.put('/location', updateDriverLocation);
router.put('/availability', updateAvailability);

module.exports = router;
