const express = require('express');
const { getNearbyAmbulances } = require('../controllers/emergencyController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/nearby', protect, getNearbyAmbulances);

module.exports = router;
