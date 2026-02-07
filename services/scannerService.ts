// ===========================================
// Document Scanner Service
// ===========================================
// Uses Gemini Vision API to extract text from medical documents
// Saves to Firebase Cloud Storage and Firestore

import { GoogleGenAI } from "@google/genai";
import { 
  ScannedDocument, 
  ExtractedMedicine, 
  ExtractedLabResult, 
  addScannedDocument 
} from './cloudDocumentStore';

const apiKey = import.meta.env.GEMINI_API_KEY || import.meta.env.VITE_GEMINI_API_KEY || '';
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

interface ScanResult {
  success: boolean;
  document?: ScannedDocument;
  error?: string;
}

// Analyze image with Gemini Vision
export const scanDocument = async (imageBase64: string): Promise<ScanResult> => {
  if (!ai) {
    return { success: false, error: 'AI service not configured. Please check API key.' };
  }

  try {
    // Remove data URL prefix if present
    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    
    const prompt = `You are a medical document analyzer. Analyze this image and extract ALL information.

IMPORTANT: Respond ONLY with valid JSON, no markdown, no code blocks.

Determine the document type and extract relevant information:

1. If it's a MEDICINE PACK/BOTTLE:
   - Extract medicine name, generic name, dosage, manufacturer
   - Identify usage instructions if visible

2. If it's a PRESCRIPTION:
   - Extract all medicines prescribed with dosages and frequencies
   - Extract doctor's name and date if visible

3. If it's a LAB REPORT:
   - Extract all test names, values, units, and normal ranges
   - Mark if values are normal, high, or low

4. If it's any other MEDICAL DOCUMENT:
   - Extract key information like diagnoses, recommendations, dates

Response format (JSON only):
{
  "type": "prescription" | "report" | "medicine" | "other",
  "title": "Brief title for this document",
  "summary": "2-3 sentence summary of the document content",
  "extractedText": "Full text visible in the image",
  "medicines": [
    {
      "name": "Medicine Name",
      "genericName": "Generic Name if visible",
      "dosage": "e.g., 500mg",
      "frequency": "e.g., Twice daily",
      "duration": "e.g., 7 days",
      "instructions": "e.g., Take after food"
    }
  ],
  "labResults": [
    {
      "testName": "Test Name",
      "value": "123",
      "unit": "mg/dL",
      "normalRange": "70-100",
      "status": "normal" | "high" | "low"
    }
  ],
  "doctorName": "If visible",
  "date": "If visible"
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: base64Data,
              },
            },
          ],
        },
      ],
    });

    const responseText = response.text || '';
    
    // Try to parse JSON from response
    let parsed: any;
    try {
      // Remove potential markdown code blocks
      const cleanedResponse = responseText
        .replace(/```json\n?/g, '')
        .replace(/```\n?/g, '')
        .trim();
      parsed = JSON.parse(cleanedResponse);
    } catch (parseError) {
      console.error('Failed to parse AI response:', responseText);
      // Create a basic document from the raw text
      parsed = {
        type: 'other',
        title: 'Scanned Document',
        summary: responseText.slice(0, 200),
        extractedText: responseText,
        medicines: [],
        labResults: [],
      };
    }

    // Save to document store (uploads to Firebase Cloud Storage + Firestore)
    const document = await addScannedDocument({
      type: parsed.type || 'other',
      title: parsed.title || 'Scanned Document',
      extractedText: parsed.extractedText || responseText,
      summary: parsed.summary || 'Document scanned successfully',
      imageData: imageBase64,
      medicines: parsed.medicines || [],
      labResults: parsed.labResults || [],
    });

    return { success: true, document };
  } catch (error) {
    console.error('Scan error:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Failed to analyze document' 
    };
  }
};

// Quick scan for medicine name only
export const quickScanMedicine = async (imageBase64: string): Promise<{
  success: boolean;
  medicine?: ExtractedMedicine;
  safetyInfo?: string;
  error?: string;
}> => {
  if (!ai) {
    return { success: false, error: 'AI service not configured' };
  }

  try {
    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    
    const prompt = `Look at this medicine pack/bottle image and provide information.

Respond ONLY with valid JSON:
{
  "name": "Medicine Name",
  "genericName": "Generic/Salt Name",
  "dosage": "Strength/Dosage",
  "manufacturer": "Company Name",
  "usage": "What it's used for",
  "sideEffects": ["Common side effect 1", "Side effect 2"],
  "warnings": ["Important warning 1"],
  "safetyInfo": "Brief safety information for a patient"
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: base64Data,
              },
            },
          ],
        },
      ],
    });

    const responseText = response.text || '';
    const cleanedResponse = responseText
      .replace(/```json\n?/g, '')
      .replace(/```\n?/g, '')
      .trim();
    
    const parsed = JSON.parse(cleanedResponse);
    
    // Also save to document store
    addScannedDocument({
      type: 'medicine',
      title: parsed.name || 'Unknown Medicine',
      extractedText: JSON.stringify(parsed, null, 2),
      summary: `${parsed.name} (${parsed.genericName || 'N/A'}) - ${parsed.usage || 'General medicine'}`,
      imageData: imageBase64,
      medicines: [{
        name: parsed.name,
        genericName: parsed.genericName,
        dosage: parsed.dosage,
        instructions: parsed.usage,
      }],
    });

    return {
      success: true,
      medicine: {
        name: parsed.name,
        genericName: parsed.genericName,
        dosage: parsed.dosage,
        instructions: parsed.usage,
      },
      safetyInfo: parsed.safetyInfo,
    };
  } catch (error) {
    console.error('Quick scan error:', error);
    return { success: false, error: 'Failed to recognize medicine' };
  }
};
