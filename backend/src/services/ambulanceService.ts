// ===========================================
// Ambulance Service
// ===========================================
// Ambulance request management and tracking

import { getFirestore, COLLECTIONS } from '../config/firebase';
import { 
  AmbulanceRequest, 
  AmbulanceRequestStatus, 
  Ambulance,
  AmbulanceType 
} from '../types';
import { errors } from '../utils/errors';
import { logger } from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';
import * as hospitalService from './hospitalService';

const db = () => getFirestore();

// ===========================================
// Request Creation
// ===========================================

export interface CreateAmbulanceRequestData {
  patientName: string;
  patientPhone: string;
  pickupLocation: {
    latitude: number;
    longitude: number;
    address: string;
    landmark?: string;
  };
  emergencyType: string;
  emergencyDescription: string;
  patientCondition: 'critical' | 'serious' | 'stable';
  ambulanceType?: AmbulanceType;
  destinationHospitalId?: string;
}

/**
 * Create a new ambulance request
 */
export const createAmbulanceRequest = async (
  patientId: string,
  data: CreateAmbulanceRequestData
): Promise<AmbulanceRequest> => {
  const requestId = uuidv4();
  const now = new Date();

  logger.info(`Creating ambulance request for patient: ${patientId}`);

  // Determine ambulance type based on condition if not specified
  const ambulanceType = data.ambulanceType || determineAmbulanceType(data.patientCondition);

  // Get destination hospital name if ID provided
  let destinationHospital: string | undefined;
  if (data.destinationHospitalId) {
    try {
      const hospital = await hospitalService.getHospitalById(data.destinationHospitalId);
      destinationHospital = hospital.name;
    } catch {
      // Hospital not found, continue without
    }
  }

  const request: AmbulanceRequest = {
    id: requestId,
    patientId,
    patientName: data.patientName,
    patientPhone: data.patientPhone,
    pickupLocation: data.pickupLocation,
    destinationHospitalId: data.destinationHospitalId,
    destinationHospital,
    emergencyType: data.emergencyType,
    emergencyDescription: data.emergencyDescription,
    patientCondition: data.patientCondition,
    ambulanceType,
    status: 'pending',
    statusHistory: [
      {
        status: 'pending',
        timestamp: now,
        note: 'Request created',
      },
    ],
    requestedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  await db().collection(COLLECTIONS.AMBULANCE_REQUESTS).doc(requestId).set(request);

  logger.info(`Ambulance request created: ${requestId}`);

  // In a real system, this would trigger a notification to dispatchers
  // await notifyDispatchers(request);

  return request;
};

/**
 * Determine ambulance type based on patient condition
 */
function determineAmbulanceType(condition: string): AmbulanceType {
  switch (condition) {
    case 'critical':
      return 'icu';
    case 'serious':
      return 'advanced';
    default:
      return 'basic';
  }
}

// ===========================================
// Status Management
// ===========================================

/**
 * Update ambulance request status
 */
export const updateRequestStatus = async (
  requestId: string,
  newStatus: AmbulanceRequestStatus,
  note?: string,
  updatedBy?: string
): Promise<AmbulanceRequest> => {
  const requestRef = db().collection(COLLECTIONS.AMBULANCE_REQUESTS).doc(requestId);
  const doc = await requestRef.get();

  if (!doc.exists) {
    throw errors.notFound('Ambulance request');
  }

  const request = { id: doc.id, ...doc.data() } as AmbulanceRequest;
  const now = new Date();

  // Validate status transition
  validateStatusTransition(request.status, newStatus);

  // Build update data
  const updateData: Partial<AmbulanceRequest> = {
    status: newStatus,
    statusHistory: [
      ...request.statusHistory,
      {
        status: newStatus,
        timestamp: now,
        note,
        updatedBy,
      },
    ],
    updatedAt: now,
  };

  // Set specific timestamps based on status
  switch (newStatus) {
    case 'dispatched':
      updateData.dispatchedAt = now;
      break;
    case 'arrived':
      updateData.arrivedAt = now;
      updateData.actualArrival = now;
      break;
    case 'completed':
      updateData.completedAt = now;
      break;
  }

  await requestRef.update(updateData);

  logger.info(`Ambulance request ${requestId} status updated to: ${newStatus}`);

  return { ...request, ...updateData };
};

/**
 * Assign ambulance to request
 */
export const assignAmbulance = async (
  requestId: string,
  ambulanceId: string,
  estimatedArrivalMinutes?: number
): Promise<AmbulanceRequest> => {
  const requestRef = db().collection(COLLECTIONS.AMBULANCE_REQUESTS).doc(requestId);
  const ambulanceRef = db().collection(COLLECTIONS.AMBULANCES).doc(ambulanceId);

  const [requestDoc, ambulanceDoc] = await Promise.all([
    requestRef.get(),
    ambulanceRef.get(),
  ]);

  if (!requestDoc.exists) {
    throw errors.notFound('Ambulance request');
  }

  if (!ambulanceDoc.exists) {
    throw errors.notFound('Ambulance');
  }

  const ambulance = ambulanceDoc.data() as Ambulance;
  const now = new Date();

  // Calculate estimated arrival
  const estimatedArrival = estimatedArrivalMinutes
    ? new Date(now.getTime() + estimatedArrivalMinutes * 60 * 1000)
    : undefined;

  const updateData: Partial<AmbulanceRequest> = {
    assignedAmbulanceId: ambulanceId,
    assignedAmbulance: {
      vehicleNumber: ambulance.vehicleNumber,
      driverName: ambulance.driverName,
      driverPhone: ambulance.driverPhone,
      paramedicName: ambulance.paramedicName,
    },
    estimatedArrival,
    updatedAt: now,
  };

  await requestRef.update(updateData);

  // Update ambulance status to busy
  await ambulanceRef.update({
    status: 'busy',
    updatedAt: now,
  });

  logger.info(`Ambulance ${ambulanceId} assigned to request ${requestId}`);

  // Update status to dispatched
  return updateRequestStatus(requestId, 'dispatched', `Ambulance ${ambulance.vehicleNumber} dispatched`);
};

/**
 * Cancel ambulance request
 */
export const cancelRequest = async (
  requestId: string,
  patientId: string,
  reason?: string
): Promise<AmbulanceRequest> => {
  const requestRef = db().collection(COLLECTIONS.AMBULANCE_REQUESTS).doc(requestId);
  const doc = await requestRef.get();

  if (!doc.exists) {
    throw errors.notFound('Ambulance request');
  }

  const request = { id: doc.id, ...doc.data() } as AmbulanceRequest;

  // Verify ownership
  if (request.patientId !== patientId) {
    throw errors.forbidden('You can only cancel your own requests');
  }

  // Can only cancel pending or dispatched requests
  if (!['pending', 'dispatched'].includes(request.status)) {
    throw errors.badRequest('Cannot cancel request in current status');
  }

  // If ambulance was assigned, free it up
  if (request.assignedAmbulanceId) {
    await db().collection(COLLECTIONS.AMBULANCES).doc(request.assignedAmbulanceId).update({
      status: 'available',
      updatedAt: new Date(),
    });
  }

  return updateRequestStatus(requestId, 'cancelled', reason || 'Cancelled by patient', patientId);
};

/**
 * Validate status transitions
 */
function validateStatusTransition(
  currentStatus: AmbulanceRequestStatus,
  newStatus: AmbulanceRequestStatus
): void {
  const validTransitions: Record<AmbulanceRequestStatus, AmbulanceRequestStatus[]> = {
    'pending': ['dispatched', 'cancelled'],
    'dispatched': ['arrived', 'cancelled'],
    'arrived': ['in-transit', 'cancelled'],
    'in-transit': ['completed'],
    'completed': [],
    'cancelled': [],
  };

  if (!validTransitions[currentStatus].includes(newStatus)) {
    throw errors.badRequest(
      `Cannot transition from ${currentStatus} to ${newStatus}`
    );
  }
}

// ===========================================
// Query Functions
// ===========================================

/**
 * Get ambulance request by ID
 */
export const getRequestById = async (
  requestId: string,
  patientId?: string
): Promise<AmbulanceRequest> => {
  const doc = await db().collection(COLLECTIONS.AMBULANCE_REQUESTS).doc(requestId).get();

  if (!doc.exists) {
    throw errors.notFound('Ambulance request');
  }

  const request = { id: doc.id, ...doc.data() } as AmbulanceRequest;

  // If patientId provided, verify ownership
  if (patientId && request.patientId !== patientId) {
    throw errors.forbidden('You do not have access to this request');
  }

  return request;
};

/**
 * Get ambulance by ID
 */
export const getAmbulanceById = async (ambulanceId: string): Promise<Ambulance> => {
  const doc = await db().collection(COLLECTIONS.AMBULANCES).doc(ambulanceId).get();

  if (!doc.exists) {
    throw errors.notFound('Ambulance');
  }

  return { id: doc.id, ...doc.data() } as Ambulance;
};

/**
 * Get assigned ambulance current location for a request
 */
export const getRequestAmbulanceLocation = async (
  requestId: string,
  patientId: string
): Promise<
  | {
      ambulanceId: string;
      vehicleNumber: string;
      status: Ambulance['status'];
      currentLocation: Ambulance['currentLocation'] | null;
    }
  | null
> => {
  const request = await getRequestById(requestId, patientId);

  if (!request.assignedAmbulanceId) {
    return null;
  }

  const ambulance = await getAmbulanceById(request.assignedAmbulanceId);

  return {
    ambulanceId: ambulance.id,
    vehicleNumber: ambulance.vehicleNumber,
    status: ambulance.status,
    currentLocation: ambulance.currentLocation ?? null,
  };
};

/**
 * Get patient's ambulance requests
 */
export const getPatientRequests = async (
  patientId: string,
  activeOnly: boolean = false
): Promise<AmbulanceRequest[]> => {
  let query = db()
    .collection(COLLECTIONS.AMBULANCE_REQUESTS)
    .where('patientId', '==', patientId) as FirebaseFirestore.Query;

  if (activeOnly) {
    query = query.where('status', 'in', ['pending', 'dispatched', 'arrived', 'in-transit']);
  }

  const snapshot = await query.orderBy('requestedAt', 'desc').limit(20).get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as AmbulanceRequest[];
};

/**
 * Get active request for patient (if any)
 */
export const getActiveRequest = async (
  patientId: string
): Promise<AmbulanceRequest | null> => {
  const snapshot = await db()
    .collection(COLLECTIONS.AMBULANCE_REQUESTS)
    .where('patientId', '==', patientId)
    .where('status', 'in', ['pending', 'dispatched', 'arrived', 'in-transit'])
    .orderBy('requestedAt', 'desc')
    .limit(1)
    .get();

  if (snapshot.empty) {
    return null;
  }

  return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as AmbulanceRequest;
};

// ===========================================
// Ambulance Management
// ===========================================

/**
 * Get available ambulances near a location
 */
export const getAvailableAmbulances = async (
  latitude: number,
  longitude: number,
  radiusKm: number = 10,
  type?: AmbulanceType
): Promise<Ambulance[]> => {
  // First get hospitals with ambulances near location
  const hospitals = await hospitalService.searchNearbyHospitals(
    latitude,
    longitude,
    radiusKm,
    { hasAmbulance: true }
  );

  const hospitalIds = hospitals.map((h) => h.id);

  if (hospitalIds.length === 0) {
    return [];
  }

  // Get available ambulances from those hospitals
  let query = db()
    .collection(COLLECTIONS.AMBULANCES)
    .where('hospitalId', 'in', hospitalIds.slice(0, 10)) // Firestore limit
    .where('status', '==', 'available')
    .where('active', '==', true) as FirebaseFirestore.Query;

  if (type) {
    query = query.where('type', '==', type);
  }

  const snapshot = await query.get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as Ambulance[];
};

/**
 * Update ambulance location (for real-time tracking)
 */
export const updateAmbulanceLocation = async (
  ambulanceId: string,
  latitude: number,
  longitude: number
): Promise<void> => {
  await db().collection(COLLECTIONS.AMBULANCES).doc(ambulanceId).update({
    currentLocation: {
      latitude,
      longitude,
      lastUpdated: new Date(),
    },
    updatedAt: new Date(),
  });
};

// ===========================================
// Statistics
// ===========================================

/**
 * Get request statistics for a patient
 */
export const getPatientStats = async (
  patientId: string
): Promise<{
  total: number;
  completed: number;
  cancelled: number;
  active: number;
}> => {
  const requests = await getPatientRequests(patientId);

  return {
    total: requests.length,
    completed: requests.filter((r) => r.status === 'completed').length,
    cancelled: requests.filter((r) => r.status === 'cancelled').length,
    active: requests.filter((r) => 
      ['pending', 'dispatched', 'arrived', 'in-transit'].includes(r.status)
    ).length,
  };
};
