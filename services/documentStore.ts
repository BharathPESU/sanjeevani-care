// ===========================================
// Scanned Documents Store
// ===========================================
// Stores scanned documents in localStorage and memory for AI access

export interface ScannedDocument {
  id: string;
  type: 'prescription' | 'report' | 'medicine' | 'other';
  title: string;
  extractedText: string;
  summary: string;
  imageData?: string; // base64
  medicines?: ExtractedMedicine[];
  labResults?: ExtractedLabResult[];
  scannedAt: Date;
}

export interface ExtractedMedicine {
  name: string;
  genericName?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
}

export interface ExtractedLabResult {
  testName: string;
  value: string;
  unit?: string;
  normalRange?: string;
  status?: 'normal' | 'high' | 'low';
}

const STORAGE_KEY = 'sanjeevani_scanned_documents';

// In-memory cache for quick access
let documentsCache: ScannedDocument[] = [];

// Load from localStorage
export const loadDocuments = (): ScannedDocument[] => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      documentsCache = JSON.parse(stored).map((doc: any) => ({
        ...doc,
        scannedAt: new Date(doc.scannedAt),
      }));
    }
  } catch (error) {
    console.error('Failed to load scanned documents:', error);
    documentsCache = [];
  }
  return documentsCache;
};

// Save to localStorage
const saveDocuments = (): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(documentsCache));
  } catch (error) {
    console.error('Failed to save scanned documents:', error);
  }
};

// Add a new scanned document
export const addScannedDocument = (doc: Omit<ScannedDocument, 'id' | 'scannedAt'>): ScannedDocument => {
  const newDoc: ScannedDocument = {
    ...doc,
    id: `scan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    scannedAt: new Date(),
  };
  
  documentsCache.unshift(newDoc); // Add to beginning
  saveDocuments();
  
  return newDoc;
};

// Get all documents
export const getScannedDocuments = (): ScannedDocument[] => {
  if (documentsCache.length === 0) {
    loadDocuments();
  }
  return documentsCache;
};

// Get document by ID
export const getDocumentById = (id: string): ScannedDocument | undefined => {
  return documentsCache.find(doc => doc.id === id);
};

// Delete document
export const deleteDocument = (id: string): void => {
  documentsCache = documentsCache.filter(doc => doc.id !== id);
  saveDocuments();
};

// Clear all documents
export const clearAllDocuments = (): void => {
  documentsCache = [];
  saveDocuments();
};

// Get context string for AI assistant
export const getDocumentsContextForAI = (): string => {
  const docs = getScannedDocuments();
  
  if (docs.length === 0) {
    return '';
  }
  
  let context = '\n\n--- USER\'S SCANNED MEDICAL DOCUMENTS ---\n';
  
  docs.slice(0, 10).forEach((doc, index) => { // Limit to last 10 docs
    context += `\n[Document ${index + 1}: ${doc.type.toUpperCase()} - "${doc.title}" scanned on ${doc.scannedAt.toLocaleDateString()}]\n`;
    context += doc.summary + '\n';
    
    if (doc.medicines && doc.medicines.length > 0) {
      context += 'Medicines:\n';
      doc.medicines.forEach(med => {
        context += `- ${med.name}${med.dosage ? ` (${med.dosage})` : ''}${med.frequency ? ` - ${med.frequency}` : ''}\n`;
      });
    }
    
    if (doc.labResults && doc.labResults.length > 0) {
      context += 'Lab Results:\n';
      doc.labResults.forEach(result => {
        context += `- ${result.testName}: ${result.value}${result.unit ? ` ${result.unit}` : ''}${result.status ? ` (${result.status})` : ''}\n`;
      });
    }
  });
  
  context += '\n--- END OF SCANNED DOCUMENTS ---\n';
  
  return context;
};

// Get recent medicines from scans
export const getRecentMedicinesFromScans = (): ExtractedMedicine[] => {
  const docs = getScannedDocuments();
  const medicines: ExtractedMedicine[] = [];
  
  docs.forEach(doc => {
    if (doc.medicines) {
      medicines.push(...doc.medicines);
    }
  });
  
  return medicines;
};

// Initialize on load
loadDocuments();
