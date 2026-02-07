// ===========================================
// Medical Records Routes
// ===========================================

import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { authenticate } from '../middleware/auth';
import * as recordsService from '../services/recordsService';
import { sendSuccess, errors } from '../utils/errors';
import { validate, uploadRecordSchema } from '../utils/validators';

const router = Router();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    // Allowed file types for medical records
    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif',
      'application/pdf',
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPEG, PNG, WebP, HEIC, and PDF are allowed.'));
    }
  },
});

// All routes require authentication
router.use(authenticate);

// ===========================================
// Upload & Create
// ===========================================

/**
 * POST /api/records
 * Upload a new medical record
 * 
 * Body (multipart/form-data):
 * - file: The medical record file (required)
 * - type: 'prescription' | 'lab-report' | 'scan' | 'discharge-summary' | 'other'
 * - title: string
 * - description?: string
 * - recordDate: string (ISO date)
 * - doctorName?: string
 * - hospitalName?: string
 * - tags?: string[] (JSON stringified)
 */
router.post('/', upload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.file) {
      throw errors.badRequest('File is required');
    }

    const data = validate(uploadRecordSchema, {
      type: req.body.type,
      title: req.body.title,
      description: req.body.description,
      recordDate: req.body.recordDate,
      doctorName: req.body.doctorName,
      hospitalName: req.body.hospitalName,
      tags: req.body.tags ? JSON.parse(req.body.tags) : [],
    });

    const record = await recordsService.uploadRecord(req.user!.uid, req.file, data);
    sendSuccess(res, record, 'Record uploaded successfully', 201);
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Read Operations
// ===========================================

/**
 * GET /api/records
 * Get user's medical records with optional filters
 * 
 * Query params:
 * - type?: 'prescription' | 'lab-report' | 'scan' | 'discharge-summary' | 'other'
 * - status?: 'pending' | 'processing' | 'analyzed' | 'failed'
 * - search?: string (keyword search)
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { type, status, search } = req.query;

    let records;
    if (search) {
      records = await recordsService.searchRecords(req.user!.uid, search as string);
    } else {
      records = await recordsService.getUserRecords(
        req.user!.uid, 
        type as any,
        status as any
      );
    }

    sendSuccess(res, records);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/records/stats
 * Get records statistics
 */
router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await recordsService.getRecordsStats(req.user!.uid);
    sendSuccess(res, stats);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/records/counts
 * Get records count by type
 */
router.get('/counts', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const counts = await recordsService.getRecordsCountByType(req.user!.uid);
    sendSuccess(res, counts);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/records/:recordId
 * Get record details
 */
router.get('/:recordId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const record = await recordsService.getRecordById(
      req.user!.uid,
      req.params.recordId
    );
    sendSuccess(res, record);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/records/:recordId/download
 * Get a fresh download URL for the record
 */
router.get('/:recordId/download', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const downloadUrl = await recordsService.getDownloadUrl(
      req.user!.uid,
      req.params.recordId
    );
    sendSuccess(res, { downloadUrl });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Update Operations
// ===========================================

/**
 * PUT /api/records/:recordId
 * Update record metadata
 */
router.put('/:recordId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = validate(uploadRecordSchema.partial(), req.body);
    const record = await recordsService.updateRecord(
      req.user!.uid,
      req.params.recordId,
      data
    );
    sendSuccess(res, record, 'Record updated');
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/records/:recordId/refresh-url
 * Refresh the signed URL for a record
 */
router.post('/:recordId/refresh-url', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const newUrl = await recordsService.refreshRecordUrl(
      req.user!.uid,
      req.params.recordId
    );
    sendSuccess(res, { fileURL: newUrl }, 'URL refreshed');
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Delete Operations
// ===========================================

/**
 * DELETE /api/records/:recordId
 * Delete a record
 */
router.delete('/:recordId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await recordsService.deleteRecord(req.user!.uid, req.params.recordId);
    sendSuccess(res, null, 'Record deleted');
  } catch (error) {
    next(error);
  }
});

export default router;
