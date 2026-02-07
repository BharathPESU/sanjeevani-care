// ===========================================
// Hospital Service
// ===========================================
// Hospital search and management

import { getFirestore, COLLECTIONS } from '../config/firebase';
import { Hospital } from '../types';
import { errors } from '../utils/errors';
import { logger } from '../utils/logger';

const db = () => getFirestore();

// ===========================================
// Search & Query Functions
// ===========================================

export interface HospitalSearchParams {
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  city?: string;
  type?: Hospital['type'];
  emergencyOnly?: boolean;
  hasAmbulance?: boolean;
  specialty?: string;
  open24x7?: boolean;
  limit?: number;
}

/**
 * Search hospitals with various filters
 */
export const searchHospitals = async (
  params: HospitalSearchParams
): Promise<Hospital[]> => {
  const {
    city,
    type,
    emergencyOnly = false,
    hasAmbulance = false,
    specialty,
    open24x7 = false,
    limit = 20,
  } = params;

  logger.debug('Searching hospitals with params:', params);

  let query = db()
    .collection(COLLECTIONS.HOSPITALS)
    .where('active', '==', true) as FirebaseFirestore.Query;

  // Apply filters
  if (city) {
    query = query.where('city', '==', city);
  }

  if (type) {
    query = query.where('type', '==', type);
  }

  if (emergencyOnly) {
    query = query.where('emergencyServices', '==', true);
  }

  if (hasAmbulance) {
    query = query.where('hasAmbulance', '==', true);
  }

  if (open24x7) {
    query = query.where('open24x7', '==', true);
  }

  const snapshot = await query.limit(limit).get();

  let hospitals = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as Hospital[];

  // Filter by specialty (array-contains limitation - do in memory)
  if (specialty) {
    hospitals = hospitals.filter((h) =>
      h.specialties?.some((s) => 
        s.toLowerCase().includes(specialty.toLowerCase())
      )
    );
  }

  // Sort by rating if available
  hospitals.sort((a, b) => (b.rating || 0) - (a.rating || 0));

  logger.debug(`Found ${hospitals.length} hospitals`);

  return hospitals;
};

/**
 * Search nearby hospitals using coordinates
 * Note: Firestore doesn't support native geospatial queries
 * This uses a bounding box approach + in-memory distance calculation
 */
export const searchNearbyHospitals = async (
  latitude: number,
  longitude: number,
  radiusKm: number = 10,
  filters: Omit<HospitalSearchParams, 'latitude' | 'longitude' | 'radiusKm'> = {}
): Promise<Array<Hospital & { distance: number }>> => {
  logger.debug(`Searching hospitals near (${latitude}, ${longitude}) within ${radiusKm}km`);

  // Calculate bounding box for initial filtering
  const latDelta = radiusKm / 111; // 1 degree ≈ 111km
  const lonDelta = radiusKm / (111 * Math.cos(latitude * (Math.PI / 180)));

  const minLat = latitude - latDelta;
  const maxLat = latitude + latDelta;
  const minLon = longitude - lonDelta;
  const maxLon = longitude + lonDelta;

  // Query with bounding box
  let query = db()
    .collection(COLLECTIONS.HOSPITALS)
    .where('active', '==', true)
    .where('location.latitude', '>=', minLat)
    .where('location.latitude', '<=', maxLat) as FirebaseFirestore.Query;

  if (filters.emergencyOnly) {
    query = query.where('emergencyServices', '==', true);
  }

  const snapshot = await query.get();

  // Filter and calculate distances
  const hospitalsWithDistance = snapshot.docs
    .map((doc) => {
      const hospital = { id: doc.id, ...doc.data() } as Hospital;
      
      // Filter by longitude (can't do compound inequality in Firestore)
      if (hospital.location.longitude < minLon || hospital.location.longitude > maxLon) {
        return null;
      }

      // Calculate actual distance
      const distance = calculateDistance(
        latitude,
        longitude,
        hospital.location.latitude,
        hospital.location.longitude
      );

      // Filter by actual radius
      if (distance > radiusKm) {
        return null;
      }

      return { ...hospital, distance: Math.round(distance * 100) / 100 };
    })
    .filter((h): h is Hospital & { distance: number } => h !== null);

  // Apply additional filters
  let filtered = hospitalsWithDistance;

  if (filters.type) {
    filtered = filtered.filter((h) => h.type === filters.type);
  }

  if (filters.hasAmbulance) {
    filtered = filtered.filter((h) => h.hasAmbulance);
  }

  if (filters.open24x7) {
    filtered = filtered.filter((h) => h.open24x7);
  }

  if (filters.specialty) {
    filtered = filtered.filter((h) =>
      h.specialties?.some((s) =>
        s.toLowerCase().includes(filters.specialty!.toLowerCase())
      )
    );
  }

  // Sort by distance
  filtered.sort((a, b) => a.distance - b.distance);

  // Apply limit
  const limit = filters.limit || 20;
  
  logger.debug(`Found ${filtered.length} nearby hospitals`);

  return filtered.slice(0, limit);
};

/**
 * Get emergency hospitals (for quick emergency access)
 */
export const getEmergencyHospitals = async (
  latitude: number,
  longitude: number,
  limit: number = 5
): Promise<Array<Hospital & { distance: number }>> => {
  return searchNearbyHospitals(latitude, longitude, 25, {
    emergencyOnly: true,
    open24x7: true,
    limit,
  });
};

/**
 * Get hospitals with ambulance service
 */
export const getHospitalsWithAmbulance = async (
  latitude: number,
  longitude: number,
  limit: number = 10
): Promise<Array<Hospital & { distance: number }>> => {
  return searchNearbyHospitals(latitude, longitude, 15, {
    hasAmbulance: true,
    limit,
  });
};

// ===========================================
// CRUD Operations
// ===========================================

/**
 * Get hospital by ID
 */
export const getHospitalById = async (hospitalId: string): Promise<Hospital> => {
  const doc = await db().collection(COLLECTIONS.HOSPITALS).doc(hospitalId).get();

  if (!doc.exists) {
    throw errors.notFound('Hospital');
  }

  return { id: doc.id, ...doc.data() } as Hospital;
};

/**
 * Get multiple hospitals by IDs
 */
export const getHospitalsByIds = async (hospitalIds: string[]): Promise<Hospital[]> => {
  if (hospitalIds.length === 0) return [];

  const chunks = chunkArray(hospitalIds, 10); // Firestore limit
  const results: Hospital[] = [];

  for (const chunk of chunks) {
    const snapshot = await db()
      .collection(COLLECTIONS.HOSPITALS)
      .where('__name__', 'in', chunk)
      .get();

    results.push(
      ...snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as Hospital))
    );
  }

  return results;
};

/**
 * Get all cities with hospitals
 */
export const getHospitalCities = async (): Promise<string[]> => {
  const snapshot = await db()
    .collection(COLLECTIONS.HOSPITALS)
    .where('active', '==', true)
    .select('city')
    .get();

  const cities = new Set<string>();
  snapshot.docs.forEach((doc) => {
    const city = doc.data().city;
    if (city) cities.add(city);
  });

  return Array.from(cities).sort();
};

/**
 * Get available specialties
 */
export const getAvailableSpecialties = async (): Promise<string[]> => {
  const snapshot = await db()
    .collection(COLLECTIONS.HOSPITALS)
    .where('active', '==', true)
    .select('specialties')
    .get();

  const specialties = new Set<string>();
  snapshot.docs.forEach((doc) => {
    const specs = doc.data().specialties as string[];
    specs?.forEach((s) => specialties.add(s));
  });

  return Array.from(specialties).sort();
};

// ===========================================
// Helper Functions
// ===========================================

/**
 * Calculate distance between two points using Haversine formula
 */
function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  
  return R * c;
}

function toRad(degrees: number): number {
  return degrees * (Math.PI / 180);
}

function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}
