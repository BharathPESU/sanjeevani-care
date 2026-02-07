import React, { useState, useEffect, useRef } from 'react';
import { 
  Camera, Edit2, Droplet, Ruler, Weight, Plus, Phone, User, AlertTriangle, 
  ShieldCheck, X, Loader2, Check, ChevronRight, Mail, Heart, Pill, LogOut
} from 'lucide-react';
import { 
  UserProfile, 
  getUserProfile, 
  saveUserProfile, 
  uploadProfilePicture,
  getCurrentUser,
  onAuthChange
} from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';

const ProfileScreen: React.FC = () => {
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form state
  const [formData, setFormData] = useState({
    displayName: '',
    phoneNumber: '',
    dateOfBirth: '',
    sex: '' as 'male' | 'female' | 'other' | '',
    bloodGroup: '' as UserProfile['bloodGroup'] | '',
    height: '',
    weight: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    address: '',
    allergies: [] as string[],
    medicalConditions: [] as string[],
    currentMedications: [] as string[],
  });

  const [newAllergy, setNewAllergy] = useState('');
  const [newCondition, setNewCondition] = useState('');
  const [newMedication, setNewMedication] = useState('');

  const { logout } = useAuth();

  // Handle logout
  const handleLogout = async () => {
    if (window.confirm('Are you sure you want to sign out?')) {
      await logout();
    }
  };

  // Load profile data
  useEffect(() => {
    const loadProfile = async () => {
      const user = getCurrentUser();
      if (user) {
        const userProfile = await getUserProfile(user.uid);
        if (userProfile) {
          setProfile(userProfile);
          setFormData({
            displayName: userProfile.displayName || '',
            phoneNumber: userProfile.phoneNumber || '',
            dateOfBirth: userProfile.dateOfBirth || '',
            sex: userProfile.sex || '',
            bloodGroup: userProfile.bloodGroup || '',
            height: userProfile.height?.toString() || '',
            weight: userProfile.weight?.toString() || '',
            emergencyContactName: userProfile.emergencyContactName || '',
            emergencyContactPhone: userProfile.emergencyContactPhone || '',
            address: userProfile.address || '',
            allergies: userProfile.allergies || [],
            medicalConditions: userProfile.medicalConditions || [],
            currentMedications: userProfile.currentMedications || [],
          });
        } else {
          // Create default profile from auth user
          setProfile({
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || '',
            photoURL: user.photoURL || '',
          });
          setFormData(prev => ({
            ...prev,
            displayName: user.displayName || '',
          }));
        }
      }
      setIsLoading(false);
    };

    loadProfile();

    const unsubscribe = onAuthChange((user) => {
      if (user) {
        loadProfile();
      }
    });

    return () => unsubscribe();
  }, []);

  // Handle photo upload
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('Image size should be less than 5MB');
      return;
    }

    setUploadingPhoto(true);
    const photoURL = await uploadProfilePicture(file);
    if (photoURL) {
      setProfile(prev => prev ? { ...prev, photoURL } : null);
    }
    setUploadingPhoto(false);
  };

  // Save profile
  const handleSave = async () => {
    setIsSaving(true);
    
    const profileData: Partial<UserProfile> = {
      displayName: formData.displayName,
      phoneNumber: formData.phoneNumber,
      dateOfBirth: formData.dateOfBirth,
      sex: formData.sex as UserProfile['sex'],
      bloodGroup: formData.bloodGroup as UserProfile['bloodGroup'],
      height: formData.height ? parseFloat(formData.height) : undefined,
      weight: formData.weight ? parseFloat(formData.weight) : undefined,
      emergencyContactName: formData.emergencyContactName,
      emergencyContactPhone: formData.emergencyContactPhone,
      address: formData.address,
      allergies: formData.allergies,
      medicalConditions: formData.medicalConditions,
      currentMedications: formData.currentMedications,
    };

    const success = await saveUserProfile(profileData);
    
    if (success) {
      setProfile(prev => prev ? { ...prev, ...profileData } : null);
      setIsEditing(false);
    } else {
      alert('Failed to save profile. Please try again.');
    }
    
    setIsSaving(false);
  };

  // Add item to list
  const addToList = (type: 'allergies' | 'medicalConditions' | 'currentMedications', value: string) => {
    if (!value.trim()) return;
    setFormData(prev => ({
      ...prev,
      [type]: [...prev[type], value.trim()],
    }));
    if (type === 'allergies') setNewAllergy('');
    if (type === 'medicalConditions') setNewCondition('');
    if (type === 'currentMedications') setNewMedication('');
  };

  // Remove item from list
  const removeFromList = (type: 'allergies' | 'medicalConditions' | 'currentMedications', index: number) => {
    setFormData(prev => ({
      ...prev,
      [type]: prev[type].filter((_, i) => i !== index),
    }));
  };

  // Calculate age from DOB
  const calculateAge = (dob: string): number => {
    if (!dob) return 0;
    const birthDate = new Date(dob);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="w-8 h-8 text-teal-600 animate-spin" />
      </div>
    );
  }

  const user = getCurrentUser();
  const age = calculateAge(formData.dateOfBirth);
  const sexDisplay = formData.sex ? formData.sex.charAt(0).toUpperCase() + formData.sex.slice(1) : '';

  return (
    <div className="animate-fadeIn pb-6 pt-2 px-2">
      {/* Hidden file input */}
      <input 
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoUpload}
        className="hidden"
      />

      {/* Header */}
      <div className="flex justify-between items-center mb-6 px-2">
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Profile</h2>
        {isEditing ? (
          <div className="flex gap-2">
            <button 
              onClick={() => setIsEditing(false)}
              className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-200 transition-colors"
            >
              <X size={18} />
            </button>
            <button 
              onClick={handleSave}
              disabled={isSaving}
              className="w-10 h-10 bg-teal-600 rounded-full flex items-center justify-center text-white hover:bg-teal-700 transition-colors disabled:opacity-50"
            >
              {isSaving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
            </button>
          </div>
        ) : (
          <button 
            onClick={() => setIsEditing(true)}
            className="w-10 h-10 bg-teal-50 rounded-full flex items-center justify-center text-teal-600 hover:bg-teal-100 transition-colors shadow-sm"
          >
            <Edit2 size={18} />
          </button>
        )}
      </div>

      {/* Avatar Section */}
      <div className="flex flex-col items-center mb-8">
        <div className="relative group">
          <div className="w-32 h-32 rounded-full border-[6px] border-white shadow-xl overflow-hidden bg-teal-50">
            {uploadingPhoto ? (
              <div className="w-full h-full flex items-center justify-center bg-slate-100">
                <Loader2 className="w-8 h-8 text-teal-600 animate-spin" />
              </div>
            ) : profile?.photoURL ? (
              <img 
                src={profile.photoURL} 
                alt="Profile" 
                className="w-full h-full object-cover" 
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-teal-300">
                <User size={48} />
              </div>
            )}
          </div>
          <button 
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingPhoto}
            className="absolute bottom-1 right-1 bg-teal-600 text-white p-2.5 rounded-full border-4 border-slate-50 shadow-md active:scale-95 transition-transform disabled:opacity-50"
          >
            <Camera size={16} />
          </button>
        </div>
        
        {isEditing ? (
          <input
            type="text"
            value={formData.displayName}
            onChange={(e) => setFormData(prev => ({ ...prev, displayName: e.target.value }))}
            placeholder="Your Name"
            className="mt-4 text-2xl font-bold text-slate-900 text-center bg-transparent border-b-2 border-teal-300 focus:border-teal-500 outline-none px-4 py-1"
          />
        ) : (
          <h1 className="text-2xl font-bold text-slate-900 mt-4">
            {formData.displayName || 'Add Your Name'}
          </h1>
        )}
        
        <p className="text-slate-500 font-medium text-base">
          {age > 0 ? `${age} Years` : ''}{age > 0 && sexDisplay ? ', ' : ''}{sexDisplay}
        </p>
        
        {user?.email && (
          <p className="text-slate-400 text-sm flex items-center gap-1 mt-1">
            <Mail size={14} /> {user.email}
          </p>
        )}
      </div>

      {/* Edit Form */}
      {isEditing && (
        <div className="bg-white rounded-2xl p-4 mb-6 border border-slate-100 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 mb-2">Basic Information</h3>
          
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-500 font-medium mb-1 block">Date of Birth</label>
              <input
                type="date"
                value={formData.dateOfBirth}
                onChange={(e) => setFormData(prev => ({ ...prev, dateOfBirth: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 focus:ring-1 focus:ring-teal-400 outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 font-medium mb-1 block">Sex</label>
              <select
                value={formData.sex}
                onChange={(e) => setFormData(prev => ({ ...prev, sex: e.target.value as any }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 focus:ring-1 focus:ring-teal-400 outline-none bg-white"
              >
                <option value="">Select</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-500 font-medium mb-1 block">Blood Group</label>
              <select
                value={formData.bloodGroup}
                onChange={(e) => setFormData(prev => ({ ...prev, bloodGroup: e.target.value as any }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 focus:ring-1 focus:ring-teal-400 outline-none bg-white"
              >
                <option value="">Select</option>
                <option value="A+">A+</option>
                <option value="A-">A-</option>
                <option value="B+">B+</option>
                <option value="B-">B-</option>
                <option value="AB+">AB+</option>
                <option value="AB-">AB-</option>
                <option value="O+">O+</option>
                <option value="O-">O-</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500 font-medium mb-1 block">Height (cm)</label>
              <input
                type="number"
                value={formData.height}
                onChange={(e) => setFormData(prev => ({ ...prev, height: e.target.value }))}
                placeholder="170"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 focus:ring-1 focus:ring-teal-400 outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 font-medium mb-1 block">Weight (kg)</label>
              <input
                type="number"
                value={formData.weight}
                onChange={(e) => setFormData(prev => ({ ...prev, weight: e.target.value }))}
                placeholder="70"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 focus:ring-1 focus:ring-teal-400 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-500 font-medium mb-1 block">Phone Number</label>
            <input
              type="tel"
              value={formData.phoneNumber}
              onChange={(e) => setFormData(prev => ({ ...prev, phoneNumber: e.target.value }))}
              placeholder="+91 98765 43210"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 focus:ring-1 focus:ring-teal-400 outline-none"
            />
          </div>

          <div>
            <label className="text-xs text-slate-500 font-medium mb-1 block">Address</label>
            <textarea
              value={formData.address}
              onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
              placeholder="Your address..."
              rows={2}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 focus:ring-1 focus:ring-teal-400 outline-none resize-none"
            />
          </div>
        </div>
      )}

      {/* Health Vitals Grid */}
      {!isEditing && (
        <div className="grid grid-cols-3 gap-3 mb-8">
          <HealthCard 
            icon={<Droplet size={20} />} 
            label="Blood" 
            value={formData.bloodGroup || '—'} 
            color="text-rose-500" 
            bg="bg-rose-50" 
          />
          <HealthCard 
            icon={<Ruler size={20} />} 
            label="Height" 
            value={formData.height || '—'} 
            unit={formData.height ? 'cm' : ''} 
            color="text-teal-500" 
            bg="bg-teal-50" 
          />
          <HealthCard 
            icon={<Weight size={20} />} 
            label="Weight" 
            value={formData.weight || '—'} 
            unit={formData.weight ? 'kg' : ''} 
            color="text-emerald-500" 
            bg="bg-emerald-50" 
          />
        </div>
      )}

      {/* Allergies Section */}
      <div className="mb-6 px-1">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle size={18} className="text-amber-500" />
            Allergies
          </h3>
        </div>
        
        {isEditing && (
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={newAllergy}
              onChange={(e) => setNewAllergy(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addToList('allergies', newAllergy)}
              placeholder="Add allergy..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 outline-none"
            />
            <button 
              onClick={() => addToList('allergies', newAllergy)}
              className="px-4 py-2 bg-teal-500 text-white rounded-xl text-sm font-medium"
            >
              <Plus size={18} />
            </button>
          </div>
        )}
        
        <div className="flex flex-wrap gap-2">
          {formData.allergies.length === 0 ? (
            <p className="text-slate-400 text-sm">No allergies added</p>
          ) : (
            formData.allergies.map((allergy, index) => (
              <div 
                key={index}
                className="bg-red-50 text-red-700 px-3 py-2 rounded-xl font-medium flex items-center gap-2 border border-red-100"
              >
                {allergy}
                {isEditing && (
                  <button 
                    onClick={() => removeFromList('allergies', index)}
                    className="text-red-500 hover:text-red-700"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Medical Conditions Section */}
      <div className="mb-6 px-1">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Heart size={18} className="text-rose-500" />
            Medical Conditions
          </h3>
        </div>
        
        {isEditing && (
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={newCondition}
              onChange={(e) => setNewCondition(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addToList('medicalConditions', newCondition)}
              placeholder="Add condition..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 outline-none"
            />
            <button 
              onClick={() => addToList('medicalConditions', newCondition)}
              className="px-4 py-2 bg-teal-500 text-white rounded-xl text-sm font-medium"
            >
              <Plus size={18} />
            </button>
          </div>
        )}
        
        <div className="flex flex-wrap gap-2">
          {formData.medicalConditions.length === 0 ? (
            <p className="text-slate-400 text-sm">No conditions added</p>
          ) : (
            formData.medicalConditions.map((condition, index) => (
              <div 
                key={index}
                className="bg-blue-50 text-blue-700 px-3 py-2 rounded-xl font-medium flex items-center gap-2 border border-blue-100"
              >
                {condition}
                {isEditing && (
                  <button 
                    onClick={() => removeFromList('medicalConditions', index)}
                    className="text-blue-500 hover:text-blue-700"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Current Medications Section */}
      <div className="mb-6 px-1">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Pill size={18} className="text-purple-500" />
            Current Medications
          </h3>
        </div>
        
        {isEditing && (
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={newMedication}
              onChange={(e) => setNewMedication(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addToList('currentMedications', newMedication)}
              placeholder="Add medication..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 outline-none"
            />
            <button 
              onClick={() => addToList('currentMedications', newMedication)}
              className="px-4 py-2 bg-teal-500 text-white rounded-xl text-sm font-medium"
            >
              <Plus size={18} />
            </button>
          </div>
        )}
        
        <div className="flex flex-wrap gap-2">
          {formData.currentMedications.length === 0 ? (
            <p className="text-slate-400 text-sm">No medications added</p>
          ) : (
            formData.currentMedications.map((medication, index) => (
              <div 
                key={index}
                className="bg-purple-50 text-purple-700 px-3 py-2 rounded-xl font-medium flex items-center gap-2 border border-purple-100"
              >
                {medication}
                {isEditing && (
                  <button 
                    onClick={() => removeFromList('currentMedications', index)}
                    className="text-purple-500 hover:text-purple-700"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Emergency Contact */}
      <div className="px-1 mb-6">
        <h3 className="text-lg font-bold text-slate-900 mb-4">Emergency Contact</h3>
        
        {isEditing ? (
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm space-y-3">
            <div>
              <label className="text-xs text-slate-500 font-medium mb-1 block">Contact Name</label>
              <input
                type="text"
                value={formData.emergencyContactName}
                onChange={(e) => setFormData(prev => ({ ...prev, emergencyContactName: e.target.value }))}
                placeholder="Emergency contact name"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 font-medium mb-1 block">Contact Phone</label>
              <input
                type="tel"
                value={formData.emergencyContactPhone}
                onChange={(e) => setFormData(prev => ({ ...prev, emergencyContactPhone: e.target.value }))}
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-400 outline-none"
              />
            </div>
          </div>
        ) : (
          formData.emergencyContactName ? (
            <ContactCard 
              name={formData.emergencyContactName} 
              phone={formData.emergencyContactPhone || ''} 
            />
          ) : (
            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 text-center">
              <p className="text-slate-400 text-sm">No emergency contact added</p>
              <button 
                onClick={() => setIsEditing(true)}
                className="text-teal-600 text-sm font-medium mt-2"
              >
                Add Contact
              </button>
            </div>
          )
        )}
      </div>
      
      {/* Insurance Badge */}
      <div className="mt-4 bg-gradient-to-r from-slate-800 to-slate-700 rounded-2xl p-4 flex items-center justify-between shadow-lg text-white">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-white/10 rounded-lg backdrop-blur-sm">
            <ShieldCheck size={24} className="text-emerald-400" />
          </div>
          <div>
            <p className="text-xs text-slate-300 font-medium uppercase tracking-wider">Insurance</p>
            <p className="font-bold">Add Insurance Details</p>
          </div>
        </div>
        <ChevronRight size={20} className="text-slate-400" />
      </div>

      {/* Logout Button */}
      <button
        onClick={handleLogout}
        className="mt-6 w-full flex items-center justify-center gap-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-2xl py-4 font-semibold transition-colors border border-red-100"
      >
        <LogOut size={20} />
        <span>Sign Out</span>
      </button>
    </div>
  );
};

const HealthCard = ({ icon, label, value, unit, color, bg }: { 
  icon: React.ReactNode, 
  label: string, 
  value: string, 
  unit?: string, 
  color: string, 
  bg: string 
}) => (
  <div className="bg-white py-5 px-3 rounded-[1.5rem] shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-slate-100 flex flex-col items-center justify-center">
    <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-3 ${bg} ${color}`}>
      {icon}
    </div>
    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-1">{label}</span>
    <div className="flex items-baseline gap-0.5">
      <span className="text-2xl font-bold text-slate-800 tracking-tight">{value}</span>
      {unit && <span className="text-sm text-slate-400 font-medium ml-1">{unit}</span>}
    </div>
  </div>
);

const ContactCard = ({ name, phone }: { name: string, phone: string }) => (
  <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
    <div className="flex items-center gap-4">
      <div className="w-14 h-14 rounded-full bg-teal-50 overflow-hidden flex-shrink-0 border-2 border-white shadow-sm flex items-center justify-center">
        <User size={24} className="text-teal-300" />
      </div>
      <div>
        <h4 className="font-bold text-slate-800 text-lg leading-tight">{name}</h4>
        <p className="text-slate-500 text-sm font-medium">{phone}</p>
      </div>
    </div>
    {phone && (
      <a 
        href={`tel:${phone}`} 
        className="w-11 h-11 bg-teal-400 rounded-full flex items-center justify-center text-white shadow-lg shadow-teal-100 active:bg-teal-500 transition-colors"
      >
        <Phone size={20} fill="currentColor" />
      </a>
    )}
  </div>
);

export default ProfileScreen;