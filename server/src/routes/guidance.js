import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { assessSymptoms } from '../services/guidanceService.js';

const router = Router();

router.use(requireAuth);

// POST /api/guidance/check — Non-prescribing symptom urgency & red-flag triage
router.post('/check', async (req, res, next) => {
  try {
    const { species, ageYears, symptoms } = req.body;
    if (!species || !symptoms || symptoms.trim().length < 3) {
      return res.status(400).json({ error: 'Species and a brief symptom description are required' });
    }

    const guidance = await assessSymptoms({
      species: species.trim(),
      ageYears: ageYears !== undefined && ageYears !== '' ? Number(ageYears) : undefined,
      symptoms: symptoms.trim(),
    });

    res.json({ guidance });
  } catch (err) {
    next(err);
  }
});

export default router;
