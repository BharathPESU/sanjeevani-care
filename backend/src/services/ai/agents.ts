// ===========================================
// Base Agent Interface
// ===========================================
// Abstract base class for all AI agents
// Enables modular multi-agent architecture

import { 
  AgentType, 
  AgentRequest, 
  AgentResponse, 
  AgentCapability,
  PatientHealthContext 
} from './types';
import { checkMessageSafety, createSafeAgentResponse } from './safetyHandler';
import { logger } from '../../utils/logger';

/**
 * Abstract base class for all health agents
 * Extend this class to create specialized agents
 */
export abstract class BaseHealthAgent {
  abstract readonly type: AgentType;
  abstract readonly name: string;
  abstract readonly description: string;
  abstract readonly triggerKeywords: string[];
  abstract readonly requiresContext: boolean;

  /**
   * Process a request and return a response
   * Override this in child classes
   */
  abstract process(request: AgentRequest): Promise<AgentResponse>;

  /**
   * Get agent capability info
   */
  getCapability(): AgentCapability {
    return {
      type: this.type,
      name: this.name,
      description: this.description,
      triggerKeywords: this.triggerKeywords,
      requiresContext: this.requiresContext,
    };
  }

  /**
   * Check if this agent should handle the message
   */
  shouldHandle(message: string): boolean {
    const messageLower = message.toLowerCase();
    return this.triggerKeywords.some(keyword => 
      messageLower.includes(keyword.toLowerCase())
    );
  }

  /**
   * Create a safe response with disclaimers
   */
  protected createResponse(
    content: string,
    options: Partial<AgentResponse> = {}
  ): AgentResponse {
    const safetyResult = checkMessageSafety(content);
    const safeResponse = createSafeAgentResponse(content, this.type, safetyResult);

    return {
      agentType: this.type,
      content: safeResponse.content || content,
      confidence: 0.8,
      requiresDisclaimer: safeResponse.requiresDisclaimer || false,
      isEmergency: safeResponse.isEmergency || false,
      suggestDoctorConsult: safeResponse.suggestDoctorConsult || false,
      ...options,
    };
  }

  /**
   * Log agent activity
   */
  protected log(action: string, data?: any): void {
    logger.debug(`[${this.name}] ${action}`, data);
  }
}

/**
 * General Health Agent - Default fallback agent
 * Handles general health queries
 */
export class GeneralHealthAgent extends BaseHealthAgent {
  readonly type: AgentType = 'general-health';
  readonly name = 'General Health Assistant';
  readonly description = 'Provides general health information and wellness advice';
  readonly triggerKeywords = [
    'health', 'healthy', 'wellness', 'advice', 'tips', 'lifestyle',
    'exercise', 'sleep', 'diet', 'water', 'fitness',
  ];
  readonly requiresContext = true;

  async process(request: AgentRequest): Promise<AgentResponse> {
    this.log('Processing request', { messageLength: request.message.length });

    // This is where AI integration would happen
    // For now, return a placeholder that indicates where AI would be called
    const response = this.createResponse(
      `[AI_PLACEHOLDER: General health response for: "${request.message.substring(0, 50)}..."]`,
      {
        confidence: 0.7,
        structuredData: {
          recommendations: ['Consult a healthcare provider for personalized advice'],
        },
      }
    );

    return response;
  }
}

/**
 * Triage Agent - Initial symptom assessment
 */
export class TriageAgent extends BaseHealthAgent {
  readonly type: AgentType = 'triage';
  readonly name = 'Symptom Triage';
  readonly description = 'Initial assessment of symptoms and urgency';
  readonly triggerKeywords = [
    'symptom', 'symptoms', 'feeling', 'pain', 'ache', 'hurt',
    'fever', 'cough', 'headache', 'stomach', 'nausea',
  ];
  readonly requiresContext = true;

  async process(request: AgentRequest): Promise<AgentResponse> {
    this.log('Processing triage request');

    // Safety check first
    const safetyResult = checkMessageSafety(request.message);
    
    if (safetyResult.level === 'emergency') {
      return this.createResponse(
        '[EMERGENCY_RESPONSE_REQUIRED]',
        {
          isEmergency: true,
          confidence: 1.0,
          handoffTo: 'emergency',
          handoffReason: 'Emergency keywords detected',
        }
      );
    }

    // Placeholder for AI triage
    return this.createResponse(
      `[AI_PLACEHOLDER: Triage assessment for symptoms]`,
      {
        confidence: 0.6,
        suggestDoctorConsult: true,
        structuredData: {
          followUpQuestions: [
            'How long have you been experiencing these symptoms?',
            'On a scale of 1-10, how severe is the discomfort?',
          ],
        },
      }
    );
  }
}

/**
 * Medication Agent - Medicine information
 */
export class MedicationAgent extends BaseHealthAgent {
  readonly type: AgentType = 'medication';
  readonly name = 'Medication Assistant';
  readonly description = 'Information about medicines and their usage';
  readonly triggerKeywords = [
    'medicine', 'medication', 'drug', 'tablet', 'pill', 'capsule',
    'dosage', 'dose', 'side effect', 'interaction', 'prescription',
  ];
  readonly requiresContext = true;

  async process(request: AgentRequest): Promise<AgentResponse> {
    this.log('Processing medication query');

    // Check for allergies in context
    const allergyWarning = this.checkAllergies(request.context);

    return this.createResponse(
      `[AI_PLACEHOLDER: Medication information]${allergyWarning}`,
      {
        confidence: 0.7,
        requiresDisclaimer: true,
        structuredData: {
          warnings: allergyWarning ? ['Allergy check required'] : undefined,
        },
      }
    );
  }

  private checkAllergies(context?: PatientHealthContext): string {
    if (!context?.allergies.length) return '';
    return `\n\n⚠️ Note: Patient has allergies to: ${context.allergies.join(', ')}`;
  }
}

/**
 * Mental Health Agent - Emotional support
 */
export class MentalHealthAgent extends BaseHealthAgent {
  readonly type: AgentType = 'mental-health';
  readonly name = 'Mental Wellness Support';
  readonly description = 'Provides mental health support and coping strategies';
  readonly triggerKeywords = [
    'stress', 'stressed', 'anxious', 'anxiety', 'depressed', 'depression',
    'sad', 'lonely', 'worried', 'overwhelmed', 'mental health',
    'sleep', 'insomnia', 'panic', 'nervous',
  ];
  readonly requiresContext = false;

  async process(request: AgentRequest): Promise<AgentResponse> {
    this.log('Processing mental health query');

    // Always check for crisis keywords
    const safetyResult = checkMessageSafety(request.message);

    return this.createResponse(
      `[AI_PLACEHOLDER: Empathetic mental health response]`,
      {
        confidence: 0.7,
        isEmergency: safetyResult.level === 'emergency',
        structuredData: {
          recommendations: [
            'Consider speaking with a mental health professional',
            'Practice deep breathing exercises',
          ],
        },
      }
    );
  }
}

/**
 * Emergency Agent - Urgent medical guidance
 */
export class EmergencyAgent extends BaseHealthAgent {
  readonly type: AgentType = 'emergency';
  readonly name = 'Emergency Response';
  readonly description = 'Handles medical emergencies with appropriate urgency';
  readonly triggerKeywords = [
    'emergency', 'urgent', 'heart attack', 'stroke', 'unconscious',
    'bleeding', 'accident', 'choking', 'can\'t breathe',
  ];
  readonly requiresContext = false;

  async process(request: AgentRequest): Promise<AgentResponse> {
    this.log('EMERGENCY: Processing urgent request');

    // Emergency responses are pre-built, not AI generated
    return this.createResponse(
      '[EMERGENCY_PROTOCOL_ACTIVATED]',
      {
        confidence: 1.0,
        isEmergency: true,
        suggestDoctorConsult: true,
      }
    );
  }
}
