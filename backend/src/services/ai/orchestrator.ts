// ===========================================
// Agent Router & Orchestrator
// ===========================================
// Routes messages to appropriate agents
// Manages multi-agent conversations

import { 
  AgentType, 
  AgentRequest, 
  AgentResponse,
  AgentCapability,
  PatientHealthContext,
} from './types';
import {
  BaseHealthAgent,
  GeneralHealthAgent,
  TriageAgent,
  MedicationAgent,
  MentalHealthAgent,
  EmergencyAgent,
} from './agents';
import { checkMessageSafety } from './safetyHandler';
import { aggregatePatientContext, buildContextSummary } from './contextAggregator';
import { logger } from '../../utils/logger';

// ===========================================
// Agent Registry
// ===========================================

class AgentRegistry {
  private agents: Map<AgentType, BaseHealthAgent> = new Map();
  private defaultAgent: BaseHealthAgent;

  constructor() {
    // Register all agents
    this.register(new GeneralHealthAgent());
    this.register(new TriageAgent());
    this.register(new MedicationAgent());
    this.register(new MentalHealthAgent());
    this.register(new EmergencyAgent());

    // Set default fallback agent
    this.defaultAgent = this.agents.get('general-health')!;
  }

  register(agent: BaseHealthAgent): void {
    this.agents.set(agent.type, agent);
    logger.info(`Registered agent: ${agent.name} (${agent.type})`);
  }

  get(type: AgentType): BaseHealthAgent | undefined {
    return this.agents.get(type);
  }

  getDefault(): BaseHealthAgent {
    return this.defaultAgent;
  }

  getAll(): BaseHealthAgent[] {
    return Array.from(this.agents.values());
  }

  getCapabilities(): AgentCapability[] {
    return this.getAll().map(agent => agent.getCapability());
  }
}

// Singleton registry
const registry = new AgentRegistry();

// ===========================================
// Agent Router
// ===========================================

/**
 * Route a message to the appropriate agent
 */
export const routeToAgent = (message: string): AgentType => {
  const messageLower = message.toLowerCase();

  // Priority 1: Emergency detection (always first)
  const safetyResult = checkMessageSafety(message);
  if (safetyResult.level === 'emergency') {
    return 'emergency';
  }

  // Priority 2: Check each agent's trigger keywords
  for (const agent of registry.getAll()) {
    if (agent.shouldHandle(message)) {
      return agent.type;
    }
  }

  // Default: General health agent
  return 'general-health';
};

/**
 * Get agent instance by type
 */
export const getAgent = (type: AgentType): BaseHealthAgent => {
  return registry.get(type) || registry.getDefault();
};

/**
 * Get all available agent capabilities
 */
export const getAgentCapabilities = (): AgentCapability[] => {
  return registry.getCapabilities();
};

// ===========================================
// Orchestrator - Main Entry Point
// ===========================================

export interface OrchestratorRequest {
  userId: string;
  sessionId: string;
  message: string;
  forceAgent?: AgentType;
  includeContext?: boolean;
}

export interface OrchestratorResponse {
  agentUsed: AgentType;
  response: AgentResponse;
  contextUsed: boolean;
  processingTimeMs: number;
}

/**
 * Main orchestrator - processes user messages through the agent system
 */
export const processMessage = async (
  request: OrchestratorRequest
): Promise<OrchestratorResponse> => {
  const startTime = Date.now();
  
  logger.info(`Processing message for user: ${request.userId}, session: ${request.sessionId}`);

  // Step 1: Safety check
  const safetyResult = checkMessageSafety(request.message);
  logger.debug(`Safety check: ${safetyResult.level}`);

  // Step 2: Route to appropriate agent
  const agentType = request.forceAgent || routeToAgent(request.message);
  const agent = getAgent(agentType);
  logger.debug(`Routed to agent: ${agent.name}`);

  // Step 3: Load patient context if needed
  let context: PatientHealthContext | undefined;
  let contextUsed = false;

  if (agent.requiresContext && request.includeContext !== false) {
    try {
      context = await aggregatePatientContext(request.userId);
      contextUsed = true;
      logger.debug(`Context loaded: ${context.allergies.length} allergies, ${context.activeMedications.length} medications`);
    } catch (error) {
      logger.warn('Failed to load patient context:', error);
    }
  }

  // Step 4: Build agent request
  const agentRequest: AgentRequest = {
    agentType,
    userId: request.userId,
    sessionId: request.sessionId,
    message: request.message,
    context,
    metadata: {
      safetyLevel: safetyResult.level,
      contextSummary: context ? buildContextSummary(context) : undefined,
    },
  };

  // Step 5: Process through agent
  const response = await agent.process(agentRequest);

  // Step 6: Handle handoffs (multi-agent routing)
  if (response.handoffTo && response.handoffTo !== agentType) {
    logger.info(`Handoff: ${agentType} -> ${response.handoffTo}`);
    
    const handoffAgent = getAgent(response.handoffTo);
    const handoffRequest: AgentRequest = {
      ...agentRequest,
      agentType: response.handoffTo,
    };
    
    const handoffResponse = await handoffAgent.process(handoffRequest);
    
    return {
      agentUsed: response.handoffTo,
      response: handoffResponse,
      contextUsed,
      processingTimeMs: Date.now() - startTime,
    };
  }

  return {
    agentUsed: agentType,
    response,
    contextUsed,
    processingTimeMs: Date.now() - startTime,
  };
};

/**
 * Process document analysis request
 */
export const processDocumentAnalysis = async (
  userId: string,
  documentText: string,
  documentType: string
): Promise<AgentResponse> => {
  logger.info(`Document analysis request: type=${documentType}, length=${documentText.length}`);

  // Get document analyzer agent (or use general for now)
  const agent = getAgent('general-health');

  const request: AgentRequest = {
    agentType: 'document-analyzer',
    userId,
    sessionId: 'document-analysis',
    message: `Analyze this ${documentType}: ${documentText.substring(0, 500)}...`,
    metadata: {
      fullDocumentLength: documentText.length,
      documentType,
    },
  };

  return agent.process(request);
};

// ===========================================
// Export Registry for Extension
// ===========================================

export { registry as agentRegistry };
