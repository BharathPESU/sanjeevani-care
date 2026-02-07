// ===========================================
// AI Health Assistant - Type Definitions
// ===========================================
// Core types for the multi-agent AI system

import { UserProfile, MedicalRecord, Medicine, Appointment } from '../../types';

// ===========================================
// Patient Context Types
// ===========================================

/**
 * Aggregated patient health context
 * Used to provide AI with relevant patient information
 */
export interface PatientHealthContext {
  // Basic profile (anonymized for AI)
  demographics: {
    age: number;
    gender: 'male' | 'female' | 'other';
    bloodGroup?: string;
  };
  
  // Health data
  healthMetrics: {
    height?: number;  // cm
    weight?: number;  // kg
    bmi?: number;
  };
  
  // Medical history
  allergies: string[];
  medicalConditions: string[];
  
  // Current medications
  activeMedications: Array<{
    name: string;
    dosage: string;
    frequency: string;
  }>;
  
  // Recent medical records summary
  recentRecords: Array<{
    type: string;
    title: string;
    date: string;
    summary?: string;
  }>;
  
  // Upcoming appointments
  upcomingAppointments: Array<{
    doctorName: string;
    specialty: string;
    date: string;
  }>;
}

// ===========================================
// Agent Types (Multi-Agent Architecture)
// ===========================================

/**
 * Agent types for modular AI system
 */
export type AgentType = 
  | 'triage'           // Initial symptom assessment
  | 'general-health'   // General health advice
  | 'medication'       // Medicine information
  | 'mental-health'    // Mental wellness support
  | 'nutrition'        // Diet and nutrition
  | 'emergency'        // Emergency guidance
  | 'document-analyzer'; // Medical document analysis

/**
 * Agent capability definition
 */
export interface AgentCapability {
  type: AgentType;
  name: string;
  description: string;
  triggerKeywords: string[];
  requiresContext: boolean;
}

/**
 * Agent request - input to any agent
 */
export interface AgentRequest {
  agentType: AgentType;
  userId: string;
  sessionId: string;
  message: string;
  context?: PatientHealthContext;
  metadata?: Record<string, any>;
}

/**
 * Agent response - output from any agent
 */
export interface AgentResponse {
  agentType: AgentType;
  content: string;
  confidence: number;  // 0-1 confidence score
  
  // Safety flags
  requiresDisclaimer: boolean;
  isEmergency: boolean;
  suggestDoctorConsult: boolean;
  
  // Structured data (optional)
  structuredData?: {
    symptoms?: string[];
    recommendations?: string[];
    warnings?: string[];
    followUpQuestions?: string[];
  };
  
  // For multi-agent routing
  handoffTo?: AgentType;
  handoffReason?: string;
}

// ===========================================
// Chat Types
// ===========================================

/**
 * Enhanced chat message with AI metadata
 */
export interface EnhancedChatMessage {
  id: string;
  userId: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  
  // AI metadata
  agentType?: AgentType;
  confidence?: number;
  
  // Safety tracking
  disclaimerShown?: boolean;
  flaggedForReview?: boolean;
}

/**
 * Chat session with context
 */
export interface EnhancedChatSession {
  id: string;
  userId: string;
  startedAt: Date;
  lastMessageAt: Date;
  messageCount: number;
  active: boolean;
  
  // Context tracking
  contextLoaded: boolean;
  primaryAgentType?: AgentType;
  topics: string[];
  
  // Safety
  emergencyTriggered: boolean;
  disclaimerAcknowledged: boolean;
}

// ===========================================
// Safety & Disclaimer Types
// ===========================================

/**
 * Safety classification for messages
 */
export type SafetyLevel = 'safe' | 'caution' | 'warning' | 'emergency';

/**
 * Disclaimer types
 */
export type DisclaimerType = 
  | 'general'           // General medical disclaimer
  | 'medication'        // Drug information disclaimer
  | 'emergency'         // Emergency services reminder
  | 'mental-health'     // Mental health resources
  | 'not-a-doctor';     // AI is not a doctor

/**
 * Safety check result
 */
export interface SafetyCheckResult {
  level: SafetyLevel;
  disclaimers: DisclaimerType[];
  emergencyKeywordsFound: string[];
  suggestHotline: boolean;
  hotlineNumber?: string;
}

// ===========================================
// AI Provider Interface (Abstraction)
// ===========================================

/**
 * Abstract AI provider interface
 * Allows swapping AI backends (Gemini, OpenAI, etc.)
 */
export interface AIProvider {
  name: string;
  
  generateResponse(
    prompt: string,
    systemPrompt: string,
    options?: {
      temperature?: number;
      maxTokens?: number;
      context?: PatientHealthContext;
    }
  ): Promise<string>;
  
  analyzeDocument(
    documentText: string,
    documentType: string
  ): Promise<string>;
  
  classifyIntent(
    message: string
  ): Promise<{ intent: AgentType; confidence: number }>;
}
