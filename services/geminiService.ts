import { GoogleGenAI, Chat, GenerateContentResponse } from "@google/genai";
import { getDocumentsContextForAI } from './cloudDocumentStore';

// Vite uses import.meta.env, not process.env
const apiKey = import.meta.env.GEMINI_API_KEY || import.meta.env.VITE_GEMINI_API_KEY || '';

if (!apiKey) {
  console.warn('⚠️ Gemini API key not found. Set GEMINI_API_KEY in .env file.');
}

// Safely initialize the client only if key exists
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

export const createChatSession = (): Chat | null => {
  if (!ai) {
    console.error('Gemini AI client not initialized - missing API key');
    return null;
  }
  
  // Get scanned documents context
  const documentsContext = getDocumentsContextForAI();
  
  const systemInstruction = `You are Sanjeevani, a warm, patient, and knowledgeable Indian health assistant designed for elderly users. 
Your tone should be respectful (using "Ji" occasionally for respect), simple, and reassuring.
Provide health tips, explain medicines simply, and guide on first aid.

CRITICAL DISCLAIMER: Always remind the user that you are an AI and they should consult a real doctor for serious issues.
Keep responses concise and easy to read on a mobile screen.

IMPORTANT: The user may have scanned medical documents (prescriptions, reports, medicine packs). 
You have access to this data and should use it to:
1. Answer questions about their scanned medicines and reports
2. Remind them about prescribed dosages
3. Explain their lab results in simple terms
4. Warn about any potential drug interactions if multiple medicines are scanned
${documentsContext}

When the user asks about "my medicines", "my prescription", "my report", or "what I scanned", 
refer to the scanned documents above to provide accurate, personalized information.`;

  return ai.chats.create({
    model: 'gemini-2.0-flash',
    config: {
      systemInstruction,
    },
  });
};

// Create a fresh session with updated document context
export const refreshChatSession = (): Chat | null => {
  return createChatSession();
};

export const sendMessageToGemini = async (chat: Chat | null, message: string): Promise<string> => {
  if (!chat) {
    return "I'm sorry, the AI service is not configured properly. Please check the API key configuration.";
  }
  
  try {
    const response: GenerateContentResponse = await chat.sendMessage({ message });
    return response.text || "I apologize, I couldn't understand that properly. Could you say it again?";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "I am having trouble connecting to the internet. Please check your connection.";
  }
};