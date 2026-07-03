// DUMMY STAND-IN FOR AN LLM CALL.
// This intentionally does NOT call any external AI API. It uses simple
// keyword rules so the rest of the app (routes, frontend) can keep working
// against the exact same response shape a real LLM integration would return:
//   { urgencyLevel, chiefComplaint, suggestedQuestions[3], analyzedAt }
//
// Swap the body of buildSummary() for a real LLM call later without
// touching any route or frontend code — the function signature stays put.

const HIGH_URGENCY_KEYWORDS = [
  'chest pain',
  'difficulty breathing',
  'shortness of breath',
  "can't breathe",
  'cannot breathe',
  'severe bleeding',
  'heavy bleeding',
  'unconscious',
  'unresponsive',
  'stroke',
  'seizure',
  'suicidal',
  'severe pain',
]

const MEDIUM_URGENCY_KEYWORDS = [
  'fever',
  'vomiting',
  'persistent',
  'infection',
  'dehydrat',
  'high temperature',
  'worsening',
  'dizziness',
  'rash spreading',
]

function detectUrgency(text) {
  const lower = text.toLowerCase()

  if (HIGH_URGENCY_KEYWORDS.some((keyword) => lower.includes(keyword))) {
    return 'High'
  }

  if (MEDIUM_URGENCY_KEYWORDS.some((keyword) => lower.includes(keyword))) {
    return 'Medium'
  }

  return 'Low'
}

function buildChiefComplaint(text) {
  const firstSentence = text.split(/[.!?\n]/)[0].trim()
  const candidate = firstSentence || text
  return candidate.length > 160 ? `${candidate.slice(0, 157)}...` : candidate
}

function buildSuggestedQuestions() {
  // Generic but clinically reasonable triage questions. A real LLM
  // integration would tailor these to the specific symptoms described.
  return [
    'How long have you been experiencing these symptoms?',
    'Have the symptoms been getting better, worse, or staying about the same?',
    'Is there anything that makes the symptoms better or worse?',
  ]
}

export async function generateSymptomSummary(symptoms) {
  const cleanSymptoms = String(symptoms || '').trim()

  if (!cleanSymptoms) {
    throw new Error('Symptoms are required')
  }

  return {
    urgencyLevel: detectUrgency(cleanSymptoms),
    chiefComplaint: buildChiefComplaint(cleanSymptoms),
    suggestedQuestions: buildSuggestedQuestions(cleanSymptoms),
    analyzedAt: new Date().toISOString(),
  }
}