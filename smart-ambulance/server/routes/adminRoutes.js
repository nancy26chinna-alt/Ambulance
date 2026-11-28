const express = require('express');
const {
  getDashboardStats,
  getAllEmergencies,
  assignAmbulance,
  getAllAmbulances,
  createAmbulance,
  updateAmbulance,
  deleteAmbulance,
  getReports,
  getUsers,
  updateUser,
  getDrivers,
  getHospitals,
  createHospital,
  updateHospital,
  deleteHospital,
  getSettings,
  updateSettings,
} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/dashboard', getDashboardStats);
router.get('/emergencies', getAllEmergencies);
router.put('/emergencies/:id/assign', assignAmbulance);
router.get('/ambulances', getAllAmbulances);
router.post('/ambulances', createAmbulance);
router.put('/ambulances/:id', updateAmbulance);
router.delete('/ambulances/:id', deleteAmbulance);
router.get('/reports', getReports);

router.get('/users', getUsers);
router.put('/users/:id', updateUser);
router.get('/drivers', getDrivers);
router.get('/hospitals', getHospitals);
router.post('/hospitals', createHospital);
router.put('/hospitals/:id', updateHospital);
router.delete('/hospitals/:id', deleteHospital);
router.get('/settings', getSettings);
router.put('/settings', updateSettings);

module.exports = router;
