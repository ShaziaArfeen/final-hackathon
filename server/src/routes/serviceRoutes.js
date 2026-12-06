import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Service } from '../models/Service.js';
import { ProviderProfile } from '../models/ProviderProfile.js';

const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// GET /api/services
router.get('/', async (req, res, next) => {
  try {
    const { category, search } = req.query;
    const filter = { active: true };
    if (category && category !== 'All') {
      filter.category = category;
    }
    if (search) {
      filter.$or = [
        { serviceName: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } }
      ];
    }

    const services = await Service.find(filter).sort({ category: 1, serviceId: 1 }).lean();
    const providerCounts = await ProviderProfile.aggregate([
      { $match: { verified: true } },
      { $group: { _id: '$serviceId', verifiedProviders: { $sum: 1 } } }
    ]);
    const countMap = new Map(providerCounts.map((c) => [c._id, c.verifiedProviders]));

    const enriched = services.map((s) => ({
      ...s,
      verifiedProviders: countMap.get(s.serviceId) || 0
    }));

    return res.json({ services: enriched });
  } catch (err) {
    return next(err);
  }
});

// GET /api/services/policies
router.get('/policies', async (_req, res, next) => {
  try {
    const faqPath = path.resolve(__dirname, '../../../data/sahulat_policies_faq.md');
    let markdown = '';
    try {
      markdown = await fs.readFile(faqPath, 'utf8');
    } catch {
      markdown =
        '# Sahulat Help Centre\n- Verified providers pass ID checks.\n- Free cancellation up to 2 hours before slot.\n- Sahulat Wallet payments are idempotent and secure.';
    }
    return res.json({ markdown });
  } catch (err) {
    return next(err);
  }
});

export default router;
