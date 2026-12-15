import { GoogleGenAI } from '@google/genai';

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('AI request timed out')), ms)),
  ]);
}

function cleanList(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === 'string').map((item) => item.trim().slice(0, 240)).filter(Boolean).slice(0, 5);
}

const EMERGENCY_KEYWORDS = [
  'bleeding',
  'seizure',
  'unconscious',
  'not breathing',
  'difficulty breathing',
  'choking',
  'poison',
  'toxin',
  'chocolate',
  'collapse',
  'bloat',
  'hit by',
];

const URGENT_KEYWORDS = [
  'vomiting',
  'diarrhea',
  'fever',
  'limping',
  'not eating',
  'lethargy',
  'pain',
  'swelling',
  'eye',
  'ear',
  'cough',
];

/**
 * Rule-based fallback triage when Gemini API is unavailable or unconfigured.
 */
function buildFallbackGuidance({ species, ageYears, symptoms }) {
  const lower = symptoms.toLowerCase();
  const isEmergency = EMERGENCY_KEYWORDS.some((kw) => lower.includes(kw));
  const isUrgent = !isEmergency && URGENT_KEYWORDS.some((kw) => lower.includes(kw));

  const urgency = isEmergency ? 'Emergency' : isUrgent ? 'Urgent' : 'Routine';

  const summary = isEmergency
    ? `The symptoms described for your ${ageYears ? `${ageYears}-year-old ` : ''}${species} include potential emergency warning signs. Immediate veterinary evaluation is strongly recommended.`
    : isUrgent
    ? `Your ${species} is showing symptoms that should be evaluated by a veterinarian soon (within 24 hours) to prevent worsening discomfort.`
    : `Based on your description, these signs appear suitable for a standard clinic checkup unless they worsen.`;

  const redFlags = [
    'Repeated vomiting or inability to keep water down',
    'Difficulty breathing, pale gums, or extreme weakness/collapse',
    'Active bleeding, seizures, or sudden severe pain',
  ];

  const nextSteps = isEmergency
    ? [
        'Contact an emergency veterinary clinic immediately and head in safely.',
        'Do not give human medications or force food/water.',
        'Keep your pet calm and warm during transport.',
      ]
    : [
        'Book an appointment slot through PetPulse for a hands-on vet exam.',
        'Ensure fresh water is available and monitor appetite, energy, and bathroom habits.',
        'Note when symptoms started so you can share exact details with the vet.',
      ];

  return {
    urgency,
    summary,
    redFlags,
    nextSteps,
    disclaimer:
      'This guidance is for triage support only and is not a veterinary diagnosis or prescription.',
    usedFallback: true,
  };
}

function applyEmergencyOverride(result, input) {
  const lower = input.symptoms.toLowerCase();
  const hasEmergencySign = EMERGENCY_KEYWORDS.some((kw) => lower.includes(kw));
  const sanitized = {
    ...result,
    summary: String(result.summary || '').trim().slice(0, 1000),
    redFlags: cleanList(result.redFlags),
    nextSteps: cleanList(result.nextSteps),
  };
  if (!hasEmergencySign || sanitized.urgency === 'Emergency') return sanitized;
  const emergency = buildFallbackGuidance(input);
  return {
    ...emergency,
    usedFallback: result.usedFallback,
    safetyOverride: true,
  };
}

/**
 * Assesses pet symptoms for urgency and red flags using Gemini AI with strict non-prescribing guardrails.
 */
export async function assessSymptoms({ species, ageYears, symptoms }) {
  // 1. Optional n8n Webhook integration (when N8N_GUIDANCE_WEBHOOK_URL is configured)
  const n8nUrl = process.env.N8N_GUIDANCE_WEBHOOK_URL;
  if (n8nUrl) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (process.env.N8N_WEBHOOK_SECRET) {
        headers['x-n8n-secret'] = process.env.N8N_WEBHOOK_SECRET;
      }
      const n8nRes = await fetch(n8nUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ species, ageYears, symptoms }),
        signal: AbortSignal.timeout(20000),
      });
      const parsed = await n8nRes.json().catch(() => ({}));
      if (n8nRes.ok && ['Emergency', 'Urgent', 'Routine'].includes(parsed.urgency) && parsed.summary) {
        return applyEmergencyOverride(
          {
            urgency: parsed.urgency,
            summary: parsed.summary,
            redFlags: parsed.redFlags,
            nextSteps: parsed.nextSteps,
            disclaimer:
              'This guidance is for triage support only and is not a veterinary diagnosis or prescription.',
            usedFallback: false,
          },
          { species, ageYears, symptoms }
        );
      }
    } catch (err) {
      console.warn('n8n guidance webhook failed, falling back:', err.message);
    }
  }

  // 2. Direct Gemini API fallback
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_google_ai_studio_api_key') {
    return applyEmergencyOverride(buildFallbackGuidance({ species, ageYears, symptoms }), { species, ageYears, symptoms });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      'You are a veterinary triage assistant helping a pet owner decide urgency.',
      'STRICT SAFETY RULES:',
      '1. NEVER prescribe medications, suggest drug names, or give dosages.',
      '2. NEVER provide a definitive medical diagnosis.',
      '3. Return ONLY valid JSON with keys: urgency ("Emergency" | "Urgent" | "Routine"), summary (string), redFlags (array of 3 short strings), nextSteps (array of 3 short strings).',
      '',
      `Species: ${species}`,
      `Age (years): ${ageYears ?? 'Unknown'}`,
      `Reported Symptoms: ${symptoms}`,
    ].join('\n');

    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: prompt,
        config: { responseMimeType: 'application/json' },
      }),
      20000
    );

    const parsed = JSON.parse(response?.text || '{}');
    if (!['Emergency', 'Urgent', 'Routine'].includes(parsed.urgency) || !parsed.summary) {
      throw new Error('Incomplete AI guidance response');
    }

    return applyEmergencyOverride(
      {
        urgency: parsed.urgency,
        summary: parsed.summary,
        redFlags: parsed.redFlags,
        nextSteps: parsed.nextSteps,
        disclaimer:
          'This guidance is for triage support only and is not a veterinary diagnosis or prescription.',
        usedFallback: false,
      },
      { species, ageYears, symptoms }
    );
  } catch (err) {
    console.warn('Gemini symptom guidance failed, using fallback:', err.message);
    return applyEmergencyOverride(buildFallbackGuidance({ species, ageYears, symptoms }), { species, ageYears, symptoms });
  }
}
