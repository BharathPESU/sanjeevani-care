// ===========================================
// Chat Routes (AI Health Assistant)
// ===========================================
// Modular, multi-agent-ready chat API

import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import * as chatService from '../services/chatService';
import { sendSuccess, errors } from '../utils/errors';
import { validate, sendMessageSchema } from '../utils/validators';

// Import new AI modules
import {
  processMessage,
  processDocumentAnalysis,
  getAgentCapabilities,
  checkMessageSafety,
  aggregatePatientContext,
  buildContextSummary,
  HOTLINES,
  AgentType,
} from '../services/ai';

const router = Router();

// All routes require authentication
router.use(authenticate);

// ===========================================
// Chat Message Endpoints
// ===========================================

/**
 * POST /api/chat/message
 * Send a message to the AI health assistant
 * 
 * Body:
 * - message: string (required)
 * - sessionId?: string (optional, creates new if not provided)
 * - forceAgent?: AgentType (optional, force specific agent)
 * - includeContext?: boolean (default: true)
 */
router.post('/message', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = validate(sendMessageSchema, req.body);
    
    // Get or create session
    const { sessionId, isNew } = await chatService.getOrCreateSession(
      req.user!.uid,
      data.sessionId
    );

    // Process through the orchestrator (new modular system)
    const orchestratorResult = await processMessage({
      userId: req.user!.uid,
      sessionId,
      message: data.message,
      forceAgent: req.body.forceAgent as AgentType,
      includeContext: req.body.includeContext ?? true,
    });

    // Also save to chat history via existing service
    const chatResult = await chatService.sendMessage(
      req.user!.uid,
      sessionId,
      data.message
    );

    res.json({
      success: true,
      data: {
        sessionId,
        isNewSession: isNew,
        userMessage: chatResult.userMessage,
        assistantMessage: chatResult.assistantMessage,
        
        // New AI metadata
        aiMetadata: {
          agentUsed: orchestratorResult.agentUsed,
          confidence: orchestratorResult.response.confidence,
          isEmergency: orchestratorResult.response.isEmergency,
          suggestDoctorConsult: orchestratorResult.response.suggestDoctorConsult,
          contextUsed: orchestratorResult.contextUsed,
          processingTimeMs: orchestratorResult.processingTimeMs,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/chat/quick-check
 * Quick safety check without full AI processing
 * Useful for pre-flight checks before showing input options
 */
router.post('/quick-check', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { message } = req.body;
    
    if (!message) {
      throw errors.badRequest('Message is required');
    }

    const safetyResult = checkMessageSafety(message);

    res.json({
      success: true,
      data: {
        safetyLevel: safetyResult.level,
        isEmergency: safetyResult.level === 'emergency',
        suggestHotline: safetyResult.suggestHotline,
        hotlineNumber: safetyResult.hotlineNumber,
        disclaimersRequired: safetyResult.disclaimers,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Context Endpoints
// ===========================================

/**
 * GET /api/chat/context
 * Get patient context summary (for debugging/transparency)
 */
router.get('/context', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const context = await aggregatePatientContext(req.user!.uid);
    const summary = buildContextSummary(context);

    res.json({
      success: true,
      data: {
        context: {
          demographics: context.demographics,
          healthMetrics: context.healthMetrics,
          allergiesCount: context.allergies.length,
          conditionsCount: context.medicalConditions.length,
          medicationsCount: context.activeMedications.length,
          recentRecordsCount: context.recentRecords.length,
          upcomingAppointmentsCount: context.upcomingAppointments.length,
        },
        summary,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Session Management
// ===========================================

/**
 * GET /api/chat/sessions
 * Get user's chat sessions
 */
router.get('/sessions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sessions = await chatService.getUserSessions(req.user!.uid);
    sendSuccess(res, sessions);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/chat/sessions/:sessionId/messages
 * Get messages for a session
 */
router.get('/sessions/:sessionId/messages', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    
    const messages = await chatService.getSessionMessages(
      req.user!.uid,
      req.params.sessionId,
      limit
    );
    
    sendSuccess(res, messages);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/chat/sessions/:sessionId/end
 * End a chat session
 */
router.post('/sessions/:sessionId/end', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await chatService.endSession(req.user!.uid, req.params.sessionId);
    sendSuccess(res, null, 'Session ended');
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Document Analysis
// ===========================================

/**
 * POST /api/chat/analyze-document
 * Analyze a medical document using AI
 * 
 * Body:
 * - documentText: string (required)
 * - documentType: string (optional, e.g., 'lab-report', 'prescription')
 */
router.post('/analyze-document', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { documentText, documentType = 'medical-document' } = req.body;

    if (!documentText) {
      throw errors.badRequest('Document text is required');
    }

    const result = await processDocumentAnalysis(
      req.user!.uid,
      documentText,
      documentType
    );

    res.json({
      success: true,
      data: {
        analysis: result.content,
        confidence: result.confidence,
        structuredData: result.structuredData,
        disclaimer: 'This is an AI-generated analysis. Please consult a healthcare professional for accurate interpretation.',
      },
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// System Information
// ===========================================

/**
 * GET /api/chat/agents
 * Get available AI agent capabilities
 */
router.get('/agents', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const capabilities = getAgentCapabilities();
    
    res.json({
      success: true,
      data: {
        agents: capabilities,
        defaultAgent: 'general-health',
        totalAgents: capabilities.length,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/chat/emergency-info
 * Get emergency hotline information
 */
router.get('/emergency-info', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({
      success: true,
      data: {
        hotlines: HOTLINES,
        disclaimer: 'If you are experiencing a medical emergency, please call 108 immediately.',
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/chat/disclaimer
 * Get the standard medical disclaimer
 */
router.get('/disclaimer', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({
      success: true,
      data: {
        disclaimer: `
The AI Health Assistant provides general health information for educational purposes only. 
It is NOT a substitute for professional medical advice, diagnosis, or treatment.

Important:
• Always consult a qualified healthcare provider for medical concerns
• In case of emergency, call 108 or go to the nearest hospital
• Do not ignore or delay professional medical advice based on AI responses
• The AI cannot prescribe medications or provide diagnoses

By using this service, you acknowledge that you have read and understood this disclaimer.
        `.trim(),
        version: '1.0',
        lastUpdated: '2026-02-05',
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
