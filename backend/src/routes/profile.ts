// ===========================================
// Profile Routes
// ===========================================

import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import * as profileService from '../services/profileService';
import { sendSuccess, sendError, errors } from '../utils/errors';
import { 
  validate, 
  updateProfileSchema, 
  emergencyContactSchema,
  allergiesSchema,
  medicalConditionsSchema,
  insuranceSchema
} from '../utils/validators';

const router = Router();

// All routes require authentication
router.use(authenticate);

// ===========================================
// Core Profile Endpoints
// ===========================================

/**
 * GET /api/profile
 * Get current patient's profile
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await profileService.getOrCreateProfile(
      req.user!.uid,
      req.user!.email || '',
      req.user!.name || ''
    );
    sendSuccess(res, profile);
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/profile
 * Update current patient's profile
 */
router.put('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = validate(updateProfileSchema, req.body);
    const profile = await profileService.updateProfile(req.user!.uid, data);
    sendSuccess(res, profile, 'Profile updated successfully');
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Allergies Management
// ===========================================

/**
 * GET /api/profile/allergies
 * Get patient's allergies
 */
router.get('/allergies', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const allergies = await profileService.getAllergies(req.user!.uid);
    sendSuccess(res, allergies);
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/profile/allergies
 * Update patient's allergies (replace entire list)
 */
router.put('/allergies', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = validate(allergiesSchema, req.body);
    const allergies = await profileService.updateAllergies(req.user!.uid, data.allergies);
    sendSuccess(res, allergies, 'Allergies updated successfully');
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/profile/allergies
 * Add a single allergy
 */
router.post('/allergies', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { allergy } = req.body;
    if (!allergy || typeof allergy !== 'string') {
      sendError(res, errors.badRequest('Allergy name is required'), 400);
      return;
    }
    const allergies = await profileService.addAllergy(req.user!.uid, allergy.trim());
    sendSuccess(res, allergies, 'Allergy added successfully', 201);
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/profile/allergies/:allergy
 * Remove a specific allergy
 */
router.delete('/allergies/:allergy', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const allergies = await profileService.removeAllergy(req.user!.uid, req.params.allergy);
    sendSuccess(res, allergies, 'Allergy removed successfully');
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Medical Conditions Management
// ===========================================

/**
 * GET /api/profile/conditions
 * Get patient's medical conditions
 */
router.get('/conditions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const conditions = await profileService.getMedicalConditions(req.user!.uid);
    sendSuccess(res, conditions);
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/profile/conditions
 * Update patient's medical conditions (replace entire list)
 */
router.put('/conditions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = validate(medicalConditionsSchema, req.body);
    const conditions = await profileService.updateMedicalConditions(req.user!.uid, data.conditions);
    sendSuccess(res, conditions, 'Medical conditions updated successfully');
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/profile/conditions
 * Add a single medical condition
 */
router.post('/conditions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { condition } = req.body;
    if (!condition || typeof condition !== 'string') {
      sendError(res, errors.badRequest('Condition name is required'), 400);
      return;
    }
    const conditions = await profileService.addMedicalCondition(req.user!.uid, condition.trim());
    sendSuccess(res, conditions, 'Medical condition added successfully', 201);
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/profile/conditions/:condition
 * Remove a specific medical condition
 */
router.delete('/conditions/:condition', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const conditions = await profileService.removeMedicalCondition(req.user!.uid, req.params.condition);
    sendSuccess(res, conditions, 'Medical condition removed successfully');
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Emergency Contacts Management
// ===========================================

/**
 * GET /api/profile/emergency-contacts
 * Get all emergency contacts
 */
router.get('/emergency-contacts', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const contacts = await profileService.getEmergencyContacts(req.user!.uid);
    sendSuccess(res, contacts);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/profile/emergency-contacts
 * Add an emergency contact
 */
router.post('/emergency-contacts', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = validate(emergencyContactSchema, req.body);
    const contact = await profileService.addEmergencyContact(req.user!.uid, data);
    sendSuccess(res, contact, 'Emergency contact added', 201);
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/profile/emergency-contacts/:contactId
 * Update an emergency contact
 */
router.put('/emergency-contacts/:contactId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = validate(emergencyContactSchema.partial(), req.body);
    const contact = await profileService.updateEmergencyContact(
      req.user!.uid, 
      req.params.contactId, 
      data
    );
    sendSuccess(res, contact, 'Emergency contact updated');
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/profile/emergency-contacts/:contactId
 * Remove an emergency contact
 */
router.delete('/emergency-contacts/:contactId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await profileService.removeEmergencyContact(req.user!.uid, req.params.contactId);
    sendSuccess(res, null, 'Emergency contact removed');
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Insurance Information
// ===========================================

/**
 * GET /api/profile/insurance
 * Get patient's insurance information
 */
router.get('/insurance', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const insurance = await profileService.getInsurance(req.user!.uid);
    sendSuccess(res, insurance);
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/profile/insurance
 * Update patient's insurance information
 */
router.put('/insurance', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = validate(insuranceSchema, req.body);
    const insurance = await profileService.updateInsurance(req.user!.uid, data);
    sendSuccess(res, insurance, 'Insurance information updated');
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/profile/insurance
 * Remove patient's insurance information
 */
router.delete('/insurance', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await profileService.removeInsurance(req.user!.uid);
    sendSuccess(res, null, 'Insurance information removed');
  } catch (error) {
    next(error);
  }
});

export default router;
