// ===========================================
// Cloud Document Store Service
// ===========================================
// Stores scanned documents in Firebase Cloud Storage and Firestore
// Syncs with local cache for offline access

import { 
  getStorage, 
  ref, 
  uploadString, 
  getDownloadURL,
  deleteObject,
  listAll
} from 'firebase/storage';
import { 
  getFirestore, 
  collection, 
  doc as firestoreDoc, 
  getDoc,
  getDocs,
  setDoc, 
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

// ===========================================
// Types
// ===========================================

export interface ScannedDocument {
  id: string;
  userId: string;
  type: 'prescription' | 'report' | 'medicine' | 'other';
  title: string;
  extractedText: string;
  summary: string;
  imageUrl?: string; // Cloud Storage URL
  imageData?: string; // base64 for offline cache
  medicines?: ExtractedMedicine[];
  labResults?: ExtractedLabResult[];
  scannedAt: Date;
  uploadedAt?: Date;
  synced: boolean;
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

// ===========================================
// Constants
// ===========================================

const LOCAL_STORAGE_KEY = 'sanjeevani_cloud_documents';
const FIRESTORE_COLLECTION = 'scanned_documents';

// ===========================================
// Local Cache
// ===========================================

let documentsCache: ScannedDocument[] = [];

// Load from localStorage (for offline access)
const loadFromLocalCache = (): ScannedDocument[] => {
  try {
    const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (stored) {
      documentsCache = JSON.parse(stored).map((doc: any) => ({
        ...doc,
        scannedAt: new Date(doc.scannedAt),
        uploadedAt: doc.uploadedAt ? new Date(doc.uploadedAt) : undefined,
      }));
    }
  } catch (error) {
    console.error('Failed to load from local cache:', error);
    documentsCache = [];
  }
  return documentsCache;
};

// Save to localStorage
const saveToLocalCache = (): void => {
  try {
    // Don't store imageData in localStorage to save space
    const docsForStorage = documentsCache.map(doc => ({
      ...doc,
      imageData: undefined, // Remove large base64 data
    }));
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(docsForStorage));
  } catch (error) {
    console.error('Failed to save to local cache:', error);
  }
};

// ===========================================
// Firebase Helpers
// ===========================================

const getFirebaseServices = () => {
  const auth = getAuth();
  const storage = getStorage();
  const db = getFirestore();
  const user = auth.currentUser;
  
  return { auth, storage, db, user };
};

// ===========================================
// Cloud Storage Functions
// ===========================================

/**
 * Upload document image to Firebase Cloud Storage
 */
export const uploadDocumentImage = async (
  documentId: string, 
  imageBase64: string
): Promise<string | null> => {
  try {
    const { storage, user } = getFirebaseServices();
    if (!user) {
      console.error('No authenticated user');
      return null;
    }

    // Remove data URL prefix if present
    const base64Data = imageBase64.includes(',') 
      ? imageBase64.split(',')[1] 
      : imageBase64;

    // Create storage reference: scans/{userId}/{documentId}.jpg
    const storageRef = ref(storage, `scans/${user.uid}/${documentId}.jpg`);

    // Upload base64 string
    await uploadString(storageRef, base64Data, 'base64', {
      contentType: 'image/jpeg',
    });

    // Get download URL
    const downloadURL = await getDownloadURL(storageRef);
    console.log('Document image uploaded:', downloadURL);
    
    return downloadURL;
  } catch (error) {
    console.error('Error uploading document image:', error);
    return null;
  }
};

/**
 * Delete document image from Cloud Storage
 */
export const deleteDocumentImage = async (documentId: string): Promise<boolean> => {
  try {
    const { storage, user } = getFirebaseServices();
    if (!user) return false;

    const storageRef = ref(storage, `scans/${user.uid}/${documentId}.jpg`);
    await deleteObject(storageRef);
    
    return true;
  } catch (error) {
    console.error('Error deleting document image:', error);
    return false;
  }
};

// ===========================================
// Firestore Functions
// ===========================================

/**
 * Save document metadata to Firestore
 */
export const saveDocumentToFirestore = async (
  document: ScannedDocument
): Promise<boolean> => {
  try {
    const { db, user } = getFirebaseServices();
    if (!user) {
      console.error('No authenticated user');
      return false;
    }

    const docRef = firestoreDoc(db, FIRESTORE_COLLECTION, document.id);
    
    await setDoc(docRef, {
      userId: user.uid,
      type: document.type,
      title: document.title,
      extractedText: document.extractedText,
      summary: document.summary,
      imageUrl: document.imageUrl || null,
      medicines: document.medicines || [],
      labResults: document.labResults || [],
      scannedAt: Timestamp.fromDate(document.scannedAt),
      uploadedAt: serverTimestamp(),
      synced: true,
    });

    console.log('Document saved to Firestore:', document.id);
    return true;
  } catch (error) {
    console.error('Error saving document to Firestore:', error);
    return false;
  }
};

/**
 * Get all documents from Firestore for current user
 */
export const getDocumentsFromFirestore = async (): Promise<ScannedDocument[]> => {
  try {
    const { db, user } = getFirebaseServices();
    if (!user) {
      console.error('No authenticated user');
      return [];
    }

    const q = query(
      collection(db, FIRESTORE_COLLECTION),
      where('userId', '==', user.uid),
      orderBy('scannedAt', 'desc')
    );

    const querySnapshot = await getDocs(q);
    const documents: ScannedDocument[] = [];

    querySnapshot.forEach((docSnap) => {
      const data = docSnap.data();
      documents.push({
        id: docSnap.id,
        userId: data.userId,
        type: data.type,
        title: data.title,
        extractedText: data.extractedText,
        summary: data.summary,
        imageUrl: data.imageUrl,
        medicines: data.medicines || [],
        labResults: data.labResults || [],
        scannedAt: data.scannedAt?.toDate() || new Date(),
        uploadedAt: data.uploadedAt?.toDate(),
        synced: true,
      });
    });

    return documents;
  } catch (error) {
    console.error('Error getting documents from Firestore:', error);
    return [];
  }
};

/**
 * Delete document from Firestore
 */
export const deleteDocumentFromFirestore = async (documentId: string): Promise<boolean> => {
  try {
    const { db, user } = getFirebaseServices();
    if (!user) return false;

    await deleteDoc(firestoreDoc(db, FIRESTORE_COLLECTION, documentId));
    return true;
  } catch (error) {
    console.error('Error deleting document from Firestore:', error);
    return false;
  }
};

// ===========================================
// Main Document Functions
// ===========================================

/**
 * Add a new scanned document (uploads to cloud and saves locally)
 */
export const addScannedDocument = async (
  docData: Omit<ScannedDocument, 'id' | 'userId' | 'scannedAt' | 'synced'>
): Promise<ScannedDocument | null> => {
  try {
    const { user } = getFirebaseServices();
    
    // Generate unique ID
    const documentId = `scan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const newDoc: ScannedDocument = {
      ...docData,
      id: documentId,
      userId: user?.uid || 'offline',
      scannedAt: new Date(),
      synced: false,
    };

    // Add to local cache immediately
    documentsCache.unshift(newDoc);
    saveToLocalCache();

    // If user is authenticated, upload to cloud
    if (user) {
      try {
        // Upload image to Cloud Storage
        let imageUrl: string | null = null;
        if (docData.imageData) {
          imageUrl = await uploadDocumentImage(documentId, docData.imageData);
        }

        // Update document with cloud URL
        newDoc.imageUrl = imageUrl || undefined;
        
        // Save metadata to Firestore
        const { db } = getFirebaseServices();
        const docRef = firestoreDoc(db, FIRESTORE_COLLECTION, documentId);
        
        await setDoc(docRef, {
          userId: user.uid,
          type: newDoc.type,
          title: newDoc.title,
          extractedText: newDoc.extractedText,
          summary: newDoc.summary,
          imageUrl: imageUrl,
          medicines: newDoc.medicines || [],
          labResults: newDoc.labResults || [],
          scannedAt: Timestamp.fromDate(newDoc.scannedAt),
          uploadedAt: serverTimestamp(),
        });

        newDoc.synced = true;
        newDoc.uploadedAt = new Date();
        
        // Update cache
        const index = documentsCache.findIndex(d => d.id === documentId);
        if (index >= 0) {
          documentsCache[index] = newDoc;
        }
        saveToLocalCache();
        
        console.log('✅ Document uploaded to cloud:', documentId);
      } catch (uploadError) {
        console.error('Cloud upload failed, saved locally:', uploadError);
        // Document is still saved locally
      }
    }

    return newDoc;
  } catch (error) {
    console.error('Error adding scanned document:', error);
    return null;
  }
};

/**
 * Get all documents (from cloud with local fallback)
 */
export const getScannedDocuments = async (forceRefresh = false): Promise<ScannedDocument[]> => {
  const { user } = getFirebaseServices();
  
  // If user is authenticated and we need fresh data
  if (user && (forceRefresh || documentsCache.length === 0)) {
    try {
      const cloudDocs = await getDocumentsFromFirestore();
      documentsCache = cloudDocs;
      saveToLocalCache();
      return documentsCache;
    } catch (error) {
      console.error('Failed to fetch from cloud, using cache:', error);
    }
  }
  
  // Return cached documents
  if (documentsCache.length === 0) {
    loadFromLocalCache();
  }
  
  return documentsCache;
};

/**
 * Get documents synchronously (from cache only, for AI context)
 */
export const getScannedDocumentsSync = (): ScannedDocument[] => {
  if (documentsCache.length === 0) {
    loadFromLocalCache();
  }
  return documentsCache;
};

/**
 * Get document by ID
 */
export const getDocumentById = async (id: string): Promise<ScannedDocument | null> => {
  // Check cache first
  const cached = documentsCache.find(d => d.id === id);
  if (cached) return cached;

  // Try to fetch from Firestore
  try {
    const { db, user } = getFirebaseServices();
    if (!user) return null;

    const docRef = firestoreDoc(db, FIRESTORE_COLLECTION, id);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        userId: data.userId,
        type: data.type,
        title: data.title,
        extractedText: data.extractedText,
        summary: data.summary,
        imageUrl: data.imageUrl,
        medicines: data.medicines || [],
        labResults: data.labResults || [],
        scannedAt: data.scannedAt?.toDate() || new Date(),
        uploadedAt: data.uploadedAt?.toDate(),
        synced: true,
      };
    }
  } catch (error) {
    console.error('Error fetching document:', error);
  }

  return null;
};

/**
 * Delete a document (from both cloud and local)
 */
export const deleteDocument = async (id: string): Promise<boolean> => {
  try {
    const { user } = getFirebaseServices();
    
    // Remove from local cache
    documentsCache = documentsCache.filter(doc => doc.id !== id);
    saveToLocalCache();

    // If authenticated, delete from cloud
    if (user) {
      await Promise.all([
        deleteDocumentImage(id),
        deleteDocumentFromFirestore(id),
      ]);
    }

    console.log('Document deleted:', id);
    return true;
  } catch (error) {
    console.error('Error deleting document:', error);
    return false;
  }
};

/**
 * Sync offline documents to cloud
 */
export const syncOfflineDocuments = async (): Promise<number> => {
  const { user } = getFirebaseServices();
  if (!user) return 0;

  const unsyncedDocs = documentsCache.filter(d => !d.synced);
  let syncedCount = 0;

  for (const unsyncedDoc of unsyncedDocs) {
    try {
      // Upload image if we still have it
      let imageUrl: string | null = null;
      if (unsyncedDoc.imageData) {
        imageUrl = await uploadDocumentImage(unsyncedDoc.id, unsyncedDoc.imageData);
      }

      // Update and save to Firestore
      unsyncedDoc.imageUrl = imageUrl || undefined;
      unsyncedDoc.userId = user.uid;
      
      const { db } = getFirebaseServices();
      const docRef = firestoreDoc(db, FIRESTORE_COLLECTION, unsyncedDoc.id);
      
      await setDoc(docRef, {
        userId: user.uid,
        type: unsyncedDoc.type,
        title: unsyncedDoc.title,
        extractedText: unsyncedDoc.extractedText,
        summary: unsyncedDoc.summary,
        imageUrl: imageUrl,
        medicines: unsyncedDoc.medicines || [],
        labResults: unsyncedDoc.labResults || [],
        scannedAt: Timestamp.fromDate(unsyncedDoc.scannedAt),
        uploadedAt: serverTimestamp(),
      });

      unsyncedDoc.synced = true;
      unsyncedDoc.uploadedAt = new Date();
      syncedCount++;
    } catch (error) {
      console.error('Failed to sync document:', unsyncedDoc.id, error);
    }
  }

  if (syncedCount > 0) {
    saveToLocalCache();
  }

  return syncedCount;
};

/**
 * Clear all documents (local cache only)
 */
export const clearLocalCache = (): void => {
  documentsCache = [];
  localStorage.removeItem(LOCAL_STORAGE_KEY);
};

// ===========================================
// AI Context Functions
// ===========================================

/**
 * Get context string for AI assistant (includes all document data)
 */
export const getDocumentsContextForAI = (): string => {
  const docs = getScannedDocumentsSync();
  
  if (docs.length === 0) {
    return '';
  }
  
  let context = '\n\n--- USER\'S SCANNED MEDICAL DOCUMENTS ---\n';
  context += `(${docs.length} document${docs.length > 1 ? 's' : ''} available)\n`;
  
  docs.slice(0, 10).forEach((doc, index) => {
    context += `\n[Document ${index + 1}: ${doc.type.toUpperCase()} - "${doc.title}" scanned on ${doc.scannedAt.toLocaleDateString()}]\n`;
    context += `Summary: ${doc.summary}\n`;
    
    if (doc.extractedText) {
      context += `Full Text: ${doc.extractedText.substring(0, 500)}${doc.extractedText.length > 500 ? '...' : ''}\n`;
    }
    
    if (doc.medicines && doc.medicines.length > 0) {
      context += 'Medicines:\n';
      doc.medicines.forEach(med => {
        context += `- ${med.name}`;
        if (med.genericName) context += ` (Generic: ${med.genericName})`;
        if (med.dosage) context += ` - Dosage: ${med.dosage}`;
        if (med.frequency) context += ` - Frequency: ${med.frequency}`;
        if (med.duration) context += ` - Duration: ${med.duration}`;
        if (med.instructions) context += ` - Instructions: ${med.instructions}`;
        context += '\n';
      });
    }
    
    if (doc.labResults && doc.labResults.length > 0) {
      context += 'Lab Results:\n';
      doc.labResults.forEach(result => {
        context += `- ${result.testName}: ${result.value}`;
        if (result.unit) context += ` ${result.unit}`;
        if (result.normalRange) context += ` (Normal: ${result.normalRange})`;
        if (result.status) context += ` [${result.status.toUpperCase()}]`;
        context += '\n';
      });
    }
  });
  
  context += '\n--- END OF SCANNED DOCUMENTS ---\n';
  context += 'You can answer questions about any of these documents, their medicines, lab results, and provide health advice based on them.\n';
  
  return context;
};

/**
 * Get recent medicines from all scans
 */
export const getRecentMedicinesFromScans = (): ExtractedMedicine[] => {
  const docs = getScannedDocumentsSync();
  const medicines: ExtractedMedicine[] = [];
  
  docs.forEach(doc => {
    if (doc.medicines) {
      medicines.push(...doc.medicines);
    }
  });
  
  return medicines;
};

// ===========================================
// Initialize
// ===========================================

// Load cache on startup
loadFromLocalCache();

// Export types for backward compatibility
export type { ExtractedMedicine as Medicine, ExtractedLabResult as LabResult };
