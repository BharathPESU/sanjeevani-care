// ===========================================
// Hospital Routes
// ===========================================
// API endpoints for hospital search and information

import { Router, Request, Response, NextFunction } from 'express';
import * as hospitalService from '../services/hospitalService';
import { authenticate } from '../middleware/auth';
import { sendSuccess, sendError, errors } from '../utils/errors';
import { z } from 'zod';
import { logger } from '../utils/logger';

const router = Router();

// ===========================================
// Validation Schemas
// ===========================================

const searchQuerySchema = z.object({
  city: z.string().optional(),
  type: z.enum(['government', 'private', 'clinic', 'multi-specialty']).optional(),
  emergencyOnly: z.string().transform(v => v === 'true').optional(),
  specialty: z.string().optional(),
  hasAmbulance: z.string().transform(v => v === 'true').optional(),
  open24x7: z.string().transform(v => v === 'true').optional(),
  query: z.string().optional(),
  limit: z.string().transform(Number).pipe(z.number().min(1).max(50)).optional(),
});

const nearbyQuerySchema = z.object({
  latitude: z.string().transform(Number).pipe(z.number().min(-90).max(90)),
  longitude: z.string().transform(Number).pipe(z.number().min(-180).max(180)),
  radiusKm: z.string().transform(Number).pipe(z.number().min(1).max(100)).optional(),
  emergencyOnly: z.string().transform(v => v === 'true').optional(),
  specialty: z.string().optional(),
  hasAmbulance: z.string().transform(v => v === 'true').optional(),
  open24x7: z.string().transform(v => v === 'true').optional(),
});

// ===========================================
// Hospital Search Routes
// ===========================================

/**
 * @route   GET /api/hospitals/search
 * @desc    Search hospitals with filters
 * @access  Public (or authenticated)
 */
router.get(
  '/search',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const validation = searchQuerySchema.safeParse(req.query);

      if (!validation.success) {
        return sendError(res, errors.badRequest('Invalid search parameters'));
      }

      const { city, type, emergencyOnly, specialty, hasAmbulance, open24x7, limit } = validation.data;

      const hospitals = await hospitalService.searchHospitals({
        city,
        type: type as any,
        emergencyOnly,
        specialty,
        hasAmbulance,
        open24x7,
        limit,
      });

      logger.info(`Hospital search returned ${hospitals.length} results`);

      return sendSuccess(res, {
        hospitals,
        count: hospitals.length,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   GET /api/hospitals/nearby
 * @desc    Find hospitals near a location
 * @access  Authenticated
 */
router.get(
  '/nearby',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const validation = nearbyQuerySchema.safeParse(req.query);

      if (!validation.success) {
        return sendError(res, errors.badRequest('Invalid location parameters. Latitude and longitude are required.'));
      }

      const { latitude, longitude, radiusKm, emergencyOnly, specialty, hasAmbulance, open24x7 } = validation.data;

      const hospitals = await hospitalService.searchNearbyHospitals(
        latitude,
        longitude,
        radiusKm || 10,
        {
          emergencyOnly,
          specialty,
          hasAmbulance,
          open24x7,
        }
      );

      logger.info(`Nearby hospital search returned ${hospitals.length} results within ${radiusKm || 10}km`);

      return sendSuccess(res, {
        hospitals,
        count: hospitals.length,
        searchCenter: { latitude, longitude },
        radiusKm: radiusKm || 10,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   GET /api/hospitals/emergency
 * @desc    Get emergency hospitals (quick access) - requires location
 * @access  Authenticated
 */
router.get(
  '/emergency',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const latitude = parseFloat(req.query.latitude as string);
      const longitude = parseFloat(req.query.longitude as string);
      const limitParam = req.query.limit as string | undefined;
      const limit = limitParam ? parseInt(limitParam, 10) : 5;

      if (isNaN(latitude) || isNaN(longitude)) {
        return sendError(res, errors.badRequest('Valid latitude and longitude are required'));
      }

      const hospitals = await hospitalService.getEmergencyHospitals(latitude, longitude, limit);

      return sendSuccess(res, {
        hospitals,
        count: hospitals.length,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   GET /api/hospitals/with-ambulance
 * @desc    Get hospitals with ambulance services - requires location
 * @access  Authenticated
 */
router.get(
  '/with-ambulance',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const latitude = parseFloat(req.query.latitude as string);
      const longitude = parseFloat(req.query.longitude as string);
      const limitParam = req.query.limit as string | undefined;
      const limit = limitParam ? parseInt(limitParam, 10) : 10;

      if (isNaN(latitude) || isNaN(longitude)) {
        return sendError(res, errors.badRequest('Valid latitude and longitude are required'));
      }

      const hospitals = await hospitalService.getHospitalsWithAmbulance(latitude, longitude, limit);

      return sendSuccess(res, {
        hospitals,
        count: hospitals.length,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   GET /api/hospitals/cities
 * @desc    Get list of cities with hospitals
 * @access  Public
 */
router.get(
  '/cities',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const cities = await hospitalService.getHospitalCities();

      return sendSuccess(res, { cities });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   GET /api/hospitals/specialties
 * @desc    Get list of available specialties
 * @access  Public
 */
router.get(
  '/specialties',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const specialties = await hospitalService.getAvailableSpecialties();

      return sendSuccess(res, { specialties });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   GET /api/hospitals/:id
 * @desc    Get hospital by ID
 * @access  Public
 */
router.get(
  '/:id',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      if (!id) {
        return sendError(res, errors.badRequest('Hospital ID is required'));
      }

      const hospital = await hospitalService.getHospitalById(id);

      return sendSuccess(res, { hospital });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
