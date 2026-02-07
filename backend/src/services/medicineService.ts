// ===========================================
// Medicine Service
// ===========================================
// Medicine management with reminder scheduling

import { getFirestore, COLLECTIONS } from '../config/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { 
  Medicine, 
  MedicineLog, 
  MedicineLogStatus,
  MedicineReminder,
  AddMedicineRequest,
  LogMedicineIntakeRequest 
} from '../types';
import { errors } from '../utils/errors';
import { logger } from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';

const db = () => getFirestore();

// ===========================================
// MEDICINE CRUD
// ===========================================

/**
 * Add a new medicine with reminder scheduling
 */
export const addMedicine = async (
  userId: string,
  data: AddMedicineRequest
): Promise<Medicine> => {
  const medicineId = uuidv4();
  const now = new Date();

  const medicine: Medicine = {
    id: medicineId,
    userId,
    name: data.name,
    genericName: data.genericName,
    dosage: data.dosage,
    dosageUnit: data.dosageUnit,
    type: data.type,
    frequency: data.frequency,
    times: data.times,
    startDate: data.startDate,
    endDate: data.endDate,
    daysOfWeek: data.daysOfWeek,
    instructions: data.instructions,
    prescribedBy: data.prescribedBy,
    prescriptionId: data.prescriptionId,
    refillReminder: data.refillReminder,
    refillDate: data.refillDate,
    quantity: data.quantity,
    quantityUnit: data.quantityUnit,
    notificationsEnabled: data.notificationsEnabled ?? true,
    reminderMinutesBefore: data.reminderMinutesBefore ?? 5,
    snoozeMinutes: data.snoozeMinutes ?? 10,
    active: true,
    paused: false,
    createdAt: now,
    updatedAt: now,
  };

  await db().collection(COLLECTIONS.MEDICINES).doc(medicineId).set(medicine);

  // Generate logs for today if start date is today or past
  const today = new Date().toISOString().split('T')[0];
  if (data.startDate <= today) {
    await generateDailyLogs(userId, medicine, today);
  }

  logger.info(`Medicine ${medicineId} added for user ${userId}`);

  return medicine;
};

/**
 * Get all medicines for a user
 */
export const getUserMedicines = async (
  userId: string,
  options: { activeOnly?: boolean; includeExpired?: boolean } = {}
): Promise<Medicine[]> => {
  const { activeOnly = true, includeExpired = false } = options;
  const today = new Date().toISOString().split('T')[0];

  let query = db()
    .collection(COLLECTIONS.MEDICINES)
    .where('userId', '==', userId) as FirebaseFirestore.Query;

  if (activeOnly) {
    query = query.where('active', '==', true);
  }

  const snapshot = await query.orderBy('createdAt', 'desc').get();

  let medicines = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as Medicine[];

  // Filter expired medicines
  if (!includeExpired) {
    medicines = medicines.filter((m) => !m.endDate || m.endDate >= today);
  }

  return medicines;
};

/**
 * Get medicine by ID
 */
export const getMedicineById = async (
  userId: string,
  medicineId: string
): Promise<Medicine> => {
  const doc = await db().collection(COLLECTIONS.MEDICINES).doc(medicineId).get();

  if (!doc.exists) {
    throw errors.notFound('Medicine');
  }

  const medicine = { id: doc.id, ...doc.data() } as Medicine;

  if (medicine.userId !== userId) {
    throw errors.forbidden('You do not have access to this medicine');
  }

  return medicine;
};

/**
 * Update medicine
 */
export const updateMedicine = async (
  userId: string,
  medicineId: string,
  updates: Partial<AddMedicineRequest>
): Promise<Medicine> => {
  const medicine = await getMedicineById(userId, medicineId);

  const updateData = {
    ...updates,
    updatedAt: new Date(),
  };

  await db().collection(COLLECTIONS.MEDICINES).doc(medicineId).update(updateData);

  // If times changed, regenerate today's logs
  if (updates.times) {
    const today = new Date().toISOString().split('T')[0];
    await regenerateDailyLogs(userId, { ...medicine, ...updates } as Medicine, today);
  }

  return { ...medicine, ...updateData };
};

/**
 * Pause medicine temporarily
 */
export const pauseMedicine = async (
  userId: string,
  medicineId: string,
  pauseUntil?: string
): Promise<Medicine> => {
  await getMedicineById(userId, medicineId);

  const updateData = {
    paused: true,
    pausedUntil: pauseUntil,
    updatedAt: new Date(),
  };

  await db().collection(COLLECTIONS.MEDICINES).doc(medicineId).update(updateData);

  // Cancel pending reminders
  await cancelPendingReminders(medicineId);

  logger.info(`Medicine ${medicineId} paused until ${pauseUntil || 'resumed'}`);

  const updated = await getMedicineById(userId, medicineId);
  return updated;
};

/**
 * Resume paused medicine
 */
export const resumeMedicine = async (
  userId: string,
  medicineId: string
): Promise<Medicine> => {
  const medicine = await getMedicineById(userId, medicineId);

  const updateData = {
    paused: false,
    pausedUntil: undefined as string | undefined,
    updatedAt: new Date(),
  };

  await db().collection(COLLECTIONS.MEDICINES).doc(medicineId).update({
    paused: false,
    pausedUntil: FieldValue.delete(),
    updatedAt: new Date(),
  });

  // Regenerate today's logs
  const today = new Date().toISOString().split('T')[0];
  await generateDailyLogs(userId, { ...medicine, paused: false }, today);

  logger.info(`Medicine ${medicineId} resumed`);

  return { ...medicine, ...updateData };
};

/**
 * Delete/deactivate medicine
 */
export const deleteMedicine = async (
  userId: string,
  medicineId: string
): Promise<void> => {
  await getMedicineById(userId, medicineId);

  await db().collection(COLLECTIONS.MEDICINES).doc(medicineId).update({
    active: false,
    updatedAt: new Date(),
  });

  // Cancel pending reminders
  await cancelPendingReminders(medicineId);

  logger.info(`Medicine ${medicineId} deactivated`);
};

// ===========================================
// MEDICINE LOGS - Tracking Taken/Missed
// ===========================================

/**
 * Generate daily medicine logs for a user
 * Called by Cloud Scheduler at midnight
 */
export const generateDailyLogs = async (
  userId: string,
  medicine: Medicine,
  date: string
): Promise<MedicineLog[]> => {
  // Check if medicine is active and not paused
  if (!medicine.active || medicine.paused) return [];

  // Check if date is within medicine schedule
  if (medicine.startDate > date) return [];
  if (medicine.endDate && medicine.endDate < date) return [];

  // Check if day of week matches (if specified)
  if (medicine.daysOfWeek && medicine.daysOfWeek.length > 0) {
    const dayOfWeek = new Date(date).getDay();
    if (!medicine.daysOfWeek.includes(dayOfWeek)) return [];
  }

  const logs: MedicineLog[] = [];
  const now = new Date();

  for (const time of medicine.times) {
    const logId = uuidv4();
    const [hours, minutes] = time.split(':').map(Number);
    const scheduledAt = new Date(`${date}T${time}:00`);

    const log: MedicineLog = {
      id: logId,
      medicineId: medicine.id,
      medicineName: medicine.name,
      userId,
      scheduledDate: date,
      scheduledTime: time,
      scheduledAt,
      status: 'pending',
      notificationSent: false,
      reminderCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    await db().collection(COLLECTIONS.MEDICINE_LOGS).doc(logId).set(log);
    logs.push(log);

    // Create reminder if notifications enabled
    if (medicine.notificationsEnabled) {
      await createReminder(log, medicine);
    }
  }

  logger.debug(`Generated ${logs.length} logs for medicine ${medicine.id} on ${date}`);

  return logs;
};

/**
 * Regenerate logs for a medicine (when times change)
 */
async function regenerateDailyLogs(
  userId: string,
  medicine: Medicine,
  date: string
): Promise<void> {
  // Delete existing pending logs for today
  const existingLogs = await db()
    .collection(COLLECTIONS.MEDICINE_LOGS)
    .where('medicineId', '==', medicine.id)
    .where('scheduledDate', '==', date)
    .where('status', '==', 'pending')
    .get();

  const batch = db().batch();
  existingLogs.docs.forEach((doc) => {
    batch.delete(doc.ref);
  });
  await batch.commit();

  // Generate new logs
  await generateDailyLogs(userId, medicine, date);
}

/**
 * Log medicine intake (taken/missed/skipped)
 */
export const logMedicineIntake = async (
  userId: string,
  medicineId: string,
  data: LogMedicineIntakeRequest
): Promise<MedicineLog> => {
  // Verify medicine belongs to user
  const medicine = await getMedicineById(userId, medicineId);

  const { scheduledDate, scheduledTime, status, notes, dosageTaken, sideEffects } = data;

  // Find existing log or create new
  const existingSnapshot = await db()
    .collection(COLLECTIONS.MEDICINE_LOGS)
    .where('medicineId', '==', medicineId)
    .where('scheduledDate', '==', scheduledDate)
    .where('scheduledTime', '==', scheduledTime)
    .limit(1)
    .get();

  const now = new Date();

  if (!existingSnapshot.empty) {
    // Update existing log
    const logRef = existingSnapshot.docs[0].ref;
    const updateData: Partial<MedicineLog> = {
      status,
      notes,
      dosageTaken,
      sideEffects,
      takenAt: status === 'taken' ? now : undefined,
      updatedAt: now,
    };

    await logRef.update(updateData);

    // Cancel any pending reminders if marked as taken/skipped
    if (['taken', 'skipped'].includes(status)) {
      await cancelLogReminders(existingSnapshot.docs[0].id);
    }

    return { id: existingSnapshot.docs[0].id, ...existingSnapshot.docs[0].data(), ...updateData } as MedicineLog;
  } else {
    // Create new log
    const logId = uuidv4();
    const scheduledAt = new Date(`${scheduledDate}T${scheduledTime}:00`);

    const log: MedicineLog = {
      id: logId,
      medicineId,
      medicineName: medicine.name,
      userId,
      scheduledDate,
      scheduledTime,
      scheduledAt,
      status,
      takenAt: status === 'taken' ? now : undefined,
      notes,
      dosageTaken,
      sideEffects,
      notificationSent: false,
      reminderCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    await db().collection(COLLECTIONS.MEDICINE_LOGS).doc(logId).set(log);

    return log;
  }
};

/**
 * Snooze a medicine reminder
 */
export const snoozeMedicineReminder = async (
  userId: string,
  logId: string,
  snoozeMinutes?: number
): Promise<MedicineLog> => {
  const logRef = db().collection(COLLECTIONS.MEDICINE_LOGS).doc(logId);
  const doc = await logRef.get();

  if (!doc.exists) {
    throw errors.notFound('Medicine log');
  }

  const log = { id: doc.id, ...doc.data() } as MedicineLog;

  if (log.userId !== userId) {
    throw errors.forbidden('You do not have access to this log');
  }

  // Get medicine for snooze duration
  const medicine = await getMedicineById(userId, log.medicineId);
  const snoozeMins = snoozeMinutes || medicine.snoozeMinutes || 10;

  const now = new Date();
  const snoozedUntil = new Date(now.getTime() + snoozeMins * 60 * 1000);

  const updateData: Partial<MedicineLog> = {
    status: 'snoozed',
    snoozedUntil,
    snoozeCount: (log.snoozeCount || 0) + 1,
    updatedAt: now,
  };

  await logRef.update(updateData);

  // Create new reminder for snooze time
  await createSnoozedReminder(log, snoozedUntil, medicine);

  logger.info(`Medicine log ${logId} snoozed for ${snoozeMins} minutes`);

  return { ...log, ...updateData } as MedicineLog;
};

/**
 * Get medicine logs for a specific date
 */
export const getMedicineLogs = async (
  userId: string,
  date: string
): Promise<MedicineLog[]> => {
  const snapshot = await db()
    .collection(COLLECTIONS.MEDICINE_LOGS)
    .where('userId', '==', userId)
    .where('scheduledDate', '==', date)
    .orderBy('scheduledTime', 'asc')
    .get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as MedicineLog[];
};

/**
 * Get today's medicine schedule with status
 */
export const getTodaySchedule = async (
  userId: string
): Promise<{ medicine: Medicine; log: MedicineLog }[]> => {
  const today = new Date().toISOString().split('T')[0];
  
  // Get active medicines
  const medicines = await getUserMedicines(userId, { activeOnly: true });
  const logs = await getMedicineLogs(userId, today);

  const schedule: { medicine: Medicine; log: MedicineLog }[] = [];

  for (const medicine of medicines) {
    // Check if this medicine should be taken today
    if (medicine.paused) continue;
    if (medicine.startDate > today) continue;
    if (medicine.endDate && medicine.endDate < today) continue;

    // Check day of week
    if (medicine.daysOfWeek && medicine.daysOfWeek.length > 0) {
      const dayOfWeek = new Date(today).getDay();
      if (!medicine.daysOfWeek.includes(dayOfWeek)) continue;
    }

    for (const time of medicine.times) {
      const log = logs.find(
        (l) => l.medicineId === medicine.id && l.scheduledTime === time
      );

      if (log) {
        schedule.push({ medicine, log });
      } else {
        // Generate log on-the-fly if not exists
        const [newLog] = await generateDailyLogs(userId, medicine, today);
        if (newLog && newLog.scheduledTime === time) {
          schedule.push({ medicine, log: newLog });
        }
      }
    }
  }

  // Sort by time
  schedule.sort((a, b) => a.log.scheduledTime.localeCompare(b.log.scheduledTime));

  return schedule;
};

/**
 * Get next upcoming dose
 */
export const getNextDose = async (
  userId: string
): Promise<{ medicine: Medicine; log: MedicineLog } | null> => {
  const schedule = await getTodaySchedule(userId);
  const now = new Date();
  const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

  // Find next pending/snoozed dose
  const nextDose = schedule.find(
    (item) => 
      ['pending', 'snoozed'].includes(item.log.status) && 
      item.log.scheduledTime >= currentTime
  );

  return nextDose || null;
};

/**
 * Mark missed medicines (called by scheduler)
 */
export const markMissedMedicines = async (): Promise<number> => {
  const now = new Date();
  const cutoffTime = new Date(now.getTime() - 60 * 60 * 1000); // 1 hour grace period

  // Find pending logs that are past their scheduled time + grace period
  const snapshot = await db()
    .collection(COLLECTIONS.MEDICINE_LOGS)
    .where('status', 'in', ['pending', 'snoozed'])
    .where('scheduledAt', '<', cutoffTime)
    .limit(500)
    .get();

  if (snapshot.empty) return 0;

  const batch = db().batch();
  snapshot.docs.forEach((doc) => {
    batch.update(doc.ref, {
      status: 'missed',
      updatedAt: now,
    });
  });

  await batch.commit();

  logger.info(`Marked ${snapshot.size} medicines as missed`);

  return snapshot.size;
};

/**
 * Get adherence statistics
 */
export const getAdherenceStats = async (
  userId: string,
  startDate: string,
  endDate: string
): Promise<{
  total: number;
  taken: number;
  missed: number;
  skipped: number;
  adherenceRate: number;
  byMedicine: Record<string, { taken: number; missed: number; rate: number }>;
}> => {
  const snapshot = await db()
    .collection(COLLECTIONS.MEDICINE_LOGS)
    .where('userId', '==', userId)
    .where('scheduledDate', '>=', startDate)
    .where('scheduledDate', '<=', endDate)
    .get();

  const logs = snapshot.docs.map((doc) => doc.data()) as MedicineLog[];

  const completedLogs = logs.filter((l) => l.status !== 'pending' && l.status !== 'snoozed');

  const stats = {
    total: completedLogs.length,
    taken: completedLogs.filter((l) => l.status === 'taken').length,
    missed: completedLogs.filter((l) => l.status === 'missed').length,
    skipped: completedLogs.filter((l) => l.status === 'skipped').length,
    adherenceRate: 0,
    byMedicine: {} as Record<string, { taken: number; missed: number; rate: number }>,
  };

  if (stats.total > 0) {
    stats.adherenceRate = Math.round((stats.taken / stats.total) * 100);
  }

  // Group by medicine
  for (const log of completedLogs) {
    if (!stats.byMedicine[log.medicineId]) {
      stats.byMedicine[log.medicineId] = { taken: 0, missed: 0, rate: 0 };
    }
    if (log.status === 'taken') {
      stats.byMedicine[log.medicineId].taken++;
    } else if (log.status === 'missed') {
      stats.byMedicine[log.medicineId].missed++;
    }
  }

  // Calculate per-medicine rates
  for (const medicineId of Object.keys(stats.byMedicine)) {
    const m = stats.byMedicine[medicineId];
    const total = m.taken + m.missed;
    m.rate = total > 0 ? Math.round((m.taken / total) * 100) : 0;
  }

  return stats;
};

// ===========================================
// REMINDER MANAGEMENT
// ===========================================

/**
 * Create a reminder for a medicine log
 */
async function createReminder(
  log: MedicineLog,
  medicine: Medicine
): Promise<MedicineReminder> {
  const reminderId = uuidv4();
  const now = new Date();

  // Calculate reminder time
  const reminderTime = new Date(log.scheduledAt);
  reminderTime.setMinutes(reminderTime.getMinutes() - medicine.reminderMinutesBefore);

  const reminder: MedicineReminder = {
    id: reminderId,
    logId: log.id,
    medicineId: medicine.id,
    medicineName: medicine.name,
    userId: log.userId,
    scheduledAt: log.scheduledAt,
    reminderTime,
    status: 'pending',
    retryCount: 0,
    createdAt: now,
  };

  await db().collection(COLLECTIONS.MEDICINE_REMINDERS).doc(reminderId).set(reminder);

  return reminder;
}

/**
 * Create a snoozed reminder
 */
async function createSnoozedReminder(
  log: MedicineLog,
  snoozedUntil: Date,
  medicine: Medicine
): Promise<MedicineReminder> {
  const reminderId = uuidv4();
  const now = new Date();

  const reminder: MedicineReminder = {
    id: reminderId,
    logId: log.id,
    medicineId: medicine.id,
    medicineName: medicine.name,
    userId: log.userId,
    scheduledAt: log.scheduledAt,
    reminderTime: snoozedUntil,
    status: 'pending',
    retryCount: 0,
    createdAt: now,
  };

  await db().collection(COLLECTIONS.MEDICINE_REMINDERS).doc(reminderId).set(reminder);

  return reminder;
}

/**
 * Cancel pending reminders for a medicine
 */
async function cancelPendingReminders(medicineId: string): Promise<void> {
  const snapshot = await db()
    .collection(COLLECTIONS.MEDICINE_REMINDERS)
    .where('medicineId', '==', medicineId)
    .where('status', '==', 'pending')
    .get();

  if (snapshot.empty) return;

  const batch = db().batch();
  snapshot.docs.forEach((doc) => {
    batch.update(doc.ref, { status: 'cancelled' });
  });
  await batch.commit();
}

/**
 * Cancel reminders for a specific log
 */
async function cancelLogReminders(logId: string): Promise<void> {
  const snapshot = await db()
    .collection(COLLECTIONS.MEDICINE_REMINDERS)
    .where('logId', '==', logId)
    .where('status', '==', 'pending')
    .get();

  if (snapshot.empty) return;

  const batch = db().batch();
  snapshot.docs.forEach((doc) => {
    batch.update(doc.ref, { status: 'cancelled' });
  });
  await batch.commit();
}

/**
 * Get pending reminders (for Cloud Function to process)
 */
export const getPendingReminders = async (
  windowMinutes: number = 5
): Promise<MedicineReminder[]> => {
  const now = new Date();
  const windowEnd = new Date(now.getTime() + windowMinutes * 60 * 1000);

  const snapshot = await db()
    .collection(COLLECTIONS.MEDICINE_REMINDERS)
    .where('status', '==', 'pending')
    .where('reminderTime', '<=', windowEnd)
    .orderBy('reminderTime', 'asc')
    .limit(100)
    .get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as MedicineReminder[];
};

/**
 * Mark reminder as sent
 */
export const markReminderSent = async (
  reminderId: string,
  error?: string
): Promise<void> => {
  const now = new Date();
  await db().collection(COLLECTIONS.MEDICINE_REMINDERS).doc(reminderId).update({
    status: error ? 'failed' : 'sent',
    processedAt: now,
    error,
  });

  // Also update the log
  const reminder = await db().collection(COLLECTIONS.MEDICINE_REMINDERS).doc(reminderId).get();
  if (reminder.exists) {
    const data = reminder.data() as MedicineReminder;
    await db().collection(COLLECTIONS.MEDICINE_LOGS).doc(data.logId).update({
      notificationSent: true,
      notificationSentAt: now,
      reminderCount: FieldValue.increment(1),
    });
  }
};
