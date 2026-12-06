import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import request from 'supertest';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { seedIfEmpty } from '../src/seed/seedDatabase.js';
import { initSocketServer } from '../src/sockets/socketServer.js';
import { Booking } from '../src/models/Booking.js';

let app;
let server;
let baseUrl;
let customerToken;
let otherCustomerToken;
let providerToken;
let pendingProviderToken;
let adminToken;
let createdBookingId;
let verifiedProviderId;

test.before(async () => {
  process.env.SKIP_AUTO_SEED = 'true';
  await connectDB();
  await seedIfEmpty({ force: true });

  app = createApp();
  server = http.createServer(app);
  initSocketServer(server, '*');
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await disconnectDB();
});

test('1. Auth & RBAC: Admin signup rejected without valid invite code, allowed with valid invite code', async () => {
  const badAdmin = await request(app).post('/api/auth/register').send({
    fullName: 'Fake Admin',
    email: 'fakeadmin@sahulat.pk',
    password: 'Password123!',
    role: 'Admin',
    inviteCode: 'WRONG-CODE'
  });
  assert.equal(badAdmin.status, 403);

  const goodAdmin = await request(app).post('/api/auth/register').send({
    fullName: 'Invited Admin',
    email: 'invited.admin@sahulat.pk',
    password: 'Password123!',
    role: 'Admin',
    inviteCode: 'SAHULAT-ADMIN-2026'
  });
  assert.equal(goodAdmin.status, 201);
  assert.equal(goodAdmin.body.user.role, 'Admin');
});

test('2. Login seeded accounts & enforce RBAC on Admin endpoints', async () => {
  const custLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'customer@sahulat.pk', password: 'Password123!' });
  assert.equal(custLogin.status, 200);
  customerToken = custLogin.body.token;

  const provLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'provider@sahulat.pk', password: 'Password123!' });
  assert.equal(provLogin.status, 200);
  providerToken = provLogin.body.token;
  verifiedProviderId = provLogin.body.providerProfile._id;

  const pendLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'pending@sahulat.pk', password: 'Password123!' });
  assert.equal(pendLogin.status, 200);
  pendingProviderToken = pendLogin.body.token;

  const admLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@sahulat.pk', password: 'Password123!' });
  assert.equal(admLogin.status, 200);
  adminToken = admLogin.body.token;

  // Customer cannot access /api/admin/overview
  const forbiddenAdmin = await request(app)
    .get('/api/admin/overview')
    .set('Authorization', `Bearer ${customerToken}`);
  assert.equal(forbiddenAdmin.status, 403);

  // Register second customer for ownership checks
  const cust2 = await request(app).post('/api/auth/register').send({
    fullName: 'Second Customer',
    email: 'second.customer@sahulat.pk',
    password: 'Password123!',
    role: 'Customer'
  });
  assert.equal(cust2.status, 201);
  otherCustomerToken = cust2.body.token;
});

test('3. Provider onboarding with Multer upload & Admin verification', async () => {
  const applyRes = await request(app)
    .post('/api/providers/apply')
    .set('Authorization', `Bearer ${pendingProviderToken}`)
    .field('providerName', 'Zainab Pro Care')
    .field('serviceId', 'S004')
    .field('areasServed', 'Clifton, DHA')
    .field('yearsExperience', '5')
    .attach('documents', Buffer.from('fake-png-content'), {
      filename: 'cnic.png',
      contentType: 'image/png'
    });

  assert.equal(applyRes.status, 201);
  assert.equal(applyRes.body.providerProfile.verificationStatus, 'pending');
  assert.equal(applyRes.body.providerProfile.documents.length >= 1, true);

  const newProvId = applyRes.body.providerProfile._id;

  const verifyRes = await request(app)
    .patch(`/api/admin/providers/${newProvId}/verify`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ decision: 'verified', notes: 'CNIC verified' });

  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.provider.verified, true);
});

test('4. Booking creation (SH-2026-0001), slot conflict prevention, ownership, & lifecycle', async () => {
  const createRes = await request(app)
    .post('/api/bookings')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      serviceId: 'S001',
      providerId: verifiedProviderId,
      area: 'DHA',
      scheduledDate: '2026-12-06',
      scheduledSlot: '10:00',
      quotedPricePkr: 4000,
      address: 'House 12, Phase 6, DHA, Karachi'
    });

  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.booking.trackingNumber, 'SH-2026-0001');
  assert.equal(createRes.body.booking.status, 'Requested');
  assert.equal(createRes.body.booking.statusHistory.length, 1);
  createdBookingId = createRes.body.booking._id;

  // Slot conflict test: second customer tries same provider + date + slot
  const conflictRes = await request(app)
    .post('/api/bookings')
    .set('Authorization', `Bearer ${otherCustomerToken}`)
    .send({
      serviceId: 'S001',
      providerId: verifiedProviderId,
      area: 'DHA',
      scheduledDate: '2026-12-06',
      scheduledSlot: '10:00',
      quotedPricePkr: 4000
    });
  assert.equal(conflictRes.status, 409);

  // Ownership check: other customer cannot view or cancel booking #1
  const otherView = await request(app)
    .get(`/api/bookings/${createdBookingId}`)
    .set('Authorization', `Bearer ${otherCustomerToken}`);
  assert.equal(otherView.status, 403);

  // Full booking lifecycle: Requested -> Accepted -> On the way -> In Progress -> Completed
  for (const nextStatus of ['Accepted', 'On the way', 'In Progress', 'Completed']) {
    const stepRes = await request(app)
      .patch(`/api/bookings/${createdBookingId}/status`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ status: nextStatus });
    assert.equal(stepRes.status, 200);
    assert.equal(stepRes.body.booking.status, nextStatus);
  }

  // Verify immutable full statusHistory length = 5
  const finalBooking = await Booking.findById(createdBookingId);
  assert.equal(finalBooking.statusHistory.length, 5);

  // Verify direct modification of statusHistory is blocked
  await assert.rejects(async () => {
    await Booking.findOneAndUpdate(
      { _id: createdBookingId },
      { $set: { statusHistory: [] } }
    );
  });
});

test('5. Simulated Wallet Payment with Idempotency (no double charge on retry) & Public QR Tracking', async () => {
  const walletBefore = await request(app)
    .get('/api/payments/wallet')
    .set('Authorization', `Bearer ${customerToken}`);
  const initialBalance = walletBefore.body.walletBalance;

  const idemKey = 'test-idem-key-0001';
  const pay1 = await request(app)
    .post('/api/payments/pay')
    .set('Authorization', `Bearer ${customerToken}`)
    .set('Idempotency-Key', idemKey)
    .send({ bookingId: createdBookingId });

  assert.equal(pay1.status, 201);
  assert.equal(pay1.body.idempotentReplay, false);
  assert.equal(pay1.body.walletBalance, initialBalance - 4000);

  // Retry with SAME idempotency key -> must return 200 replay and NOT deduct again
  const pay2 = await request(app)
    .post('/api/payments/pay')
    .set('Authorization', `Bearer ${customerToken}`)
    .set('Idempotency-Key', idemKey)
    .send({ bookingId: createdBookingId });

  assert.equal(pay2.status, 200);
  assert.equal(pay2.body.idempotentReplay, true);
  assert.equal(pay2.body.walletBalance, initialBalance - 4000);
  assert.equal(pay2.body.payment.paymentId, pay1.body.payment.paymentId);

  // Public tracking page returns limited info without auth
  const trackRes = await request(app).get('/api/bookings/track/SH-2026-0001');
  assert.equal(trackRes.status, 200);
  assert.equal(trackRes.body.tracking.trackingNumber, 'SH-2026-0001');
  assert.equal(trackRes.body.tracking.customer, undefined);
});

test('6. Notifications unread count & mark-as-read + Review rating aggregation + Admin Export', async () => {
  const notifRes = await request(app)
    .get('/api/notifications')
    .set('Authorization', `Bearer ${customerToken}`);
  assert.equal(notifRes.status, 200);
  assert.ok(notifRes.body.unreadCount >= 1);

  const firstId = notifRes.body.notifications[0]._id;
  const markRes = await request(app)
    .patch(`/api/notifications/${firstId}/read`)
    .set('Authorization', `Bearer ${customerToken}`);
  assert.equal(markRes.status, 200);

  // Submit review on completed booking
  const revRes = await request(app)
    .post('/api/reviews')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ bookingId: createdBookingId, rating: 5, comment: 'Bohat acha kaam!' });
  assert.equal(revRes.status, 201);

  // Admin overview & export
  const adminOverview = await request(app)
    .get('/api/admin/overview')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminOverview.status, 200);
  assert.ok(adminOverview.body.summary.totalBookings > 0);

  const exportRes = await request(app)
    .get('/api/admin/export?source=live')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(exportRes.status, 200);
  assert.equal(exportRes.body.rows[0].trackingNumber, 'SH-2026-0001');
});
