// ===========================================
// Ambulance Routes
// ===========================================
// API endpoints for ambulance requests and tracking

import { Router, Request, Response, NextFunction } from 'express';
import * as ambulanceService from '../services/ambulanceService';
import { authenticate } from '../middleware/auth';
import { sendSuccess, sendError, errors } from '../utils/errors';
import { z } from 'zod';
import { logger } from '../utils/logger';

const router = Router();

// All ambulance routes require authentication
router.use(authenticate);

// ===========================================
// Validation Schemas
// ===========================================

const createRequestSchema = z.object({
  patientName: z.string().min(2).max(100),
  patientPhone: z.string().regex(/^[6-9]\d{9}$/, 'Invalid Indian phone number'),
  pickupLocation: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    address: z.string().min(10).max(500),
    landmark: z.string().max(200).optional(),
  }),
  emergencyType: z.string().min(3).max(100),
  emergencyDescription: z.string().min(10).max(1000),
  patientCondition: z.enum(['critical', 'serious', 'stable']),
  ambulanceType: z.enum(['basic', 'advanced', 'icu', 'neonatal']).optional(),
  destinationHospitalId: z.string().optional(),
});

const cancelRequestSchema = z.object({
  reason: z.string().max(500).optional(),
});

// ===========================================
// Request Management Routes
// ===========================================

/**
 * @route   POST /api/ambulances/request
 * @desc    Create a new ambulance request
 * @access  Authenticated
 */
router.post(
  '/request',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const validation = createRequestSchema.safeParse(req.body);

      if (!validation.success) {
        return sendError(res, errors.badRequest(validation.error.errors[0].message));
      }

      const patientId = req.user!.uid;

      // Check if patient already has an active request
      const activeRequest = await ambulanceService.getActiveRequest(patientId);
      if (activeRequest) {
        return sendError(
          res,
          errors.badRequest('You already have an active ambulance request')
        );
      }

      const request = await ambulanceService.createAmbulanceRequest(patientId, validation.data);

      logger.info(`Ambulance request created by user ${patientId}: ${request.id}`);

      return sendSuccess(res, {
        message: 'Ambulance request created successfully',
        request,
      }, 'Request created', 201);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   GET /api/ambulances/requests
 * @desc    Get patient's ambulance requests
 * @access  Authenticated
 */
router.get(
  '/requests',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const patientId = req.user!.uid;
      const activeOnly = req.query.active === 'true';

      const requests = await ambulanceService.getPatientRequests(patientId, activeOnly);

      return sendSuccess(res, {
        requests,
        count: requests.length,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   GET /api/ambulances/requests/active
 * @desc    Get patient's active ambulance request
 * @access  Authenticated
 */
router.get(
  '/requests/active',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const patientId = req.user!.uid;

      const request = await ambulanceService.getActiveRequest(patientId);

      return sendSuccess(res, {
        request, // null if no active request
        hasActiveRequest: !!request,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   GET /api/ambulances/requests/:id/location
 * @desc    Get assigned ambulance current location for a request
 * @access  Authenticated (own requests only)
 */
router.get(
  '/requests/:id/location',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const patientId = req.user!.uid;

      if (!id) {
        return sendError(res, errors.badRequest('Request ID is required'));
      }

      const tracking = await ambulanceService.getRequestAmbulanceLocation(id, patientId);

      return sendSuccess(res, {
        tracking,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   GET /api/ambulances/requests/:id
 * @desc    Get ambulance request by ID
 * @access  Authenticated (own requests only)
 */
router.get(
  '/requests/:id',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const patientId = req.user!.uid;

      if (!id) {
        return sendError(res, errors.badRequest('Request ID is required'));
      }

      const request = await ambulanceService.getRequestById(id, patientId);

      return sendSuccess(res, { request });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   PUT /api/ambulances/requests/:id/cancel
 * @desc    Cancel an ambulance request
 * @access  Authenticated (own requests only)
 */
router.put(
  '/requests/:id/cancel',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const patientId = req.user!.uid;

      const validation = cancelRequestSchema.safeParse(req.body);

      if (!validation.success) {
        return sendError(res, errors.badRequest(validation.error.errors[0].message));
      }

      const request = await ambulanceService.cancelRequest(
        id,
        patientId,
        validation.data.reason
      );

      logger.info(`Ambulance request ${id} cancelled by patient ${patientId}`);

      return sendSuccess(res, {
        message: 'Request cancelled successfully',
        request,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   GET /api/ambulances/stats
 * @desc    Get patient's ambulance request statistics
 * @access  Authenticated
 */
router.get(
  '/stats',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const patientId = req.user!.uid;

      const stats = await ambulanceService.getPatientStats(patientId);

      return sendSuccess(res, { stats });
    } catch (error) {
      next(error);
    }
  }
);

// ===========================================
// Available Ambulances (for information)
// ===========================================

/**
 * @route   GET /api/ambulances/available
 * @desc    Get available ambulances near a location
 * @access  Authenticated
 */
router.get(
  '/available',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const latitude = parseFloat(req.query.latitude as string);
      const longitude = parseFloat(req.query.longitude as string);
      const radiusKm = req.query.radiusKm ? parseFloat(req.query.radiusKm as string) : 10;
      const type = req.query.type as string | undefined;

      if (isNaN(latitude) || isNaN(longitude)) {
        return sendError(res, errors.badRequest('Valid latitude and longitude are required'));
      }

      const ambulances = await ambulanceService.getAvailableAmbulances(
        latitude,
        longitude,
        radiusKm,
        type as any
      );

      return sendSuccess(res, {
        ambulances,
        count: ambulances.length,
        searchCenter: { latitude, longitude },
        radiusKm,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
