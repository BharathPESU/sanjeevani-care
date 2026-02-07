// ===========================================
// Sanjeevani Care - Type Definitions
// ===========================================
// Shared types for the entire backend

// ============ USER & PROFILE ============
export interface User {
  uid: string;
  email: string;
  displayName: string;
  phoneNumber?: string;
  photoURL?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserProfile {
  uid: string;
  email: string;
  phone?: string;
  fullName: string;
  age: number;
  gender: 'male' | 'female' | 'other';
  dateOfBirth: string;
  bloodGroup: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
  height: number; // in cm
  weight: number; // in kg
  allergies: string[];
  medicalConditions: string[];
  emergencyContacts: EmergencyContact[];
  insurance?: InsuranceInfo;
  createdAt: Date;
  updatedAt: Date;
}

export interface EmergencyContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
  photoURL?: string;
}

export interface InsuranceInfo {
  provider: string;
  policyNumber: string;
  validTill: string;
  type: 'basic' | 'premium' | 'corporate';
}

// ============ DOCTORS & APPOINTMENTS ============
export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  qualifications: string[];
  experience: number; // years
  rating: number;
  reviewCount: number;
  hospital: string;
  hospitalAddress: string;
  available: boolean;
  consultationFee: number;
  photoURL: string;
  availableSlots: TimeSlot[];
  languages: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface TimeSlot {
  id: string;
  date: string; // ISO date string YYYY-MM-DD
  startTime: string; // HH:mm format (24-hour)
  endTime: string; // HH:mm format (24-hour)
  isBooked: boolean;
  bookedBy?: string; // patientId if booked
  appointmentId?: string; // linked appointment if booked
}

export type AppointmentStatus = 'pending' | 'confirmed' | 'scheduled' | 'in-progress' | 'completed' | 'cancelled' | 'no-show' | 'rescheduled';
export type AppointmentType = 'in-person' | 'video' | 'phone';

export interface Appointment {
  id: string;
  // Patient info
  patientId: string;
  patientName: string;
  patientPhone?: string;
  // Doctor info
  doctorId: string;
  doctorName: string;
  specialty: string;
  // Hospital info (linking appointment with hospital)
  hospitalId?: string;
  hospitalName?: string;
  hospitalAddress?: string;
  // Timing
  date: string; // YYYY-MM-DD
  timeSlot: TimeSlot;
  duration: number; // minutes
  // Status & Type
  status: AppointmentStatus;
  type: AppointmentType;
  // Medical info
  symptoms?: string[];
  chiefComplaint?: string;
  notes?: string;
  // Outcome
  prescription?: string; // File URL
  doctorNotes?: string;
  followUpDate?: string;
  // Fees
  consultationFee: number;
  paymentStatus: 'pending' | 'paid' | 'refunded' | 'waived';
  paymentId?: string;
  // Cancellation/Reschedule
  cancelledAt?: Date;
  cancelledBy?: 'patient' | 'doctor' | 'system';
  cancellationReason?: string;
  rescheduledFrom?: string; // Original appointment ID
  // Reminders
  reminderSent: boolean;
  reminderSentAt?: Date;
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
  confirmedAt?: Date;
  completedAt?: Date;
}

// ============ MEDICINES & REMINDERS ============
export type MedicineType = 'pill' | 'syrup' | 'injection' | 'drops' | 'cream' | 'inhaler' | 'patch' | 'spray';
export type MedicineFrequency = 'once' | 'twice' | 'thrice' | 'four-times' | 'custom' | 'as-needed';
export type MedicineLogStatus = 'pending' | 'taken' | 'missed' | 'skipped' | 'snoozed';

export interface Medicine {
  id: string;
  userId: string;
  name: string;
  genericName?: string;
  dosage: string;
  dosageUnit?: 'mg' | 'ml' | 'g' | 'units' | 'drops' | 'puffs';
  type: MedicineType;
  frequency: MedicineFrequency;
  times: string[]; // Array of HH:mm times (24-hour format)
  // Schedule
  startDate: string; // YYYY-MM-DD
  endDate?: string;
  daysOfWeek?: number[]; // 0-6 for Sun-Sat, empty = daily
  // Additional info
  instructions?: string;
  prescribedBy?: string;
  prescriptionId?: string; // Link to medical record
  refillReminder?: boolean;
  refillDate?: string;
  quantity?: number;
  quantityUnit?: string;
  // Notification settings
  notificationsEnabled: boolean;
  reminderMinutesBefore: number; // e.g., 5 mins before
  snoozeMinutes: number; // default snooze duration
  // Status
  active: boolean;
  paused: boolean;
  pausedUntil?: string;
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
}

export interface MedicineLog {
  id: string;
  medicineId: string;
  medicineName: string; // Denormalized for easier queries
  userId: string;
  // Timing
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  scheduledAt: Date; // Full datetime for sorting
  // Status
  status: MedicineLogStatus;
  takenAt?: Date;
  snoozedUntil?: Date;
  snoozeCount?: number;
  // Tracking
  notes?: string;
  dosageTaken?: string; // Actual dosage if different
  sideEffects?: string[];
  // Notification
  notificationSent: boolean;
  notificationSentAt?: Date;
  reminderCount: number; // How many reminders sent
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
}

// Pending reminder for Cloud Scheduler
export interface MedicineReminder {
  id: string;
  logId: string;
  medicineId: string;
  medicineName: string;
  userId: string;
  userFcmToken?: string;
  scheduledAt: Date;
  reminderTime: Date; // When to send (scheduledAt - reminderMinutesBefore)
  status: 'pending' | 'sent' | 'failed' | 'cancelled';
  retryCount: number;
  createdAt: Date;
  processedAt?: Date;
  error?: string;
}

// User notification preferences
export interface NotificationPreferences {
  userId: string;
  fcmTokens: string[]; // Multiple devices
  medicineReminders: boolean;
  appointmentReminders: boolean;
  healthTips: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart?: string; // HH:mm
  quietHoursEnd?: string;
  timezone: string;
  updatedAt: Date;
}

// ============ MEDICAL RECORDS ============
export type RecordProcessingStatus = 'pending' | 'processing' | 'analyzed' | 'failed';

export interface MedicalRecord {
  id: string;
  userId: string;
  type: 'prescription' | 'lab-report' | 'scan' | 'discharge-summary' | 'other';
  title: string;
  description?: string;
  
  // File info
  fileURL: string;
  filePath: string;           // GCS path for internal use
  fileType: string;           // MIME type
  fileSize: number;           // bytes
  originalFileName: string;
  
  // Processing status
  status: RecordProcessingStatus;
  processingError?: string;
  analyzedAt?: Date;
  
  // AI Analysis results
  aiSummary?: string;
  extractedData?: {
    medications?: string[];
    diagnoses?: string[];
    testResults?: Array<{
      name: string;
      value: string;
      unit?: string;
      normalRange?: string;
      isAbnormal?: boolean;
    }>;
    doctorNotes?: string;
    recommendations?: string[];
  };
  
  // Metadata
  recordDate: string;         // Date of the medical record
  uploadedAt: Date;
  doctorName?: string;
  hospitalName?: string;
  tags: string[];
  
  createdAt: Date;
  updatedAt: Date;
}

// ============ AI CHAT ============
export interface ChatMessage {
  id: string;
  userId: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface ChatSession {
  id: string;
  userId: string;
  startedAt: Date;
  lastMessageAt: Date;
  messageCount: number;
  active: boolean;
}

// ============ HOSPITALS ============
export interface Hospital {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  emergencyPhone?: string;
  
  // Location for geospatial queries
  location: {
    latitude: number;
    longitude: number;
  };
  // Geohash for efficient location queries (Firebase doesn't support native geo)
  geohash?: string;
  
  type: 'government' | 'private' | 'clinic' | 'specialty';
  
  // Emergency capabilities
  emergencyServices: boolean;
  emergencyTypes: string[];  // ['trauma', 'cardiac', 'pediatric', 'maternity']
  hasAmbulance: boolean;
  ambulanceCount?: number;
  
  // Facilities
  facilities: string[];      // ['ICU', 'NICU', 'CT Scan', 'MRI', 'Blood Bank']
  specialties: string[];     // ['Cardiology', 'Neurology', 'Orthopedics']
  bedCount?: number;
  
  // Operational
  open24x7: boolean;
  openNow?: boolean;
  operatingHours?: {
    open: string;   // "08:00"
    close: string;  // "22:00"
  };
  
  // Ratings & Info
  rating?: number;
  reviewCount?: number;
  photoURL?: string;
  website?: string;
  
  // Status
  verified: boolean;
  active: boolean;
  
  createdAt: Date;
  updatedAt: Date;
}

// ============ AMBULANCE ============
export type AmbulanceType = 'basic' | 'advanced' | 'icu' | 'neonatal';

export type AmbulanceRequestStatus = 
  | 'pending'       // Request created, awaiting dispatch
  | 'dispatched'    // Ambulance assigned and en route
  | 'arrived'       // Ambulance arrived at pickup
  | 'in-transit'    // Patient in ambulance, heading to hospital
  | 'completed'     // Patient delivered to hospital
  | 'cancelled';    // Request cancelled

export interface AmbulanceRequest {
  id: string;
  
  // Patient info
  patientId: string;
  patientName: string;
  patientPhone: string;
  
  // Pickup location
  pickupLocation: {
    latitude: number;
    longitude: number;
    address: string;
    landmark?: string;
  };
  
  // Destination (optional - may be determined by dispatcher)
  destinationHospitalId?: string;
  destinationHospital?: string;
  
  // Emergency details
  emergencyType: string;       // 'accident', 'cardiac', 'maternity', 'general'
  emergencyDescription: string;
  patientCondition: string;    // 'critical', 'serious', 'stable'
  ambulanceType: AmbulanceType;
  
  // Status tracking
  status: AmbulanceRequestStatus;
  statusHistory: Array<{
    status: AmbulanceRequestStatus;
    timestamp: Date;
    note?: string;
    updatedBy?: string;
  }>;
  
  // Assigned ambulance (after dispatch)
  assignedAmbulanceId?: string;
  assignedAmbulance?: {
    vehicleNumber: string;
    driverName: string;
    driverPhone: string;
    paramedicName?: string;
  };
  
  // Tracking
  estimatedArrival?: Date;
  actualArrival?: Date;
  
  // Timestamps
  requestedAt: Date;
  dispatchedAt?: Date;
  arrivedAt?: Date;
  completedAt?: Date;
  
  createdAt: Date;
  updatedAt: Date;
}

export interface Ambulance {
  id: string;
  hospitalId: string;
  vehicleNumber: string;
  type: AmbulanceType;
  
  // Crew
  driverName: string;
  driverPhone: string;
  paramedicName?: string;
  paramedicPhone?: string;
  
  // Status
  status: 'available' | 'busy' | 'offline' | 'maintenance';
  currentLocation?: {
    latitude: number;
    longitude: number;
    lastUpdated: Date;
  };
  
  // Equipment
  equipment: string[];  // ['oxygen', 'defibrillator', 'ventilator']
  
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// ============ API RESPONSES ============
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  pagination?: PaginationInfo;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

// ============ REQUEST TYPES ============
export interface CreateAppointmentRequest {
  doctorId: string;
  hospitalId?: string; // Optional - auto-filled from doctor if not provided
  date: string; // YYYY-MM-DD
  slotId: string;
  type: AppointmentType;
  symptoms?: string[];
  chiefComplaint?: string;
  notes?: string;
  patientName?: string; // If booking for someone else
  patientPhone?: string;
}

export interface RescheduleAppointmentRequest {
  newDate: string;
  newSlotId: string;
  reason?: string;
}

export interface UpdateProfileRequest {
  fullName?: string;
  phone?: string;
  age?: number;
  gender?: 'male' | 'female' | 'other';
  dateOfBirth?: string;
  bloodGroup?: string;
  height?: number;
  weight?: number;
  allergies?: string[];
  medicalConditions?: string[];
}

export interface AddMedicineRequest {
  name: string;
  genericName?: string;
  dosage: string;
  dosageUnit?: Medicine['dosageUnit'];
  type: MedicineType;
  frequency: MedicineFrequency;
  times: string[]; // HH:mm format
  startDate: string;
  endDate?: string;
  daysOfWeek?: number[];
  instructions?: string;
  prescribedBy?: string;
  prescriptionId?: string;
  refillReminder?: boolean;
  refillDate?: string;
  quantity?: number;
  quantityUnit?: string;
  notificationsEnabled?: boolean;
  reminderMinutesBefore?: number;
  snoozeMinutes?: number;
}

export interface LogMedicineIntakeRequest {
  scheduledDate: string;
  scheduledTime: string;
  status: MedicineLogStatus;
  notes?: string;
  dosageTaken?: string;
  sideEffects?: string[];
}

export interface SendMessageRequest {
  message: string;
  sessionId?: string;
}

// ============ AUTH ============
export interface DecodedToken {
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
  email_verified?: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: DecodedToken;
    }
  }
}
