export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  rating: number;
  experience: string;
  hospital: string;
  available: boolean;
  image: string;
}

export interface Medicine {
  id: string;
  name: string;
  dosage: string;
  time: string;
  taken: boolean;
  type: 'pill' | 'syrup' | 'injection';
}

export interface Hospital {
  id: string;
  name: string;
  distance: string;
  emergencyType: string;
  address: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
}

export enum Tab {
  // Primary Bottom Nav
  HOME = 'HOME',
  SCAN = 'SCAN',
  ASSISTANT = 'ASSISTANT',
  MAPS = 'MAPS',
  PROFILE = 'PROFILE',
  
  // Secondary / Menu
  DOCTORS = 'DOCTORS',
  MEDICINES = 'MEDICINES',
  HEARTBEAT = 'HEARTBEAT',
  HISTORY = 'HISTORY',
  CONTACTS = 'CONTACTS',
  SETTINGS = 'SETTINGS'
}