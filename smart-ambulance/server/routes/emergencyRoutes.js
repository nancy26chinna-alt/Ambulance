const express = require('express');
const { body } = require('express-validator');
const {
  createEmergency,
  getMyRequests,
  getEmergencyById,
  cancelEmergency,
} = require('../controllers/emergencyController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.post(
  '/',
  authorize('patient', 'admin'),
  [
    body('patientName').trim().notEmpty().withMessage('Patient name is required'),
    body('contactNumber').trim().notEmpty().withMessage('Contact number is required'),
    body('patientCondition')
      .isIn(['Critical', 'Serious', 'Moderate', 'General Emergency'])
      .withMessage('Valid medical condition is required'),
    body('emergencyDescription')
      .trim()
      .notEmpty()
      .withMessage('Emergency description is required'),
  ],
  createEmergency
);

router.get('/my-requests', authorize('patient', 'admin'), getMyRequests);
router.get('/:id', getEmergencyById);
router.put('/:id/cancel', authorize('patient', 'admin'), cancelEmergency);

module.exports = router;
