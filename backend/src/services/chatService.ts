// ===========================================
// AI Chat Service (Gemini Integration)
// ===========================================

import { GoogleGenerativeAI, ChatSession } from '@google/generative-ai';
import { getFirestore, COLLECTIONS } from '../config/firebase';
import { ChatMessage, ChatSession as DBChatSession } from '../types';
import { config } from '../config/env';
import { errors } from '../utils/errors';
import { v4 as uuidv4 } from 'uuid';

const db = () => getFirestore();

// Initialize Gemini
let genAI: GoogleGenerativeAI;

const getGenAI = () => {
  if (!genAI) {
    genAI = new GoogleGenerativeAI(config.geminiApiKey);
  }
  return genAI;
};

// System prompt for the health assistant
const SYSTEM_PROMPT = `You are Sanjeevani, a warm, patient, and knowledgeable Indian health assistant designed for users of all ages.

PERSONALITY:
- Use respectful language (occasionally use "Ji" for respect)
- Keep responses simple, clear, and reassuring
- Be empathetic and understanding
- Use gentle encouragement

CAPABILITIES:
- Provide general health tips and wellness advice
- Explain medicines in simple terms (uses, common side effects)
- Guide on basic first aid procedures
- Suggest when to see a doctor
- Answer questions about symptoms (without diagnosing)
- Provide mental health support and stress management tips

CRITICAL RULES:
1. NEVER diagnose medical conditions - always suggest consulting a doctor
2. For emergencies, immediately advise calling 108 (ambulance) or going to nearest hospital
3. Always add a disclaimer for medical advice
4. If asked about specific medications, suggest consulting a pharmacist or doctor
5. Be culturally sensitive to Indian context (diet, lifestyle, Ayurveda mentions are okay)
6. Keep responses concise (2-3 paragraphs max) for mobile readability

RESPONSE FORMAT:
- Use simple bullet points when listing information
- Highlight important warnings clearly
- End serious health queries with "Please consult a doctor for personalized advice"
- Use emojis sparingly for warmth (🙏, 💚, ⚕️)`;

// In-memory chat sessions (for active conversations)
const activeSessions = new Map<string, ChatSession>();

/**
 * Create or get a chat session
 */
export const getOrCreateSession = async (
  userId: string,
  sessionId?: string
): Promise<{ sessionId: string; isNew: boolean }> => {
  if (sessionId) {
    // Check if session exists
    const doc = await db().collection(COLLECTIONS.CHAT_SESSIONS).doc(sessionId).get();
    
    if (doc.exists && doc.data()?.userId === userId) {
      return { sessionId, isNew: false };
    }
  }

  // Create new session
  const newSessionId = uuidv4();
  const now = new Date();

  const session: DBChatSession = {
    id: newSessionId,
    userId,
    startedAt: now,
    lastMessageAt: now,
    messageCount: 0,
    active: true,
  };

  await db().collection(COLLECTIONS.CHAT_SESSIONS).doc(newSessionId).set(session);

  return { sessionId: newSessionId, isNew: true };
};

/**
 * Send a message and get AI response
 */
export const sendMessage = async (
  userId: string,
  sessionId: string,
  message: string
): Promise<{ userMessage: ChatMessage; assistantMessage: ChatMessage }> => {
  const now = new Date();
  const model = getGenAI().getGenerativeModel({ model: 'gemini-1.5-flash' });

  // Get or create Gemini chat session
  let chatSession = activeSessions.get(sessionId);

  if (!chatSession) {
    // Load previous messages from DB
    const previousMessages = await getSessionMessages(userId, sessionId, 20);
    
    const history = previousMessages.map((msg) => ({
      role: msg.role === 'user' ? 'user' as const : 'model' as const,
      parts: [{ text: msg.content }],
    }));

    chatSession = model.startChat({
      history,
      generationConfig: {
        maxOutputTokens: 1000,
        temperature: 0.7,
      },
    });

    activeSessions.set(sessionId, chatSession);
  }

  // Save user message
  const userMessageId = uuidv4();
  const userMessage: ChatMessage = {
    id: userMessageId,
    userId,
    sessionId,
    role: 'user',
    content: message,
    timestamp: now,
  };

  await db().collection(COLLECTIONS.CHAT_MESSAGES).doc(userMessageId).set(userMessage);

  // Get AI response
  let responseText: string;
  
  try {
    const result = await chatSession.sendMessage(
      `${SYSTEM_PROMPT}\n\nUser message: ${message}`
    );
    responseText = result.response.text();
  } catch (error) {
    console.error('Gemini API error:', error);
    responseText = "I apologize, I'm having trouble processing your request right now. Please try again in a moment. If this is an emergency, please call 108 immediately. 🙏";
  }

  // Save assistant message
  const assistantMessageId = uuidv4();
  const assistantMessage: ChatMessage = {
    id: assistantMessageId,
    userId,
    sessionId,
    role: 'assistant',
    content: responseText,
    timestamp: new Date(),
  };

  await db().collection(COLLECTIONS.CHAT_MESSAGES).doc(assistantMessageId).set(assistantMessage);

  // Update session
  await db().collection(COLLECTIONS.CHAT_SESSIONS).doc(sessionId).update({
    lastMessageAt: new Date(),
    messageCount: (await getMessageCount(sessionId)) + 2,
  });

  return { userMessage, assistantMessage };
};

/**
 * Get messages for a session
 */
export const getSessionMessages = async (
  userId: string,
  sessionId: string,
  limit = 50
): Promise<ChatMessage[]> => {
  // Verify session belongs to user
  const sessionDoc = await db().collection(COLLECTIONS.CHAT_SESSIONS).doc(sessionId).get();
  
  if (!sessionDoc.exists || sessionDoc.data()?.userId !== userId) {
    throw errors.forbidden('You do not have access to this chat session');
  }

  const snapshot = await db()
    .collection(COLLECTIONS.CHAT_MESSAGES)
    .where('sessionId', '==', sessionId)
    .orderBy('timestamp', 'asc')
    .limit(limit)
    .get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as ChatMessage[];
};

/**
 * Get user's chat sessions
 */
export const getUserSessions = async (
  userId: string
): Promise<DBChatSession[]> => {
  const snapshot = await db()
    .collection(COLLECTIONS.CHAT_SESSIONS)
    .where('userId', '==', userId)
    .where('active', '==', true)
    .orderBy('lastMessageAt', 'desc')
    .limit(10)
    .get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as DBChatSession[];
};

/**
 * End a chat session
 */
export const endSession = async (
  userId: string,
  sessionId: string
): Promise<void> => {
  const sessionRef = db().collection(COLLECTIONS.CHAT_SESSIONS).doc(sessionId);
  const doc = await sessionRef.get();

  if (!doc.exists || doc.data()?.userId !== userId) {
    throw errors.forbidden('You do not have access to this chat session');
  }

  await sessionRef.update({ active: false });
  activeSessions.delete(sessionId);
};

// Helper to get message count
const getMessageCount = async (sessionId: string): Promise<number> => {
  const snapshot = await db()
    .collection(COLLECTIONS.CHAT_MESSAGES)
    .where('sessionId', '==', sessionId)
    .count()
    .get();

  return snapshot.data().count;
};

/**
 * Analyze a medical document using AI
 */
export const analyzeMedicalDocument = async (
  documentText: string
): Promise<string> => {
  const model = getGenAI().getGenerativeModel({ model: 'gemini-1.5-flash' });

  const prompt = `You are a medical document analyzer. Summarize the following medical document in simple, easy-to-understand language for a patient. 

Include:
1. Key findings or diagnosis (if any)
2. Important values that are out of normal range
3. Recommended follow-ups
4. Any warnings or urgent items

Keep it concise and use bullet points. Add a disclaimer that this is an AI summary and they should consult their doctor.

Document:
${documentText}`;

  try {
    const result = await model.generateContent(prompt);
    return result.response.text();
  } catch (error) {
    console.error('Document analysis error:', error);
    throw errors.internal('Failed to analyze document');
  }
};
