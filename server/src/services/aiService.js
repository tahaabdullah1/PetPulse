import { GoogleGenAI } from '@google/genai';

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('AI request timed out')), ms)),
  ]);
}

/**
 * Builds a clean, structured fallback summary when Gemini API is unavailable or unconfigured.
 */
function buildFallbackSummary({ petName, clinicalNotes, medications, preventiveCare }) {
  const lines = [`Home-Care Summary for ${petName}:`, '', `Visit Notes: ${clinicalNotes}`];

  if (medications?.length > 0) {
    lines.push('', 'Medications (follow vet instructions exactly):');
    for (const med of medications) {
      lines.push(`- ${med.name}${med.instructions ? `: ${med.instructions}` : ''}`);
    }
  }

  if (preventiveCare?.length > 0) {
    lines.push('', 'Upcoming Preventive Care:');
    for (const item of preventiveCare) {
      const due = new Date(item.nextDueDate).toLocaleDateString();
      lines.push(`- ${item.itemName} (Next due: ${due})`);
    }
  }

  lines.push('', 'If you notice any worsening symptoms, please contact the clinic directly.');
  return lines.join('\n');
}

/**
 * Generates a plain-language home-care draft using Gemini API with strict no-prescribing guardrails.
 * Falls back gracefully to a structured template if Gemini fails or no key is configured.
 */
export async function generateVisitSummary({ petName, species, clinicalNotes, medications, preventiveCare }) {
  // 1. Optional n8n Webhook integration (when N8N_SUMMARY_WEBHOOK_URL is configured)
  const n8nUrl = process.env.N8N_SUMMARY_WEBHOOK_URL;
  if (n8nUrl) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (process.env.N8N_WEBHOOK_SECRET) {
        headers['x-n8n-secret'] = process.env.N8N_WEBHOOK_SECRET;
      }
      const n8nRes = await fetch(n8nUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ petName, species, clinicalNotes, medications, preventiveCare }),
        signal: AbortSignal.timeout(30000),
      });
      const n8nData = await n8nRes.json().catch(() => ({}));
      const n8nText = String(n8nData.summary || n8nData.text || n8nData.output || '').trim().slice(0, 8000);
      if (n8nRes.ok && n8nText) {
        return { summary: n8nText, usedFallback: false };
      }
    } catch (err) {
      console.warn('n8n summary webhook failed, falling back:', err.message);
    }
  }

  // 2. Direct Gemini API fallback
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_google_ai_studio_api_key') {
    return {
      summary: buildFallbackSummary({ petName, clinicalNotes, medications, preventiveCare }),
      usedFallback: true,
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      'You are a veterinary clinic assistant writing a warm, plain-language home-care summary for a pet owner.',
      'STRICT SAFETY RULES:',
      '1. NEVER prescribe new medications, suggest drug names not listed below, or invent/alter medication dosages.',
      '2. NEVER diagnose new conditions.',
      '3. Only translate the vet notes and listed instructions into clear, friendly, easy-to-follow home care.',
      '',
      `Pet: ${petName} (${species})`,
      `Vet Clinical Notes: ${clinicalNotes}`,
      `Medications: ${JSON.stringify(medications || [])}`,
      `Preventive Care: ${JSON.stringify(
        (preventiveCare || []).map((p) => ({ item: p.itemName, nextDueDate: p.nextDueDate }))
      )}`,
      '',
      'Write a concise summary (3-5 short paragraphs or bullet points) for the pet owner.',
    ].join('\n');

    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: prompt,
      }),
      30000
    );

    const text = response?.text?.trim().slice(0, 8000);
    if (!text) {
      throw new Error('Empty response from Gemini');
    }

    return { summary: text, usedFallback: false };
  } catch (err) {
    console.warn('Gemini API failed, using fallback template:', err.message);
    return {
      summary: buildFallbackSummary({ petName, clinicalNotes, medications, preventiveCare }),
      usedFallback: true,
    };
  }
}
