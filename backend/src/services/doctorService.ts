// ===========================================
// Doctor Service
// ===========================================

import { getFirestore, COLLECTIONS } from '../config/firebase';
import { Doctor, TimeSlot, PaginationInfo } from '../types';
import { errors } from '../utils/errors';

const db = () => getFirestore();

interface SearchDoctorsParams {
  query?: string;
  specialty?: string;
  available?: boolean;
  minRating?: number;
  page: number;
  limit: number;
}

interface DoctorsResult {
  doctors: Doctor[];
  pagination: PaginationInfo;
}

/**
 * Search and filter doctors
 */
export const searchDoctors = async (params: SearchDoctorsParams): Promise<DoctorsResult> => {
  const { query, specialty, available, minRating, page, limit } = params;
  
  let queryRef = db().collection(COLLECTIONS.DOCTORS).orderBy('rating', 'desc');

  // Apply filters
  if (specialty) {
    queryRef = queryRef.where('specialty', '==', specialty);
  }

  if (available !== undefined) {
    queryRef = queryRef.where('available', '==', available);
  }

  if (minRating !== undefined) {
    queryRef = queryRef.where('rating', '>=', minRating);
  }

  // Get total count (for pagination)
  const countSnapshot = await queryRef.count().get();
  const total = countSnapshot.data().count;

  // Apply pagination
  const offset = (page - 1) * limit;
  const snapshot = await queryRef.offset(offset).limit(limit).get();

  let doctors = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as Doctor[];

  // Client-side text search (if query provided)
  if (query) {
    const queryLower = query.toLowerCase();
    doctors = doctors.filter(
      (doc) =>
        doc.name.toLowerCase().includes(queryLower) ||
        doc.specialty.toLowerCase().includes(queryLower) ||
        doc.hospital.toLowerCase().includes(queryLower)
    );
  }

  const totalPages = Math.ceil(total / limit);

  return {
    doctors,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
};

/**
 * Get doctor by ID
 */
export const getDoctorById = async (doctorId: string): Promise<Doctor> => {
  const doc = await db().collection(COLLECTIONS.DOCTORS).doc(doctorId).get();

  if (!doc.exists) {
    throw errors.notFound('Doctor');
  }

  return { id: doc.id, ...doc.data() } as Doctor;
};

/**
 * Get available time slots for a doctor on a specific date
 */
export const getAvailableSlots = async (
  doctorId: string, 
  date: string
): Promise<TimeSlot[]> => {
  const doctor = await getDoctorById(doctorId);
  
  // Filter slots for the given date that are not booked
  return (doctor.availableSlots || []).filter(
    (slot) => slot.date === date && !slot.isBooked
  );
};

/**
 * Get all specialties (for filter dropdown)
 */
export const getSpecialties = async (): Promise<string[]> => {
  const snapshot = await db().collection(COLLECTIONS.DOCTORS).get();
  
  const specialties = new Set<string>();
  snapshot.docs.forEach((doc) => {
    const data = doc.data();
    if (data.specialty) {
      specialties.add(data.specialty);
    }
  });

  return Array.from(specialties).sort();
};

/**
 * Seed initial doctors data (for development)
 */
export const seedDoctors = async (): Promise<void> => {
  const doctors: Omit<Doctor, 'id'>[] = [
    {
      name: 'Dr. Anjali Sharma',
      specialty: 'Cardiologist',
      qualifications: ['MBBS', 'MD', 'DM Cardiology'],
      experience: 12,
      rating: 4.8,
      reviewCount: 245,
      hospital: 'Apollo Heart Center',
      hospitalAddress: 'Saket, New Delhi',
      available: true,
      consultationFee: 1500,
      photoURL: 'https://picsum.photos/100/100?random=1',
      availableSlots: generateSlots('1'),
      languages: ['Hindi', 'English'],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: 'Dr. Rajesh Kumar',
      specialty: 'General Physician',
      qualifications: ['MBBS', 'MD'],
      experience: 8,
      rating: 4.5,
      reviewCount: 180,
      hospital: 'City Care Clinic',
      hospitalAddress: 'Connaught Place, New Delhi',
      available: true,
      consultationFee: 800,
      photoURL: 'https://picsum.photos/100/100?random=2',
      availableSlots: generateSlots('2'),
      languages: ['Hindi', 'English', 'Punjabi'],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: 'Dr. Priya Desai',
      specialty: 'Orthopedic',
      qualifications: ['MBBS', 'MS Orthopedics'],
      experience: 15,
      rating: 4.9,
      reviewCount: 320,
      hospital: 'Fortis Hospital',
      hospitalAddress: 'Vasant Kunj, New Delhi',
      available: false,
      consultationFee: 2000,
      photoURL: 'https://picsum.photos/100/100?random=3',
      availableSlots: [],
      languages: ['Hindi', 'English', 'Gujarati'],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: 'Dr. Amit Verma',
      specialty: 'Dermatologist',
      qualifications: ['MBBS', 'MD Dermatology'],
      experience: 10,
      rating: 4.6,
      reviewCount: 198,
      hospital: 'Max Super Speciality',
      hospitalAddress: 'Saket, New Delhi',
      available: true,
      consultationFee: 1200,
      photoURL: 'https://picsum.photos/100/100?random=4',
      availableSlots: generateSlots('4'),
      languages: ['Hindi', 'English'],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  const batch = db().batch();
  
  doctors.forEach((doctor) => {
    const docRef = db().collection(COLLECTIONS.DOCTORS).doc();
    batch.set(docRef, doctor);
  });

  await batch.commit();
};

// Helper to generate sample time slots
function generateSlots(doctorId: string): TimeSlot[] {
  const slots: TimeSlot[] = [];
  const today = new Date();
  
  for (let day = 0; day < 7; day++) {
    const date = new Date(today);
    date.setDate(today.getDate() + day);
    const dateStr = date.toISOString().split('T')[0];

    const times = ['09:00', '10:00', '11:00', '14:00', '15:00', '16:00'];
    
    times.forEach((time, index) => {
      slots.push({
        id: `${doctorId}-${dateStr}-${index}`,
        date: dateStr,
        startTime: time,
        endTime: `${parseInt(time) + 1}:00`,
        isBooked: Math.random() > 0.7, // 30% booked
      });
    });
  }

  return slots;
}
