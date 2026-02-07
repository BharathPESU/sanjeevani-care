// ===========================================
// Firebase Admin SDK Configuration
// ===========================================

import * as admin from 'firebase-admin';
import { logger } from '../utils/logger';

// Initialize Firebase Admin
let firebaseApp: admin.app.App;

export const initializeFirebase = (): admin.app.App => {
  if (firebaseApp) {
    return firebaseApp;
  }

  try {
    // In production, use GOOGLE_APPLICATION_CREDENTIALS
    // In development, you can also pass the service account directly
    firebaseApp = admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
    });

    logger.info('✅ Firebase Admin SDK initialized successfully');
    return firebaseApp;
  } catch (error) {
    logger.error('❌ Failed to initialize Firebase Admin SDK:', error);
    throw error;
  }
};

// Firestore Database
export const getFirestore = (): admin.firestore.Firestore => {
  if (!firebaseApp) {
    initializeFirebase();
  }
  return admin.firestore();
};

// Firebase Auth
export const getAuth = (): admin.auth.Auth => {
  if (!firebaseApp) {
    initializeFirebase();
  }
  return admin.auth();
};

// Cloud Storage
export const getStorage = (): admin.storage.Storage => {
  if (!firebaseApp) {
    initializeFirebase();
  }
  return admin.storage();
};

// Collection References (for consistency)
export const COLLECTIONS = {
  USERS: 'users',
  PROFILES: 'profiles',
  DOCTORS: 'doctors',
  APPOINTMENTS: 'appointments',
  MEDICINES: 'medicines',
  MEDICINE_LOGS: 'medicineLogs',
  MEDICINE_REMINDERS: 'medicineReminders',
  NOTIFICATION_PREFERENCES: 'notificationPreferences',
  MEDICAL_RECORDS: 'medicalRecords',
  CHAT_SESSIONS: 'chatSessions',
  CHAT_MESSAGES: 'chatMessages',
  HOSPITALS: 'hospitals',
  AMBULANCES: 'ambulances',
  AMBULANCE_REQUESTS: 'ambulanceRequests',
} as const;
