import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import dotenv from 'dotenv';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Service } from '../models/Service.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Booking } from '../models/Booking.js';
import { Payment } from '../models/Payment.js';
import { Review } from '../models/Review.js';
import { Counter } from '../models/Counter.js';
import { Notification } from '../models/Notification.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../../data');

async function readCsv(filename) {
  const raw = await fs.readFile(path.join(DATA_DIR, filename), 'utf8');
  return parse(raw, {
    columns: true,
    skip_empty_lines: true,
    trim: true
  });
}

function mapHistoricalStatus(rawStatus) {
  switch (rawStatus) {
    case 'Completed':
      return 'Completed';
    case 'In Progress':
      return 'In Progress';
    case 'Accepted':
      return 'Accepted';
    case 'On the way':
      return 'On the way';
    case 'Cancelled':
    case 'No-show':
      return 'Cancelled';
    case 'Pending':
    default:
      return 'Requested';
  }
}

let seedPromise = null;

export async function seedIfEmpty({ force = false } = {}) {
  const existingServices = await Service.countDocuments();
  const existingAdmin = await User.findOne({ email: 'admin@sahulat.pk' });

  if (!force && existingServices > 0 && existingAdmin) {
    return { skipped: true };
  }

  if (seedPromise && !force) {
    return seedPromise;
  }

  seedPromise = (async () => {
    console.log('[Seed] Seeding Sahulat database from synthetic Sahulat Data Pack...');

    if (force) {
      await Promise.all([
        Review.deleteMany({}),
        Payment.deleteMany({}),
        Booking.deleteMany({}),
        Notification.deleteMany({}),
        ProviderProfile.deleteMany({}),
        Service.deleteMany({}),
        User.deleteMany({}),
        Counter.deleteMany({})
      ]);
    }

    // 1. Seed Services (17 services)
    const servicesCsv = await readCsv('services.csv');
    const serviceDocs = await Service.insertMany(
      servicesCsv.map((s) => ({
        serviceId: s.service_id,
        category: s.category,
        serviceName: s.service_name,
        minPricePkr: Number(s.min_price_pkr),
        maxPricePkr: Number(s.max_price_pkr),
        description: `Verified ${s.service_name} professionals across Karachi.`
      }))
    );
    const serviceByCode = new Map(serviceDocs.map((s) => [s.serviceId, s]));

    // 2. Seed Core Demo Accounts (Customer, Verified Provider, Pending Provider, Admin)
    const demoCustomer = await User.create({
      fullName: 'Ayesha Siddiqui',
      email: 'customer@sahulat.pk',
      password: 'Password123!',
      role: 'Customer',
      phone: '0301-2345678',
      area: 'Gulshan-e-Iqbal',
      city: 'Karachi',
      preferredLanguage: 'English',
      walletBalance: 25000
    });

    const demoProviderUser = await User.create({
      fullName: 'Kamran Electrician & AC',
      email: 'provider@sahulat.pk',
      password: 'Password123!',
      role: 'Provider',
      phone: '0321-9876543',
      area: 'DHA',
      city: 'Karachi',
      preferredLanguage: 'Urdu',
      walletBalance: 0
    });

    const pendingProviderUser = await User.create({
      fullName: 'Zainab Home Care',
      email: 'pending@sahulat.pk',
      password: 'Password123!',
      role: 'Provider',
      phone: '0333-4455667',
      area: 'Clifton',
      city: 'Karachi',
      preferredLanguage: 'English',
      walletBalance: 0
    });

    const adminUser = await User.create({
      fullName: 'Sahulat Marketplace Admin',
      email: 'admin@sahulat.pk',
      password: 'Password123!',
      role: 'Admin',
      phone: '0300-1112233',
      area: 'PECHS',
      city: 'Karachi',
      preferredLanguage: 'English',
      walletBalance: 0
    });

    // 3. Seed Synthetic Customers from customers.csv (first 60)
    const customersCsv = (await readCsv('customers.csv')).slice(0, 60);
    const customerMap = new Map();
    for (const row of customersCsv) {
      const created = await User.create({
        fullName: row.full_name,
        email: row.email,
        password: 'Password123!',
        role: 'Customer',
        phone: row.phone,
        area: row.area,
        city: row.city || 'Karachi',
        preferredLanguage: row.preferred_language || 'English',
        walletBalance: 18000,
        externalCustomerId: row.customer_id
      });
      customerMap.set(row.customer_id, created);
    }

    // 4. Load provider availability CSV
    const availCsv = await readCsv('provider_availability.csv');
    const availByProviderCode = new Map();
    for (const row of availCsv) {
      if (!availByProviderCode.has(row.provider_id)) {
        availByProviderCode.set(row.provider_id, []);
      }
      availByProviderCode.get(row.provider_id).push({
        date: row.date,
        slot: row.slot,
        isBooked: false
      });
    }

    // 5. Seed Demo Verified & Pending Provider Profiles + Providers from providers.json
    const s001 = serviceByCode.get('S001') || serviceDocs[0];
    const s004 = serviceByCode.get('S004') || serviceDocs[0];

    const demoProviderProfile = await ProviderProfile.create({
      user: demoProviderUser._id,
      providerCode: 'P0000-DEMO',
      providerName: 'Kamran Tech Services',
      service: s001._id,
      serviceId: s001.serviceId,
      serviceName: s001.serviceName,
      category: s001.category,
      areasServed: ['DHA', 'Clifton', 'Gulshan-e-Iqbal', 'PECHS', 'North Nazimabad'],
      yearsExperience: 7,
      bio: 'Certified AC installation, gas refill & inverter diagnostics specialist.',
      verificationStatus: 'verified',
      verified: true,
      reviewedBy: adminUser._id,
      reviewedAt: new Date(),
      documents: [
        {
          name: 'cnic-verified-sample.png',
          url: 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#ecfdf5"/><text x="20" y="90" font-family="sans-serif" font-size="16" fill="#065f46">Verified CNIC &amp; Trade License</text></svg>').toString('base64'),
          mimeType: 'image/svg+xml',
          size: 240,
          storageType: 'inline'
        }
      ],
      ratingAvg: 4.8,
      reviewCount: 12,
      availability: [
        { date: '2026-12-06', slot: '10:00', isBooked: false },
        { date: '2026-12-06', slot: '12:00', isBooked: false },
        { date: '2026-12-06', slot: '15:00', isBooked: false },
        { date: '2026-12-07', slot: '09:00', isBooked: false },
        { date: '2026-12-07', slot: '14:00', isBooked: false }
      ]
    });

    await ProviderProfile.create({
      user: pendingProviderUser._id,
      providerCode: 'P0000-PEND',
      providerName: 'Zainab Home Care',
      service: s004._id,
      serviceId: s004.serviceId,
      serviceName: s004.serviceName,
      category: s004.category,
      areasServed: ['Clifton', 'DHA', 'PECHS'],
      yearsExperience: 4,
      bio: 'Eco-friendly home deep cleaning team.',
      verificationStatus: 'pending',
      verified: false,
      documents: [
        {
          name: 'cnic-front-pending.svg',
          url: 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#fffbeb"/><text x="20" y="90" font-family="sans-serif" font-size="16" fill="#92400e">Pending CNIC Document Sample</text></svg>').toString('base64'),
          mimeType: 'image/svg+xml',
          size: 230,
          storageType: 'inline'
        }
      ],
      availability: [
        { date: '2026-12-06', slot: '11:00', isBooked: false },
        { date: '2026-12-07', slot: '13:00', isBooked: false }
      ]
    });

    const providersJson = JSON.parse(
      await fs.readFile(path.join(DATA_DIR, 'providers.json'), 'utf8')
    );
    const providerMap = new Map();
    const providerBulkDocs = [];

    for (const p of providersJson) {
      const svc = serviceByCode.get(p.service_id);
      if (!svc) continue;
      providerBulkDocs.push({
        providerCode: p.provider_id,
        providerName: p.provider_name,
        service: svc._id,
        serviceId: svc.serviceId,
        serviceName: svc.serviceName,
        category: svc.category,
        areasServed: String(p.areas_served || '')
          .split(';')
          .map((a) => a.trim())
          .filter(Boolean),
        yearsExperience: Number(p.years_experience) || 1,
        verificationStatus: p.verified ? 'verified' : 'pending',
        verified: Boolean(p.verified),
        ratingAvg: Number(p.rating_avg) || 0,
        reviewCount: 3,
        availability: (availByProviderCode.get(p.provider_id) || []).slice(0, 12)
      });
    }

    const insertedProviders = await ProviderProfile.insertMany(providerBulkDocs);
    for (const doc of insertedProviders) {
      providerMap.set(doc.providerCode, doc);
    }

    // 6. Seed Historical Bookings (350 rows from bookings.csv so live SH-2026-0001 starts clean!)
    const bookingsCsv = (await readCsv('bookings.csv')).slice(0, 350);
    const bookingByExtId = new Map();
    const bookingDocs = [];

    let histSeq = 1;
    for (const b of bookingsCsv) {
      const svc = serviceByCode.get(b.service_id);
      const prov = providerMap.get(b.provider_id) || demoProviderProfile;
      const cust = customerMap.get(b.customer_id) || demoCustomer;
      if (!svc) continue;

      const status = mapHistoricalStatus(b.status);
      const trackingNumber = `SH-2025-${String(histSeq++).padStart(4, '0')}`;
      const bookedAt = b.booked_at ? new Date(b.booked_at) : new Date();

      bookingDocs.push({
        trackingNumber,
        externalBookingId: b.booking_id,
        customer: cust._id,
        provider: prov._id,
        service: svc._id,
        serviceId: svc.serviceId,
        serviceName: svc.serviceName,
        category: svc.category,
        area: b.area,
        address: `${b.area}, Karachi`,
        scheduledDate: b.scheduled_for || '2025-06-01',
        scheduledSlot: '10:00',
        quotedPricePkr: Number(b.quoted_price_pkr) || svc.minPricePkr,
        status,
        paymentStatus: 'Unpaid',
        channel: b.channel === 'AI Assistant' ? 'AI Assistant' : 'App',
        isHistoricalSeed: true,
        statusHistory: [
          {
            status: 'Requested',
            changedBy: cust._id,
            changedByRole: 'Customer',
            note: 'Imported from Sahulat synthetic data pack',
            timestamp: bookedAt
          },
          ...(status !== 'Requested'
            ? [
                {
                  status,
                  changedBy: adminUser._id,
                  changedByRole: 'System',
                  note: `Historical status: ${status}`,
                  timestamp: bookedAt
                }
              ]
            : [])
        ],
        createdAt: bookedAt,
        updatedAt: bookedAt
      });
    }

    const insertedBookings = await Booking.insertMany(bookingDocs);
    for (const b of insertedBookings) {
      if (b.externalBookingId) bookingByExtId.set(b.externalBookingId, b);
    }

    // 7. Seed Matching Payments from payments.csv
    const paymentsCsv = await readCsv('payments.csv');
    const paidBookingIds = [];
    const paymentDocs = [];
    const seenBookingPaid = new Set();

    for (const p of paymentsCsv) {
      const booking = bookingByExtId.get(p.booking_id);
      if (!booking || seenBookingPaid.has(booking._id.toString())) continue;
      seenBookingPaid.add(booking._id.toString());

      const method = ['Sahulat Wallet', 'JazzCash', 'Easypaisa', 'Card', 'Raast', 'Cash'].includes(
        p.method
      )
        ? p.method
        : 'Card';

      paymentDocs.push({
        paymentId: p.payment_id,
        booking: booking._id,
        customer: booking.customer,
        amountPkr: Number(p.amount_pkr) || booking.quotedPricePkr,
        method,
        status: 'Paid',
        isFlaggedFraud: p.is_flagged_fraud === '1' || p.is_flagged_fraud === 'true',
        paidAt: p.paid_at ? new Date(p.paid_at) : new Date()
      });
      paidBookingIds.push(booking._id);
    }

    if (paymentDocs.length > 0) {
      await Payment.insertMany(paymentDocs);
      await Booking.updateMany({ _id: { $in: paidBookingIds } }, { $set: { paymentStatus: 'Paid' } });
    }

    // 8. Seed Matching Reviews from reviews.csv
    const reviewsCsv = await readCsv('reviews.csv');
    const reviewDocs = [];
    const seenReviewBooking = new Set();

    for (const r of reviewsCsv) {
      const booking = bookingByExtId.get(r.booking_id);
      if (!booking || !booking.provider || seenReviewBooking.has(booking._id.toString())) continue;
      seenReviewBooking.add(booking._id.toString());

      reviewDocs.push({
        booking: booking._id,
        customer: booking.customer,
        provider: booking.provider,
        rating: Math.min(5, Math.max(1, Number(r.rating) || 4)),
        comment: r.comment || '',
        reviewedAt: r.reviewed_at ? new Date(r.reviewed_at) : new Date()
      });
    }

    if (reviewDocs.length > 0) {
      await Review.insertMany(reviewDocs);
    }

    // Ensure SH-2026 counter starts at 0 so first live booking is SH-2026-0001
    await Counter.findByIdAndUpdate(
      'booking_SH-2026',
      { $setOnInsert: { seq: 0 } },
      { upsert: true }
    );

    // Welcome notifications for demo users
    await Notification.insertMany([
      {
        recipient: demoCustomer._id,
        type: 'BOOKING_CREATED',
        title: 'Welcome to Sahulat!',
        message: 'PKR 25,000 has been loaded into your Sahulat Wallet for quick bookings.'
      },
      {
        recipient: demoProviderUser._id,
        type: 'PROVIDER_VERIFIED',
        title: 'Verified Provider Badge Active',
        message: 'Your Kamran Tech Services profile is verified and ready for live bookings.'
      },
      {
        recipient: adminUser._id,
        type: 'PROVIDER_VERIFIED',
        title: '1 Provider Awaiting Verification',
        message: 'Zainab Home Care submitted verification documents for review.'
      }
    ]);

    console.log(
      `[Seed] Done! Seeded ${serviceDocs.length} services, ${insertedProviders.length + 2} providers, ${insertedBookings.length} historical bookings, ${paymentDocs.length} payments, ${reviewDocs.length} reviews.`
    );
    return { skipped: false };
  })();

  try {
    return await seedPromise;
  } finally {
    seedPromise = null;
  }
}

// Allow running directly via `npm run seed`
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  (async () => {
    try {
      await connectDB();
      await seedIfEmpty({ force: true });
      await disconnectDB();
      process.exit(0);
    } catch (err) {
      console.error('[Seed] Failed:', err);
      process.exit(1);
    }
  })();
}
