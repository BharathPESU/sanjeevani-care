// ===========================================
// Appointment Service
// ===========================================
// Comprehensive appointment booking with conflict prevention

import { getFirestore, COLLECTIONS } from '../config/firebase';
import { 
  Appointment, 
  AppointmentStatus,
  CreateAppointmentRequest, 
  RescheduleAppointmentRequest,
  TimeSlot,
  Doctor 
} from '../types';
import { errors } from '../utils/errors';
import { logger } from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';
import * as doctorService from './doctorService';
import * as hospitalService from './hospitalService';
import * as profileService from './profileService';

const db = () => getFirestore();

// ===========================================
// BOOKING LOGIC - Core Functions
// ===========================================

/**
 * Book a new appointment
 * 
 * Edge cases handled:
 * 1. Slot already booked by another user (race condition)
 * 2. Slot doesn't exist or expired
 * 3. Doctor not available on that date
 * 4. Patient already has appointment at same time
 * 5. Booking in the past
 * 6. Maximum daily appointments per patient
 */
export const createAppointment = async (
  userId: string,
  data: CreateAppointmentRequest
): Promise<Appointment> => {
  const { doctorId, hospitalId, date, slotId, type, symptoms, chiefComplaint, notes, patientName, patientPhone } = data;

  logger.info(`Creating appointment for user ${userId} with doctor ${doctorId} on ${date}`);

  // ===== VALIDATION PHASE =====
  
  // 1. Validate date is not in the past
  const appointmentDate = new Date(date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  if (appointmentDate < today) {
    throw errors.badRequest('Cannot book appointments in the past');
  }

  // 2. Check if patient already has max appointments for the day (limit: 3)
  const existingToday = await getPatientAppointmentsForDate(userId, date);
  if (existingToday.length >= 3) {
    throw errors.badRequest('Maximum 3 appointments allowed per day');
  }

  // 3. Get doctor info and validate
  const doctor = await doctorService.getDoctorById(doctorId);
  
  if (!doctor.available) {
    throw errors.badRequest('Doctor is not available for appointments');
  }

  // 4. Find and validate the slot
  const slot = doctor.availableSlots.find(
    (s) => s.id === slotId && s.date === date
  );

  if (!slot) {
    throw errors.badRequest('Selected time slot does not exist');
  }

  if (slot.isBooked) {
    throw errors.conflict('This time slot has already been booked');
  }

  // 5. Validate slot time is not in the past (for today's bookings)
  if (date === today.toISOString().split('T')[0]) {
    const now = new Date();
    const [hours, minutes] = slot.startTime.split(':').map(Number);
    const slotTime = new Date();
    slotTime.setHours(hours, minutes, 0, 0);
    
    if (slotTime <= now) {
      throw errors.badRequest('Cannot book a slot that has already passed');
    }
  }

  // 6. Check for time conflicts with patient's other appointments
  const conflictingAppointment = await checkPatientTimeConflict(userId, date, slot.startTime, slot.endTime);
  if (conflictingAppointment) {
    throw errors.conflict(`You already have an appointment at ${conflictingAppointment.timeSlot.startTime} with Dr. ${conflictingAppointment.doctorName}`);
  }

  // 7. Get hospital info if provided or from doctor
  let hospitalInfo: { id?: string; name?: string; address?: string } = {};
  if (hospitalId) {
    try {
      const hospital = await hospitalService.getHospitalById(hospitalId);
      hospitalInfo = { id: hospital.id, name: hospital.name, address: hospital.address };
    } catch {
      // Hospital not found, continue without
    }
  } else if (doctor.hospital) {
    hospitalInfo = { name: doctor.hospital, address: doctor.hospitalAddress };
  }

  // 8. Get patient info
  let patientInfo = { name: patientName || '', phone: patientPhone || '' };
  if (!patientName) {
    try {
      const profile = await profileService.getProfile(userId);
      if (profile) {
        patientInfo = { 
          name: profile.fullName || '', 
          phone: profile.phone || '' 
        };
      }
    } catch {
      // Profile not found, continue with empty
    }
  }

  // ===== TRANSACTION PHASE =====
  // Use transaction to prevent race conditions
  
  const appointmentId = uuidv4();
  const now = new Date();

  const appointment: Appointment = {
    id: appointmentId,
    // Patient
    patientId: userId,
    patientName: patientInfo.name,
    patientPhone: patientInfo.phone,
    // Doctor
    doctorId,
    doctorName: doctor.name,
    specialty: doctor.specialty,
    // Hospital
    hospitalId: hospitalInfo.id,
    hospitalName: hospitalInfo.name,
    hospitalAddress: hospitalInfo.address,
    // Timing
    date,
    timeSlot: { ...slot, isBooked: true, bookedBy: userId, appointmentId },
    duration: calculateDuration(slot.startTime, slot.endTime),
    // Status
    status: 'confirmed',
    type,
    // Medical
    symptoms,
    chiefComplaint,
    notes,
    // Payment
    consultationFee: doctor.consultationFee || 0,
    paymentStatus: 'pending',
    // Reminders
    reminderSent: false,
    // Timestamps
    createdAt: now,
    updatedAt: now,
    confirmedAt: now,
  };

  try {
    await db().runTransaction(async (transaction) => {
      // Re-check slot availability within transaction (prevents race condition)
      const doctorRef = db().collection(COLLECTIONS.DOCTORS).doc(doctorId);
      const doctorDoc = await transaction.get(doctorRef);
      
      if (!doctorDoc.exists) {
        throw errors.notFound('Doctor');
      }

      const currentDoctor = doctorDoc.data() as Doctor;
      const currentSlot = currentDoctor.availableSlots.find(
        (s) => s.id === slotId && s.date === date
      );

      // Double-check: slot might have been booked between validation and transaction
      if (!currentSlot) {
        throw errors.badRequest('Time slot no longer exists');
      }

      if (currentSlot.isBooked) {
        throw errors.conflict('This slot was just booked by another patient. Please select a different time.');
      }

      // Update slot to booked
      const updatedSlots = currentDoctor.availableSlots.map((s) =>
        s.id === slotId && s.date === date
          ? { ...s, isBooked: true, bookedBy: userId, appointmentId }
          : s
      );

      transaction.update(doctorRef, { 
        availableSlots: updatedSlots,
        updatedAt: now 
      });

      // Create appointment
      const appointmentRef = db().collection(COLLECTIONS.APPOINTMENTS).doc(appointmentId);
      transaction.set(appointmentRef, appointment);
    });

    logger.info(`Appointment ${appointmentId} created successfully`);
    return appointment;

  } catch (error: any) {
    logger.error(`Failed to create appointment: ${error.message}`);
    throw error;
  }
};

// ===========================================
// CONFLICT DETECTION
// ===========================================

/**
 * Check if patient has conflicting appointment at same time
 */
async function checkPatientTimeConflict(
  patientId: string,
  date: string,
  startTime: string,
  endTime: string
): Promise<Appointment | null> {
  const appointments = await getPatientAppointmentsForDate(patientId, date);
  
  const activeAppointments = appointments.filter(
    (a) => !['cancelled', 'no-show', 'completed', 'rescheduled'].includes(a.status)
  );

  for (const apt of activeAppointments) {
    if (timeSlotsOverlap(
      startTime, endTime,
      apt.timeSlot.startTime, apt.timeSlot.endTime
    )) {
      return apt;
    }
  }

  return null;
}

/**
 * Check if two time slots overlap
 */
function timeSlotsOverlap(
  start1: string, end1: string,
  start2: string, end2: string
): boolean {
  const toMinutes = (time: string): number => {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
  };

  const s1 = toMinutes(start1);
  const e1 = toMinutes(end1);
  const s2 = toMinutes(start2);
  const e2 = toMinutes(end2);

  // Overlap if one starts before the other ends
  return s1 < e2 && s2 < e1;
}

/**
 * Get patient's appointments for a specific date
 */
async function getPatientAppointmentsForDate(
  patientId: string,
  date: string
): Promise<Appointment[]> {
  const snapshot = await db()
    .collection(COLLECTIONS.APPOINTMENTS)
    .where('patientId', '==', patientId)
    .where('date', '==', date)
    .get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as Appointment[];
}

/**
 * Calculate duration in minutes from start/end time
 */
function calculateDuration(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  return (eh * 60 + em) - (sh * 60 + sm);
}

// ===========================================
// FETCH APPOINTMENTS
// ===========================================

/**
 * Get user's appointments with optional filters
 */
export const getUserAppointments = async (
  userId: string,
  options: {
    status?: AppointmentStatus;
    upcoming?: boolean;
    past?: boolean;
    limit?: number;
  } = {}
): Promise<Appointment[]> => {
  const { status, upcoming, past, limit = 50 } = options;
  const today = new Date().toISOString().split('T')[0];

  let query = db()
    .collection(COLLECTIONS.APPOINTMENTS)
    .where('patientId', '==', userId) as FirebaseFirestore.Query;

  if (status) {
    query = query.where('status', '==', status);
  }

  if (upcoming) {
    query = query.where('date', '>=', today).orderBy('date', 'asc');
  } else if (past) {
    query = query.where('date', '<', today).orderBy('date', 'desc');
  } else {
    query = query.orderBy('date', 'desc');
  }

  const snapshot = await query.limit(limit).get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as Appointment[];
};

/**
 * Get upcoming appointments (next 7 days)
 */
export const getUpcomingAppointments = async (
  userId: string,
  days: number = 7
): Promise<Appointment[]> => {
  const today = new Date();
  const futureDate = new Date();
  futureDate.setDate(today.getDate() + days);

  const todayStr = today.toISOString().split('T')[0];
  const futureStr = futureDate.toISOString().split('T')[0];

  const snapshot = await db()
    .collection(COLLECTIONS.APPOINTMENTS)
    .where('patientId', '==', userId)
    .where('date', '>=', todayStr)
    .where('date', '<=', futureStr)
    .where('status', 'in', ['confirmed', 'scheduled', 'pending'])
    .orderBy('date', 'asc')
    .get();

  // Sort by time within the same date
  const appointments = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as Appointment[];

  return appointments.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.timeSlot.startTime.localeCompare(b.timeSlot.startTime);
  });
};

/**
 * Get appointment by ID with ownership verification
 */
export const getAppointmentById = async (
  userId: string,
  appointmentId: string
): Promise<Appointment> => {
  const doc = await db().collection(COLLECTIONS.APPOINTMENTS).doc(appointmentId).get();

  if (!doc.exists) {
    throw errors.notFound('Appointment');
  }

  const appointment = { id: doc.id, ...doc.data() } as Appointment;

  if (appointment.patientId !== userId) {
    throw errors.forbidden('You do not have access to this appointment');
  }

  return appointment;
};

/**
 * Get upcoming appointments count
 */
export const getUpcomingCount = async (userId: string): Promise<number> => {
  const today = new Date().toISOString().split('T')[0];
  
  const snapshot = await db()
    .collection(COLLECTIONS.APPOINTMENTS)
    .where('patientId', '==', userId)
    .where('status', 'in', ['confirmed', 'scheduled', 'pending'])
    .where('date', '>=', today)
    .count()
    .get();

  return snapshot.data().count;
};

// ===========================================
// UPDATE & CANCEL
// ===========================================

/**
 * Update appointment (limited fields)
 */
export const updateAppointment = async (
  userId: string,
  appointmentId: string,
  updates: { 
    notes?: string;
    symptoms?: string[];
    chiefComplaint?: string;
    type?: Appointment['type'];
  }
): Promise<Appointment> => {
  const appointment = await getAppointmentById(userId, appointmentId);

  // Can only update pending/confirmed/scheduled appointments
  if (!['pending', 'confirmed', 'scheduled'].includes(appointment.status)) {
    throw errors.badRequest('Cannot update appointment in current status');
  }

  const updateData = {
    ...updates,
    updatedAt: new Date(),
  };

  await db().collection(COLLECTIONS.APPOINTMENTS).doc(appointmentId).update(updateData);

  return { ...appointment, ...updateData };
};

/**
 * Cancel appointment with slot release
 */
export const cancelAppointment = async (
  userId: string,
  appointmentId: string,
  reason?: string
): Promise<Appointment> => {
  const appointment = await getAppointmentById(userId, appointmentId);

  // Can only cancel pending/confirmed/scheduled appointments
  if (!['pending', 'confirmed', 'scheduled'].includes(appointment.status)) {
    throw errors.badRequest('Cannot cancel appointment in current status');
  }

  // Check cancellation deadline (minimum 2 hours before)
  const appointmentDateTime = new Date(`${appointment.date}T${appointment.timeSlot.startTime}`);
  const now = new Date();
  const hoursUntil = (appointmentDateTime.getTime() - now.getTime()) / (1000 * 60 * 60);

  if (hoursUntil < 2 && hoursUntil > 0) {
    throw errors.badRequest('Appointments can only be cancelled at least 2 hours in advance');
  }

  const cancelData: Partial<Appointment> = {
    status: 'cancelled',
    cancelledAt: now,
    cancelledBy: 'patient',
    cancellationReason: reason,
    updatedAt: now,
  };

  await db().runTransaction(async (transaction) => {
    // Update appointment
    const appointmentRef = db().collection(COLLECTIONS.APPOINTMENTS).doc(appointmentId);
    transaction.update(appointmentRef, cancelData);

    // Release the slot
    const doctorRef = db().collection(COLLECTIONS.DOCTORS).doc(appointment.doctorId);
    const doctorDoc = await transaction.get(doctorRef);
    
    if (doctorDoc.exists) {
      const doctor = doctorDoc.data() as Doctor;
      const updatedSlots = doctor.availableSlots.map((s) =>
        s.id === appointment.timeSlot.id && s.date === appointment.date
          ? { ...s, isBooked: false, bookedBy: undefined, appointmentId: undefined }
          : s
      );
      transaction.update(doctorRef, { availableSlots: updatedSlots });
    }
  });

  logger.info(`Appointment ${appointmentId} cancelled by patient ${userId}`);

  return { ...appointment, ...cancelData } as Appointment;
};

/**
 * Reschedule appointment
 */
export const rescheduleAppointment = async (
  userId: string,
  appointmentId: string,
  data: RescheduleAppointmentRequest
): Promise<Appointment> => {
  const { newDate, newSlotId, reason } = data;
  
  // Get original appointment
  const originalAppointment = await getAppointmentById(userId, appointmentId);

  if (!['pending', 'confirmed', 'scheduled'].includes(originalAppointment.status)) {
    throw errors.badRequest('Cannot reschedule appointment in current status');
  }

  // Cancel original appointment
  await cancelAppointment(userId, appointmentId, reason || 'Rescheduled');

  // Create new appointment
  const newAppointment = await createAppointment(userId, {
    doctorId: originalAppointment.doctorId,
    hospitalId: originalAppointment.hospitalId,
    date: newDate,
    slotId: newSlotId,
    type: originalAppointment.type,
    symptoms: originalAppointment.symptoms,
    chiefComplaint: originalAppointment.chiefComplaint,
    notes: originalAppointment.notes,
  });

  // Mark new appointment as rescheduled from original
  await db().collection(COLLECTIONS.APPOINTMENTS).doc(newAppointment.id).update({
    rescheduledFrom: appointmentId,
    status: 'confirmed',
  });

  // Mark original as rescheduled
  await db().collection(COLLECTIONS.APPOINTMENTS).doc(appointmentId).update({
    status: 'rescheduled',
  });

  logger.info(`Appointment ${appointmentId} rescheduled to ${newAppointment.id}`);

  return { ...newAppointment, rescheduledFrom: appointmentId };
};

// ===========================================
// AVAILABLE SLOTS
// ===========================================

/**
 * Get available slots for a doctor on a specific date
 */
export const getAvailableSlots = async (
  doctorId: string,
  date: string
): Promise<TimeSlot[]> => {
  const doctor = await doctorService.getDoctorById(doctorId);

  // Filter slots for the date that are not booked
  const slots = doctor.availableSlots.filter(
    (s) => s.date === date && !s.isBooked
  );

  // For today, filter out past slots
  const today = new Date().toISOString().split('T')[0];
  if (date === today) {
    const now = new Date();
    return slots.filter((s) => {
      const [hours, minutes] = s.startTime.split(':').map(Number);
      const slotTime = new Date();
      slotTime.setHours(hours, minutes, 0, 0);
      return slotTime > now;
    });
  }

  return slots;
};

/**
 * Get available dates for a doctor (next N days with slots)
 */
export const getAvailableDates = async (
  doctorId: string,
  days: number = 14
): Promise<string[]> => {
  const doctor = await doctorService.getDoctorById(doctorId);
  const today = new Date();
  const dates: Set<string> = new Set();

  for (const slot of doctor.availableSlots) {
    if (!slot.isBooked) {
      const slotDate = new Date(slot.date);
      const diffDays = Math.floor((slotDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      
      if (diffDays >= 0 && diffDays <= days) {
        dates.add(slot.date);
      }
    }
  }

  return Array.from(dates).sort();
};

// ===========================================
// STATISTICS
// ===========================================

/**
 * Get patient appointment statistics
 */
export const getPatientStats = async (
  userId: string
): Promise<{
  total: number;
  completed: number;
  cancelled: number;
  upcoming: number;
  noShow: number;
}> => {
  const appointments = await getUserAppointments(userId, { limit: 1000 });
  const today = new Date().toISOString().split('T')[0];

  return {
    total: appointments.length,
    completed: appointments.filter((a) => a.status === 'completed').length,
    cancelled: appointments.filter((a) => a.status === 'cancelled').length,
    upcoming: appointments.filter((a) => 
      ['confirmed', 'scheduled', 'pending'].includes(a.status) && a.date >= today
    ).length,
    noShow: appointments.filter((a) => a.status === 'no-show').length,
  };
};
