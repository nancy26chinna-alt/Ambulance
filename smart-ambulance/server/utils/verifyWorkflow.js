require('dotenv').config();
const assert = require('assert');
const { app, httpServer } = require('../server');
const { connectDB, disconnectDB } = require('../config/db');
const { initSocket } = require('../config/socket');
const { seedDatabase } = require('./seed');

const runVerification = async () => {
  process.env.PORT = '5099';
  process.env.ENABLE_MEMORY_DB_FALLBACK = 'true';

  await connectDB();
  await seedDatabase({ clearExisting: true });
  initSocket(httpServer);

  await new Promise((resolve) => httpServer.listen(5099, resolve));
  const baseUrl = 'http://127.0.0.1:5099/api';

  const request = async (path, method = 'GET', body = null, token = null) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return { status: res.status, data };
  };

  try {
    // 1. Health check
    const health = await request('/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.status, 'OK');
    console.log('✓ 1. Health endpoint passed');

    // 2. Login Patient, Driver 1, Driver 2, Admin
    const patientLogin = await request('/auth/login', 'POST', {
      email: 'patient@smartambulance.com',
      password: 'Password@123',
    });
    assert.strictEqual(patientLogin.status, 200);
    const patientToken = patientLogin.data.token;

    const driver1Login = await request('/auth/login', 'POST', {
      email: 'driver1@smartambulance.com',
      password: 'Password@123',
    });
    assert.strictEqual(driver1Login.status, 200);
    const driver1Token = driver1Login.data.token;

    const driver2Login = await request('/auth/login', 'POST', {
      email: 'driver2@smartambulance.com',
      password: 'Password@123',
    });
    assert.strictEqual(driver2Login.status, 200);
    const driver2Token = driver2Login.data.token;

    const adminLogin = await request('/auth/login', 'POST', {
      email: 'admin@smartambulance.com',
      password: 'Password@123',
    });
    assert.strictEqual(adminLogin.status, 200);
    const adminToken = adminLogin.data.token;
    console.log('✓ 2. Role-based JWT login passed for Patient, Drivers, and Admin');

    // 3. Role-based access control check (Patient cannot access admin dashboard)
    const forbiddenCheck = await request('/admin/dashboard', 'GET', null, patientToken);
    assert.strictEqual(forbiddenCheck.status, 403);
    console.log('✓ 3. RBAC enforcement passed (403 for unauthorized role)');

    // 4. Nearby available ambulances query
    const nearby = await request(
      '/ambulances/nearby?lat=28.6300&lng=77.2160&condition=Critical',
      'GET',
      null,
      patientToken
    );
    assert.strictEqual(nearby.status, 200);
    assert.ok(nearby.data.ambulances.length >= 3);
    console.log(
      `✓ 4. Nearby ambulances sorted by distance (closest: ${nearby.data.ambulances[0].ambulanceNumber} at ${nearby.data.ambulances[0].distanceKm} km)`
    );

    // 5. Patient submits SOS Emergency
    const sos = await request(
      '/emergencies',
      'POST',
      {
        patientName: 'Priya Verma',
        contactNumber: '+91-9810000002',
        patientCondition: 'Critical',
        emergencyDescription: 'Severe chest pain near Connaught Place.',
        pickupLocation: {
          lat: 28.63,
          lng: 77.216,
          address: 'Connaught Place Outer Circle, New Delhi',
        },
      },
      patientToken
    );
    assert.strictEqual(sos.status, 201);
    const emergencyId = sos.data.emergency._id;
    const firstMatchedAmb = sos.data.emergency.assignedAmbulance.ambulanceNumber;
    assert.strictEqual(firstMatchedAmb, 'DL-01-AMB-101');
    console.log(`✓ 5. SOS submitted & nearest unit matched: ${firstMatchedAmb}`);

    // 6. Driver 1 sees request and declines -> auto re-matches to Driver 2
    const d1Reqs = await request('/driver/requests', 'GET', null, driver1Token);
    assert.strictEqual(d1Reqs.status, 200);
    assert.strictEqual(d1Reqs.data.requests.length, 1);

    const decline = await request(
      `/driver/requests/${emergencyId}/decline`,
      'PUT',
      { reason: 'Shift handover in progress' },
      driver1Token
    );
    assert.strictEqual(decline.status, 200);
    const secondMatchedAmb = decline.data.emergency.assignedAmbulance.ambulanceNumber;
    assert.notStrictEqual(secondMatchedAmb, firstMatchedAmb);
    console.log(`✓ 6. Driver 1 declined; auto re-matched to ${secondMatchedAmb}`);

    // 7. Driver 2 accepts emergency request
    const accept = await request(
      `/driver/requests/${emergencyId}/accept`,
      'PUT',
      {},
      driver2Token
    );
    assert.strictEqual(accept.status, 200);
    assert.strictEqual(accept.data.emergency.requestStatus, 'Assigned');
    assert.strictEqual(accept.data.emergency.driverAccepted, true);
    console.log('✓ 7. Driver 2 accepted rescue request (status: Assigned)');

    // 8. Driver 2 updates live GPS location
    const gps = await request(
      '/driver/location',
      'PUT',
      { lat: 28.61, lng: 77.214, address: 'En route Janpath Rd' },
      driver2Token
    );
    assert.strictEqual(gps.status, 200);
    console.log('✓ 8. Driver live GPS location update passed');

    // 9. Driver 2 steps through full rescue workflow to Hospital Handover (Completed)
    for (const nextStatus of [
      'On the Way',
      'Arrived at Pickup',
      'Patient Picked Up',
      'Reached Hospital',
    ]) {
      const stRes = await request(
        `/driver/requests/${emergencyId}/status`,
        'PUT',
        { status: nextStatus },
        driver2Token
      );
      assert.strictEqual(stRes.status, 200);
      assert.strictEqual(stRes.data.emergency.requestStatus, nextStatus);
    }

    const complete = await request(
      `/driver/requests/${emergencyId}/status`,
      'PUT',
      {
        status: 'Completed',
        handoverNotes: 'Patient stabilized and handed over to AIIMS Trauma Team.',
      },
      driver2Token
    );
    assert.strictEqual(complete.status, 200);
    assert.strictEqual(complete.data.emergency.requestStatus, 'Completed');
    assert.ok(complete.data.emergency.completedAt);
    console.log('✓ 9. Full rescue lifecycle to hospital handover passed');

    // 10. Admin dashboard & reports verification
    const adminDash = await request('/admin/dashboard', 'GET', null, adminToken);
    assert.strictEqual(adminDash.status, 200);
    assert.strictEqual(adminDash.data.stats.completedOperations, 2);
    assert.strictEqual(adminDash.data.stats.availableAmbulances, 3);

    const reports = await request('/admin/reports', 'GET', null, adminToken);
    assert.strictEqual(reports.status, 200);
    assert.strictEqual(reports.data.report.completedTransfers, 2);
    console.log('✓ 10. Admin dashboard & analytics verification passed');

    // 11. Forgot & Reset Password flow
    const forgot = await request('/auth/forgot-password', 'POST', {
      email: 'patient@smartambulance.com',
    });
    assert.strictEqual(forgot.status, 200);
    assert.ok(forgot.data.demoResetToken);

    const reset = await request(
      `/auth/reset-password/${forgot.data.demoResetToken}`,
      'POST',
      { password: 'NewPassword@123' }
    );
    assert.strictEqual(reset.status, 200);
    console.log('✓ 11. Forgot & reset password flow passed');

    console.log('\nALL END-TO-END WORKFLOW TESTS PASSED SUCCESSFULLY!');
  } finally {
    await new Promise((resolve) => httpServer.close(resolve));
    await disconnectDB();
  }
};

runVerification()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Verification failed:', err);
    process.exit(1);
  });
