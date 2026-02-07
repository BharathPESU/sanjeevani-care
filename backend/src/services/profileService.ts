// ===========================================
// User Profile Service
// ===========================================

import { getFirestore, COLLECTIONS } from '../config/firebase';
import { UserProfile, EmergencyContact, UpdateProfileRequest, InsuranceInfo } from '../types';
import { errors } from '../utils/errors';
import { v4 as uuidv4 } from 'uuid';

const db = () => getFirestore();

/**
 * Get user profile by UID
 */
export const getProfile = async (uid: string): Promise<UserProfile | null> => {
  const doc = await db().collection(COLLECTIONS.PROFILES).doc(uid).get();
  
  if (!doc.exists) {
    return null;
  }

  return { uid, ...doc.data() } as UserProfile;
};

/**
 * Create initial user profile
 */
export const createProfile = async (
  uid: string, 
  email: string, 
  displayName: string
): Promise<UserProfile> => {
  const now = new Date();
  
  const profile: Omit<UserProfile, 'uid'> = {
    fullName: displayName || 'User',
    email: email,
    phone: '',
    age: 0,
    gender: 'other',
    dateOfBirth: '',
    bloodGroup: 'O+',
    height: 0,
    weight: 0,
    allergies: [],
    medicalConditions: [],
    emergencyContacts: [],
    createdAt: now,
    updatedAt: now,
  };

  await db().collection(COLLECTIONS.PROFILES).doc(uid).set(profile);

  return { uid, ...profile };
};

/**
 * Update user profile
 */
export const updateProfile = async (
  uid: string, 
  updates: UpdateProfileRequest
): Promise<UserProfile> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  const updateData = {
    ...updates,
    updatedAt: new Date(),
  };

  await profileRef.update(updateData);

  const updated = await profileRef.get();
  return { uid, ...updated.data() } as UserProfile;
};

// ===========================================
// Allergies Management
// ===========================================

/**
 * Get patient allergies
 */
export const getAllergies = async (uid: string): Promise<string[]> => {
  const profile = await getProfile(uid);
  if (!profile) {
    throw errors.notFound('Profile');
  }
  return profile.allergies || [];
};

/**
 * Update allergies (replace entire list)
 */
export const updateAllergies = async (uid: string, allergies: string[]): Promise<string[]> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  // Normalize: trim, lowercase, remove duplicates
  const normalizedAllergies = [...new Set(allergies.map(a => a.trim()).filter(a => a.length > 0))];

  await profileRef.update({
    allergies: normalizedAllergies,
    updatedAt: new Date(),
  });

  return normalizedAllergies;
};

/**
 * Add a single allergy
 */
export const addAllergy = async (uid: string, allergy: string): Promise<string[]> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  const currentAllergies: string[] = doc.data()?.allergies || [];
  const normalizedAllergy = allergy.trim();

  // Check for duplicates (case-insensitive)
  if (currentAllergies.some(a => a.toLowerCase() === normalizedAllergy.toLowerCase())) {
    throw errors.badRequest('Allergy already exists');
  }

  const updatedAllergies = [...currentAllergies, normalizedAllergy];

  await profileRef.update({
    allergies: updatedAllergies,
    updatedAt: new Date(),
  });

  return updatedAllergies;
};

/**
 * Remove an allergy
 */
export const removeAllergy = async (uid: string, allergy: string): Promise<string[]> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  const currentAllergies: string[] = doc.data()?.allergies || [];
  const decodedAllergy = decodeURIComponent(allergy);
  const filteredAllergies = currentAllergies.filter(
    a => a.toLowerCase() !== decodedAllergy.toLowerCase()
  );

  if (currentAllergies.length === filteredAllergies.length) {
    throw errors.notFound('Allergy');
  }

  await profileRef.update({
    allergies: filteredAllergies,
    updatedAt: new Date(),
  });

  return filteredAllergies;
};

// ===========================================
// Medical Conditions Management
// ===========================================

/**
 * Get medical conditions
 */
export const getMedicalConditions = async (uid: string): Promise<string[]> => {
  const profile = await getProfile(uid);
  if (!profile) {
    throw errors.notFound('Profile');
  }
  return profile.medicalConditions || [];
};

/**
 * Update medical conditions (replace entire list)
 */
export const updateMedicalConditions = async (uid: string, conditions: string[]): Promise<string[]> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  const normalizedConditions = [...new Set(conditions.map(c => c.trim()).filter(c => c.length > 0))];

  await profileRef.update({
    medicalConditions: normalizedConditions,
    updatedAt: new Date(),
  });

  return normalizedConditions;
};

/**
 * Add a single medical condition
 */
export const addMedicalCondition = async (uid: string, condition: string): Promise<string[]> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  const currentConditions: string[] = doc.data()?.medicalConditions || [];
  const normalizedCondition = condition.trim();

  if (currentConditions.some(c => c.toLowerCase() === normalizedCondition.toLowerCase())) {
    throw errors.badRequest('Medical condition already exists');
  }

  const updatedConditions = [...currentConditions, normalizedCondition];

  await profileRef.update({
    medicalConditions: updatedConditions,
    updatedAt: new Date(),
  });

  return updatedConditions;
};

/**
 * Remove a medical condition
 */
export const removeMedicalCondition = async (uid: string, condition: string): Promise<string[]> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  const currentConditions: string[] = doc.data()?.medicalConditions || [];
  const decodedCondition = decodeURIComponent(condition);
  const filteredConditions = currentConditions.filter(
    c => c.toLowerCase() !== decodedCondition.toLowerCase()
  );

  if (currentConditions.length === filteredConditions.length) {
    throw errors.notFound('Medical condition');
  }

  await profileRef.update({
    medicalConditions: filteredConditions,
    updatedAt: new Date(),
  });

  return filteredConditions;
};

// ===========================================
// Emergency Contacts Management
// ===========================================

/**
 * Get all emergency contacts
 */
export const getEmergencyContacts = async (uid: string): Promise<EmergencyContact[]> => {
  const profile = await getProfile(uid);
  if (!profile) {
    throw errors.notFound('Profile');
  }
  return profile.emergencyContacts || [];
};

/**
 * Add emergency contact
 */
export const addEmergencyContact = async (
  uid: string, 
  contact: Omit<EmergencyContact, 'id'>
): Promise<EmergencyContact> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  const newContact: EmergencyContact = {
    id: uuidv4(),
    ...contact,
  };

  const currentContacts = doc.data()?.emergencyContacts || [];
  
  // Limit to 5 emergency contacts
  if (currentContacts.length >= 5) {
    throw errors.badRequest('Maximum 5 emergency contacts allowed');
  }

  await profileRef.update({
    emergencyContacts: [...currentContacts, newContact],
    updatedAt: new Date(),
  });

  return newContact;
};

/**
 * Update emergency contact
 */
export const updateEmergencyContact = async (
  uid: string,
  contactId: string,
  updates: Partial<Omit<EmergencyContact, 'id'>>
): Promise<EmergencyContact> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  const currentContacts: EmergencyContact[] = doc.data()?.emergencyContacts || [];
  const contactIndex = currentContacts.findIndex(c => c.id === contactId);

  if (contactIndex === -1) {
    throw errors.notFound('Emergency contact');
  }

  const updatedContact = { ...currentContacts[contactIndex], ...updates };
  currentContacts[contactIndex] = updatedContact;

  await profileRef.update({
    emergencyContacts: currentContacts,
    updatedAt: new Date(),
  });

  return updatedContact;
};

/**
 * Remove emergency contact
 */
export const removeEmergencyContact = async (
  uid: string, 
  contactId: string
): Promise<void> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  const currentContacts: EmergencyContact[] = doc.data()?.emergencyContacts || [];
  const filteredContacts = currentContacts.filter((c) => c.id !== contactId);

  if (currentContacts.length === filteredContacts.length) {
    throw errors.notFound('Emergency contact');
  }

  await profileRef.update({
    emergencyContacts: filteredContacts,
    updatedAt: new Date(),
  });
};

// ===========================================
// Insurance Management
// ===========================================

/**
 * Get insurance information
 */
export const getInsurance = async (uid: string): Promise<InsuranceInfo | null> => {
  const profile = await getProfile(uid);
  if (!profile) {
    throw errors.notFound('Profile');
  }
  return profile.insurance || null;
};

/**
 * Update insurance information
 */
export const updateInsurance = async (uid: string, insurance: InsuranceInfo): Promise<InsuranceInfo> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  await profileRef.update({
    insurance: insurance,
    updatedAt: new Date(),
  });

  return insurance;
};

/**
 * Remove insurance information
 */
export const removeInsurance = async (uid: string): Promise<void> => {
  const profileRef = db().collection(COLLECTIONS.PROFILES).doc(uid);
  const doc = await profileRef.get();

  if (!doc.exists) {
    throw errors.notFound('Profile');
  }

  await profileRef.update({
    insurance: null,
    updatedAt: new Date(),
  });
};

// ===========================================
// Utility Functions
// ===========================================

/**
 * Get or create profile (called after login)
 */
export const getOrCreateProfile = async (
  uid: string,
  email: string,
  displayName: string
): Promise<UserProfile> => {
  const existing = await getProfile(uid);
  
  if (existing) {
    return existing;
  }

  return createProfile(uid, email, displayName);
};

/**
 * Check if profile exists
 */
export const profileExists = async (uid: string): Promise<boolean> => {
  const doc = await db().collection(COLLECTIONS.PROFILES).doc(uid).get();
  return doc.exists;
};

/**
 * Delete profile (for account deletion)
 */
export const deleteProfile = async (uid: string): Promise<void> => {
  await db().collection(COLLECTIONS.PROFILES).doc(uid).delete();
};
