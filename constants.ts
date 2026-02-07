import { Doctor, Hospital, Medicine } from './types';

export const DOCTORS: Doctor[] = [
  {
    id: '1',
    name: 'Dr. Anjali Sharma',
    specialty: 'Cardiologist',
    rating: 4.8,
    experience: '12 years',
    hospital: 'Apollo Heart Center',
    available: true,
    image: 'https://picsum.photos/100/100?random=1'
  },
  {
    id: '2',
    name: 'Dr. Rajesh Koothrappali',
    specialty: 'General Physician',
    rating: 4.5,
    experience: '8 years',
    hospital: 'City Care Clinic',
    available: true,
    image: 'https://picsum.photos/100/100?random=2'
  },
  {
    id: '3',
    name: 'Dr. Priya Desai',
    specialty: 'Orthopedic',
    rating: 4.9,
    experience: '15 years',
    hospital: 'Fortis Hospital',
    available: false,
    image: 'https://picsum.photos/100/100?random=3'
  }
];

export const MEDICINES: Medicine[] = [
  {
    id: '1',
    name: 'Amlodipine',
    dosage: '5mg',
    time: '09:00 AM',
    taken: true,
    type: 'pill'
  },
  {
    id: '2',
    name: 'Metformin',
    dosage: '500mg',
    time: '01:00 PM',
    taken: false,
    type: 'pill'
  },
  {
    id: '3',
    name: 'Multivitamin Syrup',
    dosage: '10ml',
    time: '09:00 PM',
    taken: false,
    type: 'syrup'
  }
];

export const NEARBY_HOSPITALS: Hospital[] = [
  {
    id: '1',
    name: 'Max Super Speciality',
    distance: '1.2 km',
    emergencyType: 'Trauma Center',
    address: 'Saket, New Delhi'
  },
  {
    id: '2',
    name: 'AIIMS',
    distance: '3.5 km',
    emergencyType: 'General Emergency',
    address: 'Ansari Nagar, New Delhi'
  }
];

export const EMERGENCY_NUMBERS = [
  { number: '108', label: 'Ambulance' },
  { number: '100', label: 'Police' },
  { number: '102', label: 'Pregnancy' },
];