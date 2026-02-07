// ===========================================
// Patient Context Aggregator
// ===========================================
// Aggregates patient data from multiple sources
// for AI context building

import { getFirestore, COLLECTIONS } from '../../config/firebase';
import { UserProfile, Medicine, MedicalRecord, Appointment } from '../../types';
import { PatientHealthContext } from './types';
import { logger } from '../../utils/logger';

const db = () => getFirestore();

/**
 * Aggregate all relevant patient data for AI context
 * This is the single source of truth for patient context
 */
export const aggregatePatientContext = async (
  userId: string,
  options: {
    includeProfile?: boolean;
    includeMedications?: boolean;
    includeRecords?: boolean;
    includeAppointments?: boolean;
    recordsLimit?: number;
  } = {}
): Promise<PatientHealthContext> => {
  const {
    includeProfile = true,
    includeMedications = true,
    includeRecords = true,
    includeAppointments = true,
    recordsLimit = 5,
  } = options;

  logger.debug(`Aggregating context for user: ${userId}`);

  // Parallel fetch all data
  const [profile, medications, records, appointments] = await Promise.all([
    includeProfile ? fetchProfile(userId) : null,
    includeMedications ? fetchActiveMedications(userId) : [],
    includeRecords ? fetchRecentRecords(userId, recordsLimit) : [],
    includeAppointments ? fetchUpcomingAppointments(userId) : [],
  ]);

  // Build context object
  const context: PatientHealthContext = {
    demographics: {
      age: profile?.age || 0,
      gender: profile?.gender || 'other',
      bloodGroup: profile?.bloodGroup,
    },
    healthMetrics: {
      height: profile?.height,
      weight: profile?.weight,
      bmi: calculateBMI(profile?.height, profile?.weight),
    },
    allergies: profile?.allergies || [],
    medicalConditions: profile?.medicalConditions || [],
    activeMedications: medications.map(med => ({
      name: med.name,
      dosage: med.dosage,
      frequency: med.frequency,
    })),
    recentRecords: records.map(rec => ({
      type: rec.type,
      title: rec.title,
      date: rec.recordDate,
      summary: rec.aiSummary,
    })),
    upcomingAppointments: appointments.map(apt => ({
      doctorName: apt.doctorName,
      specialty: apt.specialty,
      date: apt.date,
    })),
  };

  logger.debug(`Context aggregated: ${context.allergies.length} allergies, ${context.activeMedications.length} medications`);

  return context;
};

/**
 * Build a text summary of patient context for AI prompts
 */
export const buildContextSummary = (context: PatientHealthContext): string => {
  const parts: string[] = [];

  // Demographics
  if (context.demographics.age > 0) {
    parts.push(`Patient: ${context.demographics.age} year old ${context.demographics.gender}`);
  }

  // Health metrics
  if (context.healthMetrics.bmi) {
    parts.push(`BMI: ${context.healthMetrics.bmi.toFixed(1)}`);
  }

  // Allergies (critical for safety)
  if (context.allergies.length > 0) {
    parts.push(`⚠️ ALLERGIES: ${context.allergies.join(', ')}`);
  }

  // Medical conditions
  if (context.medicalConditions.length > 0) {
    parts.push(`Medical conditions: ${context.medicalConditions.join(', ')}`);
  }

  // Current medications
  if (context.activeMedications.length > 0) {
    const meds = context.activeMedications
      .map(m => `${m.name} (${m.dosage})`)
      .join(', ');
    parts.push(`Current medications: ${meds}`);
  }

  // Recent records
  if (context.recentRecords.length > 0) {
    const records = context.recentRecords
      .map(r => `${r.type}: ${r.title} (${r.date})`)
      .join('; ');
    parts.push(`Recent records: ${records}`);
  }

  return parts.length > 0 
    ? `\n--- PATIENT CONTEXT ---\n${parts.join('\n')}\n--- END CONTEXT ---\n`
    : '';
};

/**
 * Get minimal context (for quick responses)
 */
export const getMinimalContext = async (
  userId: string
): Promise<{ allergies: string[]; conditions: string[] }> => {
  const profile = await fetchProfile(userId);
  
  return {
    allergies: profile?.allergies || [],
    conditions: profile?.medicalConditions || [],
  };
};

// ===========================================
// Private Helper Functions
// ===========================================

async function fetchProfile(userId: string): Promise<UserProfile | null> {
  try {
    const doc = await db().collection(COLLECTIONS.PROFILES).doc(userId).get();
    return doc.exists ? { uid: userId, ...doc.data() } as UserProfile : null;
  } catch (error) {
    logger.error('Failed to fetch profile:', error);
    return null;
  }
}

async function fetchActiveMedications(userId: string): Promise<Medicine[]> {
  try {
    const snapshot = await db()
      .collection(COLLECTIONS.MEDICINES)
      .where('userId', '==', userId)
      .where('active', '==', true)
      .get();

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    })) as Medicine[];
  } catch (error) {
    logger.error('Failed to fetch medications:', error);
    return [];
  }
}

async function fetchRecentRecords(
  userId: string,
  limit: number
): Promise<MedicalRecord[]> {
  try {
    const snapshot = await db()
      .collection(COLLECTIONS.MEDICAL_RECORDS)
      .where('userId', '==', userId)
      .orderBy('recordDate', 'desc')
      .limit(limit)
      .get();

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    })) as MedicalRecord[];
  } catch (error) {
    logger.error('Failed to fetch records:', error);
    return [];
  }
}

async function fetchUpcomingAppointments(userId: string): Promise<Appointment[]> {
  try {
    const today = new Date().toISOString().split('T')[0];
    
    const snapshot = await db()
      .collection(COLLECTIONS.APPOINTMENTS)
      .where('patientId', '==', userId)
      .where('date', '>=', today)
      .where('status', '==', 'scheduled')
      .orderBy('date', 'asc')
      .limit(3)
      .get();

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    })) as Appointment[];
  } catch (error) {
    logger.error('Failed to fetch appointments:', error);
    return [];
  }
}

function calculateBMI(height?: number, weight?: number): number | undefined {
  if (!height || !weight || height <= 0) return undefined;
  const heightInMeters = height / 100;
  return weight / (heightInMeters * heightInMeters);
}
