import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { assessSymptoms } from '../services/guidanceService.js';
import { boundedNumber, cleanString } from '../middleware/validation.js';

const router = Router();

router.use(requireAuth);

// POST /api/guidance/check — Non-prescribing symptom urgency & red-flag triage
router.post('/check', async (req, res, next) => {
  try {
    const species = cleanString(req.body?.species, 40);
    const symptoms = cleanString(req.body?.symptoms, 2000);
    const rawAge = req.body?.ageYears;
    const ageYears = rawAge === undefined || rawAge === '' ? undefined : boundedNumber(rawAge, { min: 0, max: 60 });
    if (!species || symptoms.length < 3 || String(req.body?.symptoms || '').trim().length > 2000 || ageYears === null) {
      return res.status(400).json({ error: 'Valid species, age, and a symptom description up to 2000 characters are required' });
    }

    const guidance = await assessSymptoms({ species, ageYears, symptoms });

    res.json({ guidance });
  } catch (err) {
    next(err);
  }
});

export default router;
