// ===========================================
// Reminder Service
// ===========================================
// Handles notification delivery for medicine reminders

import { getFirestore, COLLECTIONS } from '../config/firebase';
import { 
  MedicineReminder, 
  NotificationPreferences,
  Medicine 
} from '../types';
import { logger } from '../utils/logger';
import * as admin from 'firebase-admin';
import * as medicineService from './medicineService';

const db = () => getFirestore();

// ===========================================
// NOTIFICATION PREFERENCES
// ===========================================

/**
 * Get user's notification preferences
 */
export const getNotificationPreferences = async (
  userId: string
): Promise<NotificationPreferences | null> => {
  const doc = await db()
    .collection(COLLECTIONS.NOTIFICATION_PREFERENCES)
    .doc(userId)
    .get();

  if (!doc.exists) {
    return null;
  }

  return doc.data() as NotificationPreferences;
};

/**
 * Update notification preferences
 */
export const updateNotificationPreferences = async (
  userId: string,
  updates: Partial<NotificationPreferences>
): Promise<NotificationPreferences> => {
  const prefRef = db().collection(COLLECTIONS.NOTIFICATION_PREFERENCES).doc(userId);
  const doc = await prefRef.get();

  const now = new Date();

  if (doc.exists) {
    await prefRef.update({
      ...updates,
      updatedAt: now,
    });
  } else {
    const defaults: NotificationPreferences = {
      userId,
      fcmTokens: [],
      medicineReminders: true,
      appointmentReminders: true,
      healthTips: false,
      quietHoursEnabled: false,
      timezone: 'Asia/Kolkata',
      updatedAt: now,
    };
    await prefRef.set({ ...defaults, ...updates });
  }

  const updated = await prefRef.get();
  return updated.data() as NotificationPreferences;
};

/**
 * Register FCM token for user
 */
export const registerFcmToken = async (
  userId: string,
  token: string
): Promise<void> => {
  const prefRef = db().collection(COLLECTIONS.NOTIFICATION_PREFERENCES).doc(userId);
  const doc = await prefRef.get();

  if (doc.exists) {
    const prefs = doc.data() as NotificationPreferences;
    if (!prefs.fcmTokens.includes(token)) {
      await prefRef.update({
        fcmTokens: admin.firestore.FieldValue.arrayUnion(token),
        updatedAt: new Date(),
      });
    }
  } else {
    await prefRef.set({
      userId,
      fcmTokens: [token],
      medicineReminders: true,
      appointmentReminders: true,
      healthTips: false,
      quietHoursEnabled: false,
      timezone: 'Asia/Kolkata',
      updatedAt: new Date(),
    });
  }

  logger.debug(`FCM token registered for user ${userId}`);
};

/**
 * Remove FCM token
 */
export const removeFcmToken = async (
  userId: string,
  token: string
): Promise<void> => {
  await db()
    .collection(COLLECTIONS.NOTIFICATION_PREFERENCES)
    .doc(userId)
    .update({
      fcmTokens: admin.firestore.FieldValue.arrayRemove(token),
      updatedAt: new Date(),
    });
};

// ===========================================
// NOTIFICATION SENDING
// ===========================================

interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
  imageUrl?: string;
}

/**
 * Send push notification to user
 */
export const sendPushNotification = async (
  userId: string,
  payload: NotificationPayload
): Promise<{ success: boolean; error?: string }> => {
  try {
    const prefs = await getNotificationPreferences(userId);

    if (!prefs || prefs.fcmTokens.length === 0) {
      return { success: false, error: 'No FCM tokens registered' };
    }

    // Check quiet hours
    if (prefs.quietHoursEnabled && isQuietHours(prefs)) {
      logger.debug(`Skipping notification for user ${userId} - quiet hours`);
      return { success: false, error: 'Quiet hours active' };
    }

    const message: admin.messaging.MulticastMessage = {
      tokens: prefs.fcmTokens,
      notification: {
        title: payload.title,
        body: payload.body,
        imageUrl: payload.imageUrl,
      },
      data: payload.data,
      android: {
        priority: 'high',
        notification: {
          channelId: 'medicine_reminders',
          priority: 'high',
          defaultSound: true,
          defaultVibrateTimings: true,
        },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            badge: 1,
          },
        },
      },
    };

    const response = await admin.messaging().sendEachForMulticast(message);

    // Clean up invalid tokens
    if (response.failureCount > 0) {
      const invalidTokens: string[] = [];
      response.responses.forEach((resp, idx) => {
        if (!resp.success) {
          const error = resp.error;
          if (
            error?.code === 'messaging/invalid-registration-token' ||
            error?.code === 'messaging/registration-token-not-registered'
          ) {
            invalidTokens.push(prefs.fcmTokens[idx]);
          }
        }
      });

      // Remove invalid tokens
      for (const token of invalidTokens) {
        await removeFcmToken(userId, token);
      }
    }

    logger.info(`Notification sent to user ${userId}: ${response.successCount}/${prefs.fcmTokens.length} succeeded`);

    return { success: response.successCount > 0 };
  } catch (error: any) {
    logger.error(`Failed to send notification to user ${userId}:`, error.message);
    return { success: false, error: error.message };
  }
};

/**
 * Check if current time is within quiet hours
 */
function isQuietHours(prefs: NotificationPreferences): boolean {
  if (!prefs.quietHoursStart || !prefs.quietHoursEnd) {
    return false;
  }

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const [startH, startM] = prefs.quietHoursStart.split(':').map(Number);
  const [endH, endM] = prefs.quietHoursEnd.split(':').map(Number);

  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  if (startMinutes <= endMinutes) {
    // Normal case: e.g., 22:00 - 07:00
    return currentMinutes >= startMinutes || currentMinutes < endMinutes;
  } else {
    // Overnight case: e.g., 22:00 - 07:00
    return currentMinutes >= startMinutes || currentMinutes < endMinutes;
  }
}

// ===========================================
// MEDICINE REMINDER PROCESSING
// ===========================================

/**
 * Process pending medicine reminders
 * Called by Cloud Scheduler every minute
 */
export const processPendingReminders = async (): Promise<{
  processed: number;
  sent: number;
  failed: number;
}> => {
  const reminders = await medicineService.getPendingReminders(2); // 2 minute window

  const stats = { processed: 0, sent: 0, failed: 0 };

  for (const reminder of reminders) {
    stats.processed++;

    try {
      const prefs = await getNotificationPreferences(reminder.userId);

      if (!prefs?.medicineReminders) {
        await medicineService.markReminderSent(reminder.id, 'Notifications disabled');
        continue;
      }

      const result = await sendPushNotification(reminder.userId, {
        title: '💊 Medicine Reminder',
        body: `Time to take ${reminder.medicineName}`,
        data: {
          type: 'medicine_reminder',
          logId: reminder.logId,
          medicineId: reminder.medicineId,
          action: 'open_medicine',
        },
      });

      if (result.success) {
        await medicineService.markReminderSent(reminder.id);
        stats.sent++;
      } else {
        // Retry logic
        if (reminder.retryCount < 3) {
          await db().collection(COLLECTIONS.MEDICINE_REMINDERS).doc(reminder.id).update({
            retryCount: reminder.retryCount + 1,
            reminderTime: new Date(Date.now() + 5 * 60 * 1000), // Retry in 5 mins
          });
        } else {
          await medicineService.markReminderSent(reminder.id, result.error);
          stats.failed++;
        }
      }
    } catch (error: any) {
      await medicineService.markReminderSent(reminder.id, error.message);
      stats.failed++;
    }
  }

  if (stats.processed > 0) {
    logger.info(`Processed ${stats.processed} reminders: ${stats.sent} sent, ${stats.failed} failed`);
  }

  return stats;
};

// ===========================================
// DAILY LOG GENERATION
// ===========================================

/**
 * Generate daily logs for all users
 * Called by Cloud Scheduler at midnight
 */
export const generateDailyLogsForAllUsers = async (): Promise<number> => {
  const today = new Date().toISOString().split('T')[0];

  // Get all active medicines
  const snapshot = await db()
    .collection(COLLECTIONS.MEDICINES)
    .where('active', '==', true)
    .where('paused', '==', false)
    .get();

  let logsGenerated = 0;

  for (const doc of snapshot.docs) {
    const medicine = { id: doc.id, ...doc.data() } as Medicine;

    try {
      const logs = await medicineService.generateDailyLogs(
        medicine.userId,
        medicine,
        today
      );
      logsGenerated += logs.length;
    } catch (error: any) {
      logger.error(`Failed to generate logs for medicine ${medicine.id}:`, error.message);
    }
  }

  logger.info(`Generated ${logsGenerated} medicine logs for ${today}`);

  return logsGenerated;
};

/**
 * Mark missed medicines for all users
 * Called by Cloud Scheduler every hour
 */
export const markAllMissedMedicines = async (): Promise<number> => {
  return medicineService.markMissedMedicines();
};
