// ===========================================
// Doctor Routes
// ===========================================

import { Router, Request, Response, NextFunction } from 'express';
import { optionalAuth } from '../middleware/auth';
import * as doctorService from '../services/doctorService';
import { sendSuccess, sendError } from '../utils/errors';
import { validate, searchDoctorsSchema } from '../utils/validators';

const router = Router();

// Most doctor routes don't require auth (public data)
router.use(optionalAuth);

/**
 * GET /api/doctors
 * Search and filter doctors
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const params = validate(searchDoctorsSchema, {
      query: req.query.query,
      specialty: req.query.specialty,
      available: req.query.available === 'true' ? true : req.query.available === 'false' ? false : undefined,
      minRating: req.query.minRating ? parseFloat(req.query.minRating as string) : undefined,
      page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
      limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 10,
    });

    const result = await doctorService.searchDoctors(params);
    
    res.json({
      success: true,
      data: result.doctors,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/doctors/specialties
 * Get all available specialties
 */
router.get('/specialties', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const specialties = await doctorService.getSpecialties();
    sendSuccess(res, specialties);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/doctors/:doctorId
 * Get doctor details
 */
router.get('/:doctorId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doctor = await doctorService.getDoctorById(req.params.doctorId);
    sendSuccess(res, doctor);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/doctors/:doctorId/slots
 * Get available slots for a doctor on a date
 */
router.get('/:doctorId/slots', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { date } = req.query;
    
    if (!date) {
      res.status(400).json({
        success: false,
        error: 'Date is required (query param: date=YYYY-MM-DD)',
      });
      return;
    }

    const slots = await doctorService.getAvailableSlots(
      req.params.doctorId,
      date as string
    );
    
    sendSuccess(res, slots);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/doctors/seed
 * Seed sample doctors (DEV ONLY)
 */
router.post('/seed', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      res.status(403).json({
        success: false,
        error: 'Not allowed in production',
      });
      return;
    }

    await doctorService.seedDoctors();
    sendSuccess(res, null, 'Doctors seeded successfully');
  } catch (error) {
    next(error);
  }
});

export default router;
