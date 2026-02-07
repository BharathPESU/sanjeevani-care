// ===========================================
// AI Health Assistant - Module Index
// ===========================================
// Main export file for the AI system

// Types
export * from './types';

// Context
export { 
  aggregatePatientContext, 
  buildContextSummary,
  getMinimalContext,
} from './contextAggregator';

// Safety
export {
  checkMessageSafety,
  getDisclaimerText,
  getEmergencyResponse,
  wrapResponseWithDisclaimer,
  createSafeAgentResponse,
  HOTLINES,
} from './safetyHandler';

// Agents
export {
  BaseHealthAgent,
  GeneralHealthAgent,
  TriageAgent,
  MedicationAgent,
  MentalHealthAgent,
  EmergencyAgent,
} from './agents';

// Orchestrator
export {
  processMessage,
  processDocumentAnalysis,
  routeToAgent,
  getAgent,
  getAgentCapabilities,
  agentRegistry,
  type OrchestratorRequest,
  type OrchestratorResponse,
} from './orchestrator';
