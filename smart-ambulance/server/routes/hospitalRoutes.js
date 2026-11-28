const express = require('express');
const { getActiveHospitals } = require('../controllers/emergencyController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', protect, getActiveHospitals);

module.exports = router;
