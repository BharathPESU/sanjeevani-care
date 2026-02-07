// ===========================================
// Appointment Routes
// ===========================================

import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import * as appointmentService from '../services/appointmentService';
import { sendSuccess, sendError, errors } from '../utils/errors';
import { 
  validate, 
  createAppointmentSchema, 
  updateAppointmentSchema,
  rescheduleAppointmentSchema,
  cancelAppointmentSchema 
} from '../utils/validators';
import { logger } from '../utils/logger';

const router = Router();

// All routes require authentication
router.use(authenticate);

// ===========================================
// BOOKING ENDPOINTS
// ===========================================

/**
 * POST /api/appointments
 * Book a new appointment
 */
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = validate(createAppointmentSchema, req.body);
    const appointment = await appointmentService.createAppointment(req.user!.uid, data);
    
    logger.info(`Appointment booked: ${appointment.id} by user ${req.user!.uid}`);
    
    sendSuccess(res, appointment, 'Appointment booked successfully', 201);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/appointments/:appointmentId/reschedule
 * Reschedule an existing appointment
 */
router.post('/:appointmentId/reschedule', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = validate(rescheduleAppointmentSchema, req.body);
    const appointment = await appointmentService.rescheduleAppointment(
      req.user!.uid,
      req.params.appointmentId,
      data
    );
    
    sendSuccess(res, appointment, 'Appointment rescheduled successfully');
  } catch (error) {
    next(error);
  }
});

// ===========================================
// FETCH ENDPOINTS
// ===========================================

/**
 * GET /api/appointments
 * Get user's appointments with filters
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status, upcoming, past, limit } = req.query;
    
    const appointments = await appointmentService.getUserAppointments(
      req.user!.uid,
      {
        status: status as any,
        upcoming: upcoming === 'true',
        past: past === 'true',
        limit: limit ? parseInt(limit as string, 10) : undefined,
      }
    );
    
    sendSuccess(res, { appointments, count: appointments.length });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/appointments/upcoming
 * Get upcoming appointments (next 7 days by default)
 */
router.get('/upcoming', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const days = req.query.days ? parseInt(req.query.days as string, 10) : 7;
    const appointments = await appointmentService.getUpcomingAppointments(req.user!.uid, days);
    
    sendSuccess(res, { appointments, count: appointments.length });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/appointments/upcoming-count
 * Get count of upcoming appointments
 */
router.get('/upcoming-count', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const count = await appointmentService.getUpcomingCount(req.user!.uid);
    sendSuccess(res, { count });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/appointments/stats
 * Get patient's appointment statistics
 */
router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await appointmentService.getPatientStats(req.user!.uid);
    sendSuccess(res, { stats });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/appointments/slots/:doctorId
 * Get available slots for a doctor on a date
 */
router.get('/slots/:doctorId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { doctorId } = req.params;
    const { date } = req.query;

    if (!date || typeof date !== 'string') {
      return sendError(res, errors.badRequest('Date query parameter is required (YYYY-MM-DD)'));
    }

    const slots = await appointmentService.getAvailableSlots(doctorId, date);
    
    sendSuccess(res, { slots, count: slots.length, date, doctorId });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/appointments/available-dates/:doctorId
 * Get dates with available slots for a doctor
 */
router.get('/available-dates/:doctorId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { doctorId } = req.params;
    const days = req.query.days ? parseInt(req.query.days as string, 10) : 14;

    const dates = await appointmentService.getAvailableDates(doctorId, days);
    
    sendSuccess(res, { dates, count: dates.length, doctorId });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/appointments/:appointmentId
 * Get appointment details
 */
router.get('/:appointmentId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const appointment = await appointmentService.getAppointmentById(
      req.user!.uid,
      req.params.appointmentId
    );
    sendSuccess(res, { appointment });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// UPDATE ENDPOINTS
// ===========================================

/**
 * PATCH /api/appointments/:appointmentId
 * Update appointment details (notes, symptoms, type)
 */
router.patch('/:appointmentId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = validate(updateAppointmentSchema, req.body);
    const appointment = await appointmentService.updateAppointment(
      req.user!.uid,
      req.params.appointmentId,
      data
    );
    sendSuccess(res, { appointment }, 'Appointment updated');
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/appointments/:appointmentId/cancel
 * Cancel an appointment
 */
router.post('/:appointmentId/cancel', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { reason } = cancelAppointmentSchema.parse(req.body || {});
    
    const appointment = await appointmentService.cancelAppointment(
      req.user!.uid,
      req.params.appointmentId,
      reason
    );
    sendSuccess(res, { appointment }, 'Appointment cancelled');
  } catch (error) {
    next(error);
  }
});

export default router;
