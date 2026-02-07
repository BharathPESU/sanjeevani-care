// ===========================================
// API Client Configuration
// ===========================================
// Handles all HTTP requests to the backend

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';

// Get Firebase auth token (to be set from auth context)
let authToken: string | null = null;

export const setAuthToken = (token: string | null) => {
  authToken = token;
};

// Generic fetch wrapper with auth
const fetchWithAuth = async (
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> => {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (authToken) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || error.message || 'Request failed');
  }

  return response;
};

// API Response type
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// ===========================================
// Profile API
// ===========================================
export const profileApi = {
  get: async () => {
    const res = await fetchWithAuth('/api/profile');
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  update: async (updates: Record<string, any>) => {
    const res = await fetchWithAuth('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  getEmergencyContacts: async () => {
    const res = await fetchWithAuth('/api/profile/emergency-contacts');
    const data: ApiResponse<any> = await res.json();
    return data.data || [];
  },

  addEmergencyContact: async (contact: { name: string; relation: string; phone: string }) => {
    const res = await fetchWithAuth('/api/profile/emergency-contacts', {
      method: 'POST',
      body: JSON.stringify(contact),
    });
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  removeEmergencyContact: async (contactId: string) => {
    await fetchWithAuth(`/api/profile/emergency-contacts/${contactId}`, {
      method: 'DELETE',
    });
  },
};

// ===========================================
// Doctors API
// ===========================================
export const doctorsApi = {
  search: async (params: {
    query?: string;
    specialty?: string;
    available?: boolean;
    minRating?: number;
    page?: number;
    limit?: number;
  } = {}) => {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        searchParams.append(key, String(value));
      }
    });

    const res = await fetchWithAuth(`/api/doctors?${searchParams}`);
    const data: ApiResponse<any[]> = await res.json();
    return { doctors: data.data, pagination: data.pagination };
  },

  getById: async (doctorId: string) => {
    const res = await fetchWithAuth(`/api/doctors/${doctorId}`);
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  getSpecialties: async () => {
    const res = await fetchWithAuth('/api/doctors/specialties');
    const data: ApiResponse<string[]> = await res.json();
    return data.data;
  },

  getSlots: async (doctorId: string, date: string) => {
    const res = await fetchWithAuth(`/api/doctors/${doctorId}/slots?date=${date}`);
    const data: ApiResponse<any[]> = await res.json();
    return data.data;
  },
};

// ===========================================
// Appointments API
// ===========================================
export const appointmentsApi = {
  create: async (appointment: {
    doctorId: string;
    date: string;
    slotId: string;
    type: 'in-person' | 'video' | 'phone';
    symptoms?: string[];
    notes?: string;
  }) => {
    const res = await fetchWithAuth('/api/appointments', {
      method: 'POST',
      body: JSON.stringify(appointment),
    });
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  list: async (status?: string) => {
    const url = status ? `/api/appointments?status=${status}` : '/api/appointments';
    const res = await fetchWithAuth(url);
    const data: ApiResponse<any[]> = await res.json();
    return data.data;
  },

  getById: async (appointmentId: string) => {
    const res = await fetchWithAuth(`/api/appointments/${appointmentId}`);
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  cancel: async (appointmentId: string) => {
    const res = await fetchWithAuth(`/api/appointments/${appointmentId}/cancel`, {
      method: 'POST',
    });
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  getUpcomingCount: async () => {
    const res = await fetchWithAuth('/api/appointments/upcoming-count');
    const data: ApiResponse<{ count: number }> = await res.json();
    return data.data?.count || 0;
  },
};

// ===========================================
// Medicines API
// ===========================================
export const medicinesApi = {
  add: async (medicine: {
    name: string;
    genericName?: string;
    dosage: string;
    type: 'pill' | 'syrup' | 'injection' | 'drops' | 'cream' | 'inhaler';
    frequency: 'once' | 'twice' | 'thrice' | 'custom';
    times: string[];
    startDate: string;
    endDate?: string;
    instructions?: string;
    prescribedBy?: string;
  }) => {
    const res = await fetchWithAuth('/api/medicines', {
      method: 'POST',
      body: JSON.stringify(medicine),
    });
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  list: async (activeOnly = true) => {
    const res = await fetchWithAuth(`/api/medicines?active=${activeOnly}`);
    const data: ApiResponse<any[]> = await res.json();
    return data.data;
  },

  getById: async (medicineId: string) => {
    const res = await fetchWithAuth(`/api/medicines/${medicineId}`);
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  update: async (medicineId: string, updates: Record<string, any>) => {
    const res = await fetchWithAuth(`/api/medicines/${medicineId}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  delete: async (medicineId: string) => {
    await fetchWithAuth(`/api/medicines/${medicineId}`, {
      method: 'DELETE',
    });
  },

  getTodaySchedule: async () => {
    const res = await fetchWithAuth('/api/medicines/today');
    const data: ApiResponse<any[]> = await res.json();
    return data.data;
  },

  getNextDose: async () => {
    const res = await fetchWithAuth('/api/medicines/next-dose');
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  logIntake: async (
    medicineId: string,
    scheduledTime: string,
    status: 'taken' | 'missed' | 'skipped',
    notes?: string
  ) => {
    const res = await fetchWithAuth(`/api/medicines/${medicineId}/log`, {
      method: 'POST',
      body: JSON.stringify({ scheduledTime, status, notes }),
    });
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },
};

// ===========================================
// Medical Records API
// ===========================================
export const recordsApi = {
  upload: async (
    file: File,
    metadata: {
      type: 'prescription' | 'lab-report' | 'scan' | 'discharge-summary' | 'other';
      title: string;
      description?: string;
      recordDate: string;
      doctorName?: string;
      hospitalName?: string;
      tags?: string[];
    }
  ) => {
    const formData = new FormData();
    formData.append('file', file);
    Object.entries(metadata).forEach(([key, value]) => {
      if (value !== undefined) {
        formData.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
      }
    });

    const headers: HeadersInit = {};
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }

    const res = await fetch(`${API_BASE_URL}/api/records`, {
      method: 'POST',
      headers,
      body: formData,
    });

    if (!res.ok) {
      const error = await res.json().catch(() => ({ error: 'Upload failed' }));
      throw new Error(error.error || 'Upload failed');
    }

    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  list: async (type?: string, search?: string) => {
    const params = new URLSearchParams();
    if (type) params.append('type', type);
    if (search) params.append('search', search);

    const res = await fetchWithAuth(`/api/records?${params}`);
    const data: ApiResponse<any[]> = await res.json();
    return data.data;
  },

  getById: async (recordId: string) => {
    const res = await fetchWithAuth(`/api/records/${recordId}`);
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  getCounts: async () => {
    const res = await fetchWithAuth('/api/records/counts');
    const data: ApiResponse<Record<string, number>> = await res.json();
    return data.data;
  },

  delete: async (recordId: string) => {
    await fetchWithAuth(`/api/records/${recordId}`, {
      method: 'DELETE',
    });
  },
};

// ===========================================
// Hospitals API
// ===========================================
export const hospitalsApi = {
  nearby: async (latitude: number, longitude: number, radiusKm: number = 10) => {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      radiusKm: String(radiusKm),
    });
    const res = await fetchWithAuth(`/api/hospitals/nearby?${params}`);
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },
};

// ===========================================
// Ambulances API
// ===========================================
export const ambulancesApi = {
  getActiveRequest: async () => {
    const res = await fetchWithAuth('/api/ambulances/requests/active');
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },

  getRequestLocation: async (requestId: string) => {
    const res = await fetchWithAuth(`/api/ambulances/requests/${requestId}/location`);
    const data: ApiResponse<any> = await res.json();
    return data.data;
  },
};

// ===========================================
// Chat API (AI Assistant)
// ===========================================
export const chatApi = {
  sendMessage: async (message: string, sessionId?: string) => {
    const res = await fetchWithAuth('/api/chat/message', {
      method: 'POST',
      body: JSON.stringify({ message, sessionId }),
    });
    const data: ApiResponse<{
      sessionId: string;
      isNewSession: boolean;
      userMessage: any;
      assistantMessage: any;
    }> = await res.json();
    return data.data;
  },

  getSessions: async () => {
    const res = await fetchWithAuth('/api/chat/sessions');
    const data: ApiResponse<any[]> = await res.json();
    return data.data;
  },

  getSessionMessages: async (sessionId: string, limit = 50) => {
    const res = await fetchWithAuth(`/api/chat/sessions/${sessionId}/messages?limit=${limit}`);
    const data: ApiResponse<any[]> = await res.json();
    return data.data;
  },

  endSession: async (sessionId: string) => {
    await fetchWithAuth(`/api/chat/sessions/${sessionId}/end`, {
      method: 'POST',
    });
  },

  analyzeDocument: async (documentText: string) => {
    const res = await fetchWithAuth('/api/chat/analyze-document', {
      method: 'POST',
      body: JSON.stringify({ documentText }),
    });
    const data: ApiResponse<{ summary: string }> = await res.json();
    return data.data?.summary;
  },
};

// ===========================================
// Health Check
// ===========================================
export const healthApi = {
  check: async () => {
    const res = await fetch(`${API_BASE_URL}/health`);
    return res.json();
  },
};

// Export all APIs
export const api = {
  profile: profileApi,
  doctors: doctorsApi,
  appointments: appointmentsApi,
  medicines: medicinesApi,
  records: recordsApi,
  hospitals: hospitalsApi,
  ambulances: ambulancesApi,
  chat: chatApi,
  health: healthApi,
  setAuthToken,
};

export default api;
