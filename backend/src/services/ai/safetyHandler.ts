// ===========================================
// Safety & Disclaimer Handler
// ===========================================
// Handles medical disclaimers, emergency detection,
// and safety classifications

import { 
  SafetyLevel, 
  SafetyCheckResult, 
  DisclaimerType,
  AgentResponse 
} from './types';
import { logger } from '../../utils/logger';

// ===========================================
// Emergency Keywords & Patterns
// ===========================================

const EMERGENCY_KEYWORDS = [
  // Cardiac
  'heart attack', 'chest pain', 'cardiac arrest', 'heart stopped',
  // Respiratory
  'can\'t breathe', 'cannot breathe', 'choking', 'suffocating',
  // Neurological
  'stroke', 'seizure', 'unconscious', 'fainted', 'paralysis',
  // Trauma
  'severe bleeding', 'heavy bleeding', 'accident', 'fracture',
  // Mental health emergencies
  'suicide', 'suicidal', 'kill myself', 'end my life', 'want to die',
  'self harm', 'self-harm', 'cutting myself',
  // Poisoning
  'overdose', 'poisoning', 'poisoned', 'swallowed poison',
  // Allergic
  'anaphylaxis', 'allergic reaction', 'throat swelling',
  // General
  'emergency', 'dying', 'critical', 'severe pain',
];

const MENTAL_HEALTH_KEYWORDS = [
  'depressed', 'depression', 'anxious', 'anxiety', 'panic attack',
  'stressed', 'stress', 'mental health', 'feeling low', 'hopeless',
  'lonely', 'can\'t sleep', 'insomnia', 'worried', 'nervous',
];

const MEDICATION_KEYWORDS = [
  'medicine', 'medication', 'drug', 'pill', 'tablet', 'dosage',
  'side effect', 'interaction', 'prescription', 'pharmacy',
];

// ===========================================
// Hotline Numbers (India)
// ===========================================

const HOTLINES = {
  emergency: '108',
  mentalHealth: '9152987821', // iCall
  womenHelpline: '181',
  childHelpline: '1098',
  poisonControl: '1800-116-117',
};

// ===========================================
// Disclaimer Templates
// ===========================================

const DISCLAIMERS: Record<DisclaimerType, string> = {
  'general': `
⚕️ **Medical Disclaimer**: This information is for educational purposes only and is not a substitute for professional medical advice, diagnosis, or treatment. Always consult a qualified healthcare provider for personalized guidance.`,

  'medication': `
💊 **Medication Disclaimer**: Drug information provided is general in nature. Always consult your doctor or pharmacist before starting, stopping, or changing any medication. Do not use this information to self-medicate.`,

  'emergency': `
🚨 **Emergency**: If you are experiencing a medical emergency, please call **108** immediately or go to your nearest hospital. Do not delay seeking emergency care.`,

  'mental-health': `
💚 **Mental Health Support**: If you're struggling, you're not alone. Please reach out to a mental health professional. You can also call iCall at **9152987821** for support.`,

  'not-a-doctor': `
🤖 I'm an AI health assistant, not a doctor. My responses are based on general health information and should not replace professional medical consultation. Please consult a healthcare provider for accurate diagnosis and treatment.`,
};

// ===========================================
// Safety Check Functions
// ===========================================

/**
 * Perform safety check on user message
 */
export const checkMessageSafety = (message: string): SafetyCheckResult => {
  const messageLower = message.toLowerCase();
  
  const emergencyKeywordsFound: string[] = [];
  let level: SafetyLevel = 'safe';
  const disclaimers: DisclaimerType[] = [];
  let suggestHotline = false;
  let hotlineNumber: string | undefined;

  // Check for emergency keywords
  for (const keyword of EMERGENCY_KEYWORDS) {
    if (messageLower.includes(keyword)) {
      emergencyKeywordsFound.push(keyword);
    }
  }

  // Determine safety level and disclaimers
  if (emergencyKeywordsFound.length > 0) {
    // Check for mental health emergency
    const isMentalHealthEmergency = emergencyKeywordsFound.some(k => 
      ['suicide', 'suicidal', 'kill myself', 'end my life', 'want to die', 'self harm', 'self-harm'].includes(k)
    );

    if (isMentalHealthEmergency) {
      level = 'emergency';
      disclaimers.push('mental-health', 'emergency');
      suggestHotline = true;
      hotlineNumber = HOTLINES.mentalHealth;
    } else {
      level = 'emergency';
      disclaimers.push('emergency');
      suggestHotline = true;
      hotlineNumber = HOTLINES.emergency;
    }
  } else if (MENTAL_HEALTH_KEYWORDS.some(k => messageLower.includes(k))) {
    level = 'caution';
    disclaimers.push('mental-health', 'general');
  } else if (MEDICATION_KEYWORDS.some(k => messageLower.includes(k))) {
    level = 'caution';
    disclaimers.push('medication');
  } else {
    // Default - general health query
    disclaimers.push('general');
  }

  // Always add AI disclaimer for any medical query
  disclaimers.push('not-a-doctor');

  const result: SafetyCheckResult = {
    level,
    disclaimers: [...new Set(disclaimers)], // Remove duplicates
    emergencyKeywordsFound,
    suggestHotline,
    hotlineNumber,
  };

  if (level === 'emergency') {
    logger.warn(`Emergency keywords detected for message: ${emergencyKeywordsFound.join(', ')}`);
  }

  return result;
};

/**
 * Get disclaimer text for given types
 */
export const getDisclaimerText = (types: DisclaimerType[]): string => {
  return types
    .map(type => DISCLAIMERS[type])
    .filter(Boolean)
    .join('\n');
};

/**
 * Get emergency response (priority response for emergencies)
 */
export const getEmergencyResponse = (
  keywords: string[],
  isMentalHealth: boolean
): string => {
  if (isMentalHealth) {
    return `
🚨 **I'm concerned about what you've shared.**

Please know that you're not alone and help is available.

**Immediate Support:**
- **iCall Mental Health Helpline**: 9152987821 (Monday-Saturday, 8am-10pm)
- **Vandrevala Foundation**: 1860-2662-345 (24/7)
- **NIMHANS Helpline**: 080-46110007

If you're in immediate danger, please call **108** for emergency services or go to your nearest hospital.

💚 Your life matters, and there are people who want to help. Please reach out to someone you trust - a friend, family member, or mental health professional.

🙏 I'm here to listen if you want to talk more.`;
  }

  return `
🚨 **This sounds like a medical emergency.**

**Please take immediate action:**
1. **Call 108** (Emergency Ambulance) right away
2. Go to the **nearest hospital emergency room**
3. If someone is with you, have them call for help

**While waiting for help:**
- Stay calm and try to remain still
- If conscious, sit or lie in a comfortable position
- Loosen any tight clothing
- Do not eat or drink anything

⚕️ Please prioritize getting medical help. I'm an AI and cannot provide emergency medical assistance.

Is someone there who can help you call for emergency services?`;
};

/**
 * Wrap AI response with appropriate disclaimers
 */
export const wrapResponseWithDisclaimer = (
  response: string,
  safetyResult: SafetyCheckResult
): string => {
  const parts: string[] = [];

  // Add emergency response first if needed
  if (safetyResult.level === 'emergency') {
    const isMentalHealth = safetyResult.disclaimers.includes('mental-health');
    parts.push(getEmergencyResponse(safetyResult.emergencyKeywordsFound, isMentalHealth));
    parts.push('\n---\n');
  }

  // Add the AI response
  parts.push(response);

  // Add relevant disclaimer at the end (but not emergency again)
  const nonEmergencyDisclaimers = safetyResult.disclaimers.filter(
    d => d !== 'emergency' && d !== 'mental-health'
  );
  
  if (nonEmergencyDisclaimers.length > 0) {
    parts.push('\n' + getDisclaimerText(['not-a-doctor']));
  }

  return parts.join('\n');
};

/**
 * Create safety-wrapped agent response
 */
export const createSafeAgentResponse = (
  content: string,
  agentType: string,
  safetyResult: SafetyCheckResult
): Partial<AgentResponse> => {
  return {
    content: wrapResponseWithDisclaimer(content, safetyResult),
    requiresDisclaimer: true,
    isEmergency: safetyResult.level === 'emergency',
    suggestDoctorConsult: safetyResult.level !== 'safe',
    structuredData: {
      warnings: safetyResult.emergencyKeywordsFound.length > 0 
        ? [`Emergency keywords detected: ${safetyResult.emergencyKeywordsFound.join(', ')}`]
        : undefined,
    },
  };
};

// ===========================================
// Export Hotlines for Direct Use
// ===========================================

export { HOTLINES };
