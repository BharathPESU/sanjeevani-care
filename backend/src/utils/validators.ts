// ===========================================
// Validation Schemas using Zod
// ===========================================

import { z } from 'zod';

// ============ USER PROFILE ============
export const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  phone: z.string().min(10).max(15).optional(),
  age: z.number().min(0).max(150).optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  dateOfBirth: z.string().optional(),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional(),
  height: z.number().min(30).max(300).optional(),
  weight: z.number().min(1).max(500).optional(),
  allergies: z.array(z.string()).optional(),
  medicalConditions: z.array(z.string()).optional(),
});

export const emergencyContactSchema = z.object({
  name: z.string().min(2).max(100),
  relation: z.string().min(2).max(50),
  phone: z.string().min(10).max(15),
  photoURL: z.string().url().optional(),
});

export const allergiesSchema = z.object({
  allergies: z.array(z.string().min(1).max(100)).max(50),
});

export const medicalConditionsSchema = z.object({
  conditions: z.array(z.string().min(1).max(100)).max(50),
});

export const insuranceSchema = z.object({
  provider: z.string().min(1).max(200),
  policyNumber: z.string().min(1).max(100),
  validTill: z.string().min(1), // ISO date string
  type: z.enum(['basic', 'premium', 'corporate']),
});

// ============ APPOINTMENTS ============
export const createAppointmentSchema = z.object({
  doctorId: z.string().min(1),
  hospitalId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  slotId: z.string().min(1),
  type: z.enum(['in-person', 'video', 'phone']),
  symptoms: z.array(z.string().max(100)).max(10).optional(),
  chiefComplaint: z.string().max(500).optional(),
  notes: z.string().max(1000).optional(),
  patientName: z.string().max(100).optional(),
  patientPhone: z.string().max(15).optional(),
});

export const updateAppointmentSchema = z.object({
  notes: z.string().max(1000).optional(),
  symptoms: z.array(z.string().max(100)).max(10).optional(),
  chiefComplaint: z.string().max(500).optional(),
  type: z.enum(['in-person', 'video', 'phone']).optional(),
});

export const rescheduleAppointmentSchema = z.object({
  newDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  newSlotId: z.string().min(1),
  reason: z.string().max(500).optional(),
});

export const cancelAppointmentSchema = z.object({
  reason: z.string().max(500).optional(),
});

// ============ MEDICINES ============
export const addMedicineSchema = z.object({
  name: z.string().min(1).max(200),
  genericName: z.string().max(200).optional(),
  dosage: z.string().min(1).max(100),
  type: z.enum(['pill', 'syrup', 'injection', 'drops', 'cream', 'inhaler']),
  frequency: z.enum(['once', 'twice', 'thrice', 'custom']),
  times: z.array(z.string()).min(1),
  startDate: z.string().min(1),
  endDate: z.string().optional(),
  instructions: z.string().max(500).optional(),
  prescribedBy: z.string().max(100).optional(),
});

export const updateMedicineSchema = addMedicineSchema.partial();

export const logMedicineSchema = z.object({
  status: z.enum(['taken', 'missed', 'skipped']),
  notes: z.string().max(500).optional(),
});

// ============ CHAT ============
export const sendMessageSchema = z.object({
  message: z.string().min(1).max(2000),
  sessionId: z.string().optional(),
});

// ============ MEDICAL RECORDS ============
export const uploadRecordSchema = z.object({
  type: z.enum(['prescription', 'lab-report', 'scan', 'discharge-summary', 'other']),
  title: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  recordDate: z.string().min(1),
  doctorName: z.string().max(100).optional(),
  hospitalName: z.string().max(200).optional(),
  tags: z.array(z.string()).optional(),
});

// ============ SEARCH/FILTER ============
export const searchDoctorsSchema = z.object({
  query: z.string().optional(),
  specialty: z.string().optional(),
  available: z.boolean().optional(),
  minRating: z.number().min(0).max(5).optional(),
  page: z.number().min(1).default(1),
  limit: z.number().min(1).max(50).default(10),
});

// Validation helper
export const validate = <T>(schema: z.ZodSchema<T>, data: unknown): T => {
  return schema.parse(data);
};
