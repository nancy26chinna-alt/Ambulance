require('dotenv').config();
const User = require('../models/User');
const Driver = require('../models/Driver');
const Ambulance = require('../models/Ambulance');
const Hospital = require('../models/Hospital');
const EmergencyRequest = require('../models/EmergencyRequest');
const SystemConfig = require('../models/SystemConfig');
const { connectDB, disconnectDB } = require('../config/db');

const seedDatabase = async ({ clearExisting = false } = {}) => {
  if (clearExisting) {
    await Promise.all([
      User.deleteMany({}),
      Driver.deleteMany({}),
      Ambulance.deleteMany({}),
      Hospital.deleteMany({}),
      EmergencyRequest.deleteMany({}),
      SystemConfig.deleteMany({}),
    ]);
  }

  // Ensure default SystemConfig exists
  const existingConfig = await SystemConfig.findOne({ key: 'default' });
  if (!existingConfig) {
    await SystemConfig.create({
      key: 'default',
      autoDispatchEnabled: true,
      maxSearchRadiusKm: 50,
      averageUrbanSpeedKmph: 38,
      emailNotificationsEnabled: true,
      emergencyHotline: '108 / 112',
    });
  }

  const userCount = await User.countDocuments();
  if (userCount > 0 && !clearExisting) {
    return { seeded: false, message: 'Database already contains data' };
  }

  // 1. Seed Hospitals (New Delhi NCR coordinates for realistic urban dispatch demo)
  const hospitals = await Hospital.insertMany([
    {
      hospitalName: 'AIIMS Trauma & Emergency Center',
      address: 'Sri Aurobindo Marg, Ansari Nagar, New Delhi',
      location: { type: 'Point', coordinates: [77.21, 28.5672], lat: 28.5672, lng: 77.21 },
      contactNumber: '+91-11-26588500',
      emergencyBedsAvailable: 24,
      specialties: ['Trauma Care', 'Cardiac ICU', 'Neurosurgery'],
    },
    {
      hospitalName: 'Safdarjung Emergency Hospital',
      address: 'Ansari Nagar West, Ring Road, New Delhi',
      location: { type: 'Point', coordinates: [77.205, 28.5689], lat: 28.5689, lng: 77.205 },
      contactNumber: '+91-11-26707444',
      emergencyBedsAvailable: 18,
      specialties: ['General Emergency', 'Burn Unit', 'Trauma Care'],
    },
    {
      hospitalName: 'Apollo Emergency & Heart Institute',
      address: 'Sarita Vihar, Delhi Mathura Road, New Delhi',
      location: { type: 'Point', coordinates: [77.2833, 28.5416], lat: 28.5416, lng: 77.2833 },
      contactNumber: '+91-11-26925858',
      emergencyBedsAvailable: 15,
      specialties: ['Cardiac Care', 'Stroke Unit', 'Neonatal ICU'],
    },
    {
      hospitalName: 'Sir Ganga Ram Critical Care Hospital',
      address: 'Old Rajinder Nagar, New Delhi',
      location: { type: 'Point', coordinates: [77.1897, 28.6386], lat: 28.6386, lng: 77.1897 },
      contactNumber: '+91-11-25750000',
      emergencyBedsAvailable: 12,
      specialties: ['Critical Care', 'Pediatrics', 'Emergency Surgery'],
    },
  ]);

  // 2. Seed Users (Admin, Patients, Drivers)
  const adminUser = await User.create({
    name: 'Dr. Aarav Sharma (Dispatcher)',
    email: 'admin@smartambulance.com',
    phone: '+91-9810000001',
    password: 'Password@123',
    role: 'admin',
    address: 'Central Command Room, New Delhi',
  });

  const patientUser = await User.create({
    name: 'Priya Verma',
    email: 'patient@smartambulance.com',
    phone: '+91-9810000002',
    password: 'Password@123',
    role: 'patient',
    address: 'Connaught Place, Block B, New Delhi',
  });

  const driverSeeds = [
    {
      name: 'Rajesh Kumar',
      email: 'driver1@smartambulance.com',
      phone: '+91-9810000101',
      licenseNumber: 'DL-01-2021-98431',
      ambulanceNumber: 'DL-01-AMB-101',
      vehicleType: 'Cardiac Care Unit',
      lat: 28.6289,
      lng: 77.215,
      address: 'Connaught Place Emergency Bay',
      hospitalId: hospitals[3]._id,
      equipment: ['Defibrillator', 'ECG Monitor', 'Ventilator', 'Oxygen Cylinder'],
    },
    {
      name: 'Vikram Singh',
      email: 'driver2@smartambulance.com',
      phone: '+91-9810000102',
      licenseNumber: 'DL-04-2020-77214',
      ambulanceNumber: 'DL-01-AMB-204',
      vehicleType: 'Advanced Life Support (ALS)',
      lat: 28.575,
      lng: 77.212,
      address: 'AIIMS Ring Road Station',
      hospitalId: hospitals[0]._id,
      equipment: ['AED', 'Oxygen Cylinder', 'IV Infusion Pump', 'Trauma Kit'],
    },
    {
      name: 'Suresh Yadav',
      email: 'driver3@smartambulance.com',
      phone: '+91-9810000103',
      licenseNumber: 'DL-07-2022-55190',
      ambulanceNumber: 'DL-01-AMB-309',
      vehicleType: 'Basic Life Support (BLS)',
      lat: 28.551,
      lng: 77.269,
      address: 'Nehru Place Traffic Hub',
      hospitalId: hospitals[2]._id,
      equipment: ['Oxygen Cylinder', 'First Aid Kit', 'Wheelchair', 'Stretcher'],
    },
  ];

  const createdDrivers = [];
  const createdAmbulances = [];

  for (const d of driverSeeds) {
    const u = await User.create({
      name: d.name,
      email: d.email,
      phone: d.phone,
      password: 'Password@123',
      role: 'driver',
      address: d.address,
    });

    const loc = {
      type: 'Point',
      coordinates: [d.lng, d.lat],
      lat: d.lat,
      lng: d.lng,
      address: d.address,
      updatedAt: new Date(),
    };

    const driverDoc = await Driver.create({
      userId: u._id,
      licenseNumber: d.licenseNumber,
      availabilityStatus: 'Available',
      currentLocation: loc,
      totalCompletedTrips: Math.floor(Math.random() * 8) + 3,
    });

    const ambDoc = await Ambulance.create({
      ambulanceNumber: d.ambulanceNumber,
      vehicleType: d.vehicleType,
      driverId: driverDoc._id,
      availabilityStatus: 'Available',
      currentLocation: loc,
      equipment: d.equipment,
      hospitalId: d.hospitalId,
    });

    driverDoc.ambulanceId = ambDoc._id;
    await driverDoc.save();

    createdDrivers.push(driverDoc);
    createdAmbulances.push(ambDoc);
  }

  // 3. Seed one historical completed emergency request for analytics & patient history
  const now = new Date();
  const createdAt = new Date(now.getTime() - 45 * 60 * 1000);
  const acceptedAt = new Date(now.getTime() - 43 * 60 * 1000);
  const completedAt = new Date(now.getTime() - 18 * 60 * 1000);

  await EmergencyRequest.create({
    patientId: patientUser._id,
    patientName: patientUser.name,
    contactNumber: patientUser.phone,
    pickupLocation: {
      type: 'Point',
      coordinates: [77.2195, 28.6315],
      lat: 28.6315,
      lng: 77.2195,
      address: 'Connaught Place Inner Circle, New Delhi',
    },
    destinationHospital: hospitals[3]._id,
    patientCondition: 'Serious',
    emergencyDescription: 'Acute respiratory distress requiring oxygen support during transit.',
    assignedAmbulance: createdAmbulances[0]._id,
    assignedDriver: createdDrivers[0]._id,
    driverAccepted: true,
    priority: 'High',
    requestStatus: 'Completed',
    estimatedDistanceKm: 3.1,
    estimatedEtaMinutes: 7,
    handoverNotes: 'Vitals stabilized with oxygen; handed over to Emergency Ward B.',
    createdAt,
    acceptedAt,
    completedAt,
    statusTimeline: [
      { status: 'Pending', timestamp: createdAt, note: 'SOS submitted', updatedBy: patientUser._id },
      { status: 'Assigned', timestamp: acceptedAt, note: 'Driver accepted', updatedBy: adminUser._id },
      { status: 'Completed', timestamp: completedAt, note: 'Hospital handover confirmed' },
    ],
  });

  console.log('[SEED] Seeded Smart Ambulance demo accounts, hospitals, ambulances, and history.');
  return { seeded: true };
};

if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      await seedDatabase({ clearExisting: true });
      await disconnectDB();
      process.exit(0);
    } catch (err) {
      console.error('[SEED ERROR]', err);
      process.exit(1);
    }
  })();
}

module.exports = { seedDatabase };
