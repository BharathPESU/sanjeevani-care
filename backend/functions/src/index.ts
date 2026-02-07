// ===========================================
// Cloud Functions for Medicine Reminders
// ===========================================
// Deploy these as Firebase Cloud Functions with Cloud Scheduler triggers

import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

admin.initializeApp();

const db = admin.firestore();
const messaging = admin.messaging();

// Collection names
const COLLECTIONS = {
  MEDICINES: 'medicines',
  MEDICINE_LOGS: 'medicineLogs',
  MEDICINE_REMINDERS: 'medicineReminders',
  NOTIFICATION_PREFERENCES: 'notificationPreferences',
  PROFILES: 'profiles',
};

// ===========================================
// Types
// ===========================================

interface MedicineReminder {
  id: string;
  userId: string;
  medicineId: string;
  logId: string;
  medicineName: string;
  dosage: string;
  scheduledFor: Date;
  status: 'pending' | 'sent' | 'failed';
  retryCount: number;
  createdAt: Date;
}

interface NotificationPreferences {
  userId: string;
  fcmTokens: string[];
  medicineReminders: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  timezone: string;
}

// ===========================================
// SCHEDULED FUNCTIONS
// ===========================================

/**
 * Process pending medicine reminders every minute
 * Cloud Scheduler: every 1 minute
 */
export const processMedicineReminders = functions.pubsub
  .schedule('every 1 minutes')
  .onRun(async (context) => {
    const now = new Date();
    console.log(`Processing reminders at ${now.toISOString()}`);

    try {
      // Get pending reminders that are due
      const snapshot = await db
        .collection(COLLECTIONS.MEDICINE_REMINDERS)
        .where('status', '==', 'pending')
        .where('scheduledFor', '<=', now)
        .limit(100)
        .get();

      if (snapshot.empty) {
        console.log('No pending reminders');
        return null;
      }

      console.log(`Processing ${snapshot.size} reminders`);

      const batch = db.batch();
      const sendPromises: Promise<void>[] = [];

      for (const doc of snapshot.docs) {
        const reminder = { id: doc.id, ...doc.data() } as MedicineReminder;

        sendPromises.push(
          sendReminderNotification(reminder)
            .then(() => {
              batch.update(doc.ref, {
                status: 'sent',
                processedAt: now,
              });
            })
            .catch((error) => {
              console.error(`Failed to send reminder ${reminder.id}:`, error);
              if (reminder.retryCount < 3) {
                // Retry in 5 minutes
                const retryAt = new Date(now.getTime() + 5 * 60 * 1000);
                batch.update(doc.ref, {
                  retryCount: reminder.retryCount + 1,
                  scheduledFor: retryAt,
                  lastError: error.message,
                });
              } else {
                batch.update(doc.ref, {
                  status: 'failed',
                  processedAt: now,
                  error: error.message,
                });
              }
            })
        );
      }

      await Promise.all(sendPromises);
      await batch.commit();

      console.log('Reminders processed successfully');
      return null;
    } catch (error) {
      console.error('Error processing reminders:', error);
      throw error;
    }
  });

/**
 * Generate daily medicine logs at midnight
 * Cloud Scheduler: every day at 00:05
 */
export const generateDailyMedicineLogs = functions.pubsub
  .schedule('5 0 * * *')
  .timeZone('Asia/Kolkata')
  .onRun(async (context) => {
    const today = new Date().toISOString().split('T')[0];
    console.log(`Generating logs for ${today}`);

    try {
      // Get all active medicines
      const medicinesSnapshot = await db
        .collection(COLLECTIONS.MEDICINES)
        .where('active', '==', true)
        .where('paused', '==', false)
        .get();

      if (medicinesSnapshot.empty) {
        console.log('No active medicines');
        return null;
      }

      console.log(`Processing ${medicinesSnapshot.size} medicines`);

      let logsCreated = 0;
      let remindersCreated = 0;

      for (const medicineDoc of medicinesSnapshot.docs) {
        const medicine = medicineDoc.data();
        
        // Check if medicine is still valid
        if (medicine.endDate && medicine.endDate < today) {
          continue;
        }
        if (medicine.startDate > today) {
          continue;
        }

        // Check day of week
        if (medicine.daysOfWeek && medicine.daysOfWeek.length > 0) {
          const dayOfWeek = new Date().getDay();
          if (!medicine.daysOfWeek.includes(dayOfWeek)) {
            continue;
          }
        }

        // Generate logs for each scheduled time
        for (const time of medicine.times) {
          const logId = `${medicineDoc.id}_${today}_${time.replace(':', '')}`;
          
          // Check if log already exists
          const existingLog = await db
            .collection(COLLECTIONS.MEDICINE_LOGS)
            .doc(logId)
            .get();

          if (existingLog.exists) {
            continue;
          }

          const [hours, minutes] = time.split(':').map(Number);
          const scheduledAt = new Date();
          scheduledAt.setHours(hours, minutes, 0, 0);

          const log = {
            id: logId,
            medicineId: medicineDoc.id,
            medicineName: medicine.name,
            userId: medicine.userId,
            scheduledDate: today,
            scheduledTime: time,
            scheduledAt,
            status: 'pending',
            notificationSent: false,
            reminderCount: 0,
            createdAt: new Date(),
          };

          await db.collection(COLLECTIONS.MEDICINE_LOGS).doc(logId).set(log);
          logsCreated++;

          // Create reminder if notifications enabled
          if (medicine.notificationsEnabled !== false) {
            const reminderMinutes = medicine.reminderMinutesBefore || 5;
            const reminderTime = new Date(scheduledAt.getTime() - reminderMinutes * 60 * 1000);

            if (reminderTime > new Date()) {
              const reminderId = `${logId}_reminder`;
              const reminder = {
                id: reminderId,
                userId: medicine.userId,
                medicineId: medicineDoc.id,
                logId,
                medicineName: medicine.name,
                dosage: medicine.dosage,
                scheduledFor: reminderTime,
                status: 'pending',
                retryCount: 0,
                createdAt: new Date(),
              };

              await db.collection(COLLECTIONS.MEDICINE_REMINDERS).doc(reminderId).set(reminder);
              remindersCreated++;
            }
          }
        }
      }

      console.log(`Created ${logsCreated} logs and ${remindersCreated} reminders`);
      return null;
    } catch (error) {
      console.error('Error generating daily logs:', error);
      throw error;
    }
  });

/**
 * Mark missed medicines every hour
 * Cloud Scheduler: every 1 hour
 */
export const markMissedMedicines = functions.pubsub
  .schedule('every 1 hours')
  .onRun(async (context) => {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    console.log(`Marking missed medicines older than ${oneHourAgo.toISOString()}`);

    try {
      const snapshot = await db
        .collection(COLLECTIONS.MEDICINE_LOGS)
        .where('status', '==', 'pending')
        .where('scheduledAt', '<', oneHourAgo)
        .limit(500)
        .get();

      if (snapshot.empty) {
        console.log('No medicines to mark as missed');
        return null;
      }

      console.log(`Marking ${snapshot.size} medicines as missed`);

      const batch = db.batch();
      snapshot.docs.forEach((doc) => {
        batch.update(doc.ref, {
          status: 'missed',
          updatedAt: now,
        });
      });

      await batch.commit();
      console.log('Marked medicines as missed successfully');
      return null;
    } catch (error) {
      console.error('Error marking missed medicines:', error);
      throw error;
    }
  });

/**
 * Cleanup old reminders (older than 7 days)
 * Cloud Scheduler: every day at 02:00
 */
export const cleanupOldReminders = functions.pubsub
  .schedule('0 2 * * *')
  .timeZone('Asia/Kolkata')
  .onRun(async (context) => {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    console.log(`Cleaning up reminders older than ${sevenDaysAgo.toISOString()}`);

    try {
      const snapshot = await db
        .collection(COLLECTIONS.MEDICINE_REMINDERS)
        .where('status', 'in', ['sent', 'failed'])
        .where('createdAt', '<', sevenDaysAgo)
        .limit(500)
        .get();

      if (snapshot.empty) {
        console.log('No old reminders to clean up');
        return null;
      }

      const batch = db.batch();
      snapshot.docs.forEach((doc) => {
        batch.delete(doc.ref);
      });

      await batch.commit();
      console.log(`Deleted ${snapshot.size} old reminders`);
      return null;
    } catch (error) {
      console.error('Error cleaning up reminders:', error);
      throw error;
    }
  });

// ===========================================
// HELPER FUNCTIONS
// ===========================================

async function sendReminderNotification(reminder: MedicineReminder): Promise<void> {
  // Get user's notification preferences
  const prefsDoc = await db
    .collection(COLLECTIONS.NOTIFICATION_PREFERENCES)
    .doc(reminder.userId)
    .get();

  if (!prefsDoc.exists) {
    throw new Error('User has no notification preferences');
  }

  const prefs = prefsDoc.data() as NotificationPreferences;

  if (!prefs.medicineReminders) {
    throw new Error('User has disabled medicine reminders');
  }

  if (!prefs.fcmTokens || prefs.fcmTokens.length === 0) {
    throw new Error('User has no FCM tokens');
  }

  // Check quiet hours
  if (prefs.quietHoursEnabled && prefs.quietHoursStart && prefs.quietHoursEnd) {
    const now = new Date();
    const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    
    if (isInQuietHours(currentTime, prefs.quietHoursStart, prefs.quietHoursEnd)) {
      throw new Error('Within quiet hours');
    }
  }

  // Send notification to all tokens
  const message = {
    notification: {
      title: '💊 Medicine Reminder',
      body: `Time to take ${reminder.medicineName} (${reminder.dosage})`,
    },
    data: {
      type: 'medicine_reminder',
      medicineId: reminder.medicineId,
      logId: reminder.logId,
      medicineName: reminder.medicineName,
      dosage: reminder.dosage,
    },
    android: {
      priority: 'high' as const,
      notification: {
        channelId: 'medicine_reminders',
        priority: 'high' as const,
        sound: 'default',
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
    tokens: prefs.fcmTokens,
  };

  const response = await messaging.sendEachForMulticast(message);

  // Clean up invalid tokens
  if (response.failureCount > 0) {
    const tokensToRemove: string[] = [];
    response.responses.forEach((resp, idx) => {
      if (!resp.success) {
        const errorCode = resp.error?.code;
        if (
          errorCode === 'messaging/invalid-registration-token' ||
          errorCode === 'messaging/registration-token-not-registered'
        ) {
          tokensToRemove.push(prefs.fcmTokens[idx]);
        }
      }
    });

    if (tokensToRemove.length > 0) {
      await db
        .collection(COLLECTIONS.NOTIFICATION_PREFERENCES)
        .doc(reminder.userId)
        .update({
          fcmTokens: admin.firestore.FieldValue.arrayRemove(...tokensToRemove),
        });
    }
  }

  if (response.successCount === 0) {
    throw new Error('Failed to send to any device');
  }

  console.log(`Sent notification to ${response.successCount} devices`);
}

function isInQuietHours(current: string, start: string, end: string): boolean {
  if (start <= end) {
    return current >= start && current <= end;
  } else {
    // Quiet hours span midnight
    return current >= start || current <= end;
  }
}

// ===========================================
// HTTP TRIGGER (for manual testing)
// ===========================================

export const triggerDailyLogs = functions.https.onRequest(async (req, res) => {
  // Simple auth check
  const authHeader = req.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).send('Unauthorized');
    return;
  }

  try {
    await generateDailyMedicineLogs.run();
    res.status(200).send('Daily logs generated');
  } catch (error) {
    console.error('Error:', error);
    res.status(500).send('Error generating logs');
  }
});

export const triggerProcessReminders = functions.https.onRequest(async (req, res) => {
  const authHeader = req.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).send('Unauthorized');
    return;
  }

  try {
    await processMedicineReminders.run();
    res.status(200).send('Reminders processed');
  } catch (error) {
    console.error('Error:', error);
    res.status(500).send('Error processing reminders');
  }
});
