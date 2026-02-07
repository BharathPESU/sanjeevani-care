// ===========================================
// Medicine Routes
// ===========================================

import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import * as medicineService from '../services/medicineService';
import * as reminderService from '../services/reminderService';
import { sendSuccess, sendError, errors } from '../utils/errors';
import { z } from 'zod';
import { logger } from '../utils/logger';

const router = Router();

// All routes require authentication
router.use(authenticate);

// ===========================================
// Validation Schemas
// ===========================================

const addMedicineSchema = z.object({
  name: z.string().min(1).max(200),
  genericName: z.string().max(200).optional(),
  dosage: z.string().min(1).max(100),
  dosageUnit: z.enum(['mg', 'ml', 'g', 'units', 'drops', 'puffs']).optional(),
  type: z.enum(['pill', 'syrup', 'injection', 'drops', 'cream', 'inhaler', 'patch', 'spray']),
  frequency: z.enum(['once', 'twice', 'thrice', 'four-times', 'custom', 'as-needed']),
  times: z.array(z.string().regex(/^\d{2}:\d{2}$/, 'Time must be in HH:mm format')).min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  daysOfWeek: z.array(z.number().min(0).max(6)).optional(),
  instructions: z.string().max(500).optional(),
  prescribedBy: z.string().max(100).optional(),
  prescriptionId: z.string().optional(),
  refillReminder: z.boolean().optional(),
  refillDate: z.string().optional(),
  quantity: z.number().positive().optional(),
  quantityUnit: z.string().max(50).optional(),
  notificationsEnabled: z.boolean().optional(),
  reminderMinutesBefore: z.number().min(0).max(60).optional(),
  snoozeMinutes: z.number().min(1).max(60).optional(),
});

const logIntakeSchema = z.object({
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  scheduledTime: z.string().regex(/^\d{2}:\d{2}$/),
  status: z.enum(['taken', 'missed', 'skipped']),
  notes: z.string().max(500).optional(),
  dosageTaken: z.string().max(100).optional(),
  sideEffects: z.array(z.string().max(100)).optional(),
});

const notificationPrefsSchema = z.object({
  medicineReminders: z.boolean().optional(),
  appointmentReminders: z.boolean().optional(),
  healthTips: z.boolean().optional(),
  quietHoursEnabled: z.boolean().optional(),
  quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  timezone: z.string().optional(),
});

// ===========================================
// MEDICINE CRUD
// ===========================================

/**
 * POST /api/medicines
 * Add a new medicine
 */
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = addMedicineSchema.safeParse(req.body);
    if (!validation.success) {
      return sendError(res, errors.badRequest(validation.error.errors[0].message));
    }

    const medicine = await medicineService.addMedicine(req.user!.uid, validation.data);
    
    logger.info(`Medicine ${medicine.id} added by user ${req.user!.uid}`);
    
    sendSuccess(res, { medicine }, 'Medicine added successfully', 201);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/medicines
 * Get user's medicines
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const activeOnly = req.query.active !== 'false';
    const includeExpired = req.query.expired === 'true';
    
    const medicines = await medicineService.getUserMedicines(req.user!.uid, {
      activeOnly,
      includeExpired,
    });
    
    sendSuccess(res, { medicines, count: medicines.length });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/medicines/today
 * Get today's medicine schedule
 */
router.get('/today', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schedule = await medicineService.getTodaySchedule(req.user!.uid);
    
    // Group by status for easier frontend rendering
    const pending = schedule.filter((s) => s.log.status === 'pending');
    const taken = schedule.filter((s) => s.log.status === 'taken');
    const missed = schedule.filter((s) => s.log.status === 'missed');
    const snoozed = schedule.filter((s) => s.log.status === 'snoozed');
    
    sendSuccess(res, {
      schedule,
      summary: {
        total: schedule.length,
        pending: pending.length,
        taken: taken.length,
        missed: missed.length,
        snoozed: snoozed.length,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/medicines/next-dose
 * Get next upcoming dose
 */
router.get('/next-dose', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const nextDose = await medicineService.getNextDose(req.user!.uid);
    sendSuccess(res, { nextDose });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/medicines/stats
 * Get adherence statistics
 */
router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { startDate, endDate } = req.query;
    
    // Default to last 7 days
    const end = endDate as string || new Date().toISOString().split('T')[0];
    const start = startDate as string || (() => {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      return d.toISOString().split('T')[0];
    })();

    const stats = await medicineService.getAdherenceStats(req.user!.uid, start, end);
    
    sendSuccess(res, { stats, period: { startDate: start, endDate: end } });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/medicines/logs/:date
 * Get medicine logs for a date
 */
router.get('/logs/:date', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { date } = req.params;
    
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return sendError(res, errors.badRequest('Date must be in YYYY-MM-DD format'));
    }

    const logs = await medicineService.getMedicineLogs(req.user!.uid, date);
    
    sendSuccess(res, { logs, count: logs.length, date });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/medicines/:medicineId
 * Get medicine details
 */
router.get('/:medicineId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const medicine = await medicineService.getMedicineById(
      req.user!.uid,
      req.params.medicineId
    );
    sendSuccess(res, { medicine });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/medicines/:medicineId
 * Update medicine
 */
router.put('/:medicineId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = addMedicineSchema.partial().safeParse(req.body);
    if (!validation.success) {
      return sendError(res, errors.badRequest(validation.error.errors[0].message));
    }

    const medicine = await medicineService.updateMedicine(
      req.user!.uid,
      req.params.medicineId,
      validation.data
    );
    
    sendSuccess(res, { medicine }, 'Medicine updated');
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/medicines/:medicineId/pause
 * Pause medicine temporarily
 */
router.post('/:medicineId/pause', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { pauseUntil } = req.body;
    
    const medicine = await medicineService.pauseMedicine(
      req.user!.uid,
      req.params.medicineId,
      pauseUntil
    );
    
    sendSuccess(res, { medicine }, 'Medicine paused');
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/medicines/:medicineId/resume
 * Resume paused medicine
 */
router.post('/:medicineId/resume', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const medicine = await medicineService.resumeMedicine(
      req.user!.uid,
      req.params.medicineId
    );
    
    sendSuccess(res, { medicine }, 'Medicine resumed');
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/medicines/:medicineId
 * Delete medicine
 */
router.delete('/:medicineId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await medicineService.deleteMedicine(req.user!.uid, req.params.medicineId);
    sendSuccess(res, null, 'Medicine deleted');
  } catch (error) {
    next(error);
  }
});

// ===========================================
// MEDICINE LOGGING
// ===========================================

/**
 * POST /api/medicines/:medicineId/log
 * Log medicine intake (taken/missed/skipped)
 */
router.post('/:medicineId/log', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = logIntakeSchema.safeParse(req.body);
    if (!validation.success) {
      return sendError(res, errors.badRequest(validation.error.errors[0].message));
    }

    const log = await medicineService.logMedicineIntake(
      req.user!.uid,
      req.params.medicineId,
      validation.data
    );
    
    sendSuccess(res, { log }, `Medicine marked as ${validation.data.status}`, 201);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/medicines/logs/:logId/snooze
 * Snooze a medicine reminder
 */
router.post('/logs/:logId/snooze', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { minutes } = req.body;
    
    const log = await medicineService.snoozeMedicineReminder(
      req.user!.uid,
      req.params.logId,
      minutes
    );
    
    sendSuccess(res, { log }, `Reminder snoozed for ${minutes || 10} minutes`);
  } catch (error) {
    next(error);
  }
});

// ===========================================
// NOTIFICATION PREFERENCES
// ===========================================

/**
 * GET /api/medicines/notifications/preferences
 * Get notification preferences
 */
router.get('/notifications/preferences', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const prefs = await reminderService.getNotificationPreferences(req.user!.uid);
    sendSuccess(res, { preferences: prefs });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/medicines/notifications/preferences
 * Update notification preferences
 */
router.put('/notifications/preferences', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = notificationPrefsSchema.safeParse(req.body);
    if (!validation.success) {
      return sendError(res, errors.badRequest(validation.error.errors[0].message));
    }

    const prefs = await reminderService.updateNotificationPreferences(
      req.user!.uid,
      validation.data
    );
    
    sendSuccess(res, { preferences: prefs }, 'Preferences updated');
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/medicines/notifications/register-token
 * Register FCM token for push notifications
 */
router.post('/notifications/register-token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token } = req.body;
    
    if (!token || typeof token !== 'string') {
      return sendError(res, errors.badRequest('FCM token is required'));
    }

    await reminderService.registerFcmToken(req.user!.uid, token);
    
    sendSuccess(res, null, 'FCM token registered');
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/medicines/notifications/remove-token
 * Remove FCM token
 */
router.delete('/notifications/remove-token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token } = req.body;
    
    if (!token) {
      return sendError(res, errors.badRequest('FCM token is required'));
    }

    await reminderService.removeFcmToken(req.user!.uid, token);
    
    sendSuccess(res, null, 'FCM token removed');
  } catch (error) {
    next(error);
  }
});

export default router;
