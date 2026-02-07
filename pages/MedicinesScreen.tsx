import React, { useState, useEffect } from 'react';
import { Check, Plus, Calendar, Clock, ChevronLeft, ChevronRight, Pill, Droplet, Syringe, X, Settings, Sun, Coffee, Moon, Trash2, Edit3 } from 'lucide-react';

// ===========================================
// Types
// ===========================================

interface MedicineRoutine {
  id: string;
  slot: 'morning' | 'afternoon' | 'evening';
  time: string;
  medicines: RoutineMedicine[];
}

interface RoutineMedicine {
  id: string;
  name: string;
  dosage: string;
  type: 'pill' | 'syrup' | 'injection';
  taken: boolean;
}

interface RoutineSettings {
  morning: string;
  afternoon: string;
  evening: string;
}

// ===========================================
// Default Data
// ===========================================

const DEFAULT_ROUTINE_SETTINGS: RoutineSettings = {
  morning: '08:30',
  afternoon: '13:00',
  evening: '19:30',
};

const DEFAULT_ROUTINES: MedicineRoutine[] = [
  {
    id: '1',
    slot: 'morning',
    time: '08:30 AM',
    medicines: [
      { id: 'm1', name: 'Amlodipine', dosage: '5mg', type: 'pill', taken: false },
    ]
  },
  {
    id: '2',
    slot: 'afternoon',
    time: '01:00 PM',
    medicines: [
      { id: 'm2', name: 'Metformin', dosage: '500mg', type: 'pill', taken: false },
    ]
  },
  {
    id: '3',
    slot: 'evening',
    time: '07:30 PM',
    medicines: [
      { id: 'm3', name: 'Multivitamin Syrup', dosage: '10ml', type: 'syrup', taken: false },
    ]
  }
];

// ===========================================
// Helper Functions
// ===========================================

const formatTime12Hour = (time24: string): string => {
  const [hours, minutes] = time24.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const hours12 = hours % 12 || 12;
  return `${hours12.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')} ${period}`;
};

const getSlotIcon = (slot: string) => {
  switch (slot) {
    case 'morning': return <Sun size={20} />;
    case 'afternoon': return <Coffee size={20} />;
    case 'evening': return <Moon size={20} />;
    default: return <Clock size={20} />;
  }
};

const getSlotLabel = (slot: string) => {
  switch (slot) {
    case 'morning': return 'Morning';
    case 'afternoon': return 'After Lunch';
    case 'evening': return 'Evening';
    default: return slot;
  }
};

const getSlotColor = (slot: string) => {
  switch (slot) {
    case 'morning': return { bg: 'bg-amber-50', text: 'text-amber-600', border: 'border-amber-200' };
    case 'afternoon': return { bg: 'bg-orange-50', text: 'text-orange-600', border: 'border-orange-200' };
    case 'evening': return { bg: 'bg-indigo-50', text: 'text-indigo-600', border: 'border-indigo-200' };
    default: return { bg: 'bg-slate-50', text: 'text-slate-600', border: 'border-slate-200' };
  }
};

const getMedicineIcon = (type: string) => {
  switch (type) {
    case 'syrup': return <Droplet size={24} />;
    case 'injection': return <Syringe size={24} />;
    default: return <Pill size={24} />;
  }
};

// ===========================================
// Calendar Component
// ===========================================

interface CalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
}

const CalendarModal: React.FC<CalendarModalProps> = ({ isOpen, onClose, selectedDate, onSelectDate }) => {
  const [currentMonth, setCurrentMonth] = useState(new Date(selectedDate));
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDay = firstDay.getDay();
    return { daysInMonth, startingDay };
  };

  const { daysInMonth, startingDay } = getDaysInMonth(currentMonth);

  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  const prevMonth = () => {
    setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleDateClick = (day: number) => {
    const newDate = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
    onSelectDate(newDate);
    onClose();
  };

  const isToday = (day: number) => {
    const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
    date.setHours(0, 0, 0, 0);
    return date.getTime() === today.getTime();
  };

  const isSelected = (day: number) => {
    const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
    return date.toDateString() === selectedDate.toDateString();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div 
        className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-teal-700 text-white p-6">
          <div className="flex justify-between items-center mb-4">
            <button onClick={prevMonth} className="p-2 hover:bg-teal-600 rounded-full">
              <ChevronLeft size={24} />
            </button>
            <h3 className="text-xl font-bold">
              {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
            </h3>
            <button onClick={nextMonth} className="p-2 hover:bg-teal-600 rounded-full">
              <ChevronRight size={24} />
            </button>
          </div>
          
          {/* Day headers */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => (
              <div key={day} className="text-teal-200 text-sm font-medium py-2">{day}</div>
            ))}
          </div>
        </div>

        {/* Calendar Grid */}
        <div className="p-4">
          <div className="grid grid-cols-7 gap-1">
            {/* Empty cells for days before month starts */}
            {Array.from({ length: startingDay }).map((_, i) => (
              <div key={`empty-${i}`} className="h-10" />
            ))}
            
            {/* Day cells */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const todayClass = isToday(day);
              const selectedClass = isSelected(day);
              
              return (
                <button
                  key={day}
                  onClick={() => handleDateClick(day)}
                  className={`h-10 w-10 mx-auto rounded-full flex items-center justify-center text-sm font-medium transition-all ${
                    selectedClass
                      ? 'bg-teal-600 text-white shadow-lg'
                      : todayClass
                        ? 'bg-teal-100 text-teal-700 ring-2 ring-teal-500'
                        : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 pb-4 flex gap-2">
          <button
            onClick={() => {
              onSelectDate(today);
              onClose();
            }}
            className="flex-1 py-3 bg-teal-50 text-teal-700 rounded-xl font-semibold hover:bg-teal-100"
          >
            Today
          </button>
          <button
            onClick={onClose}
            className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-semibold hover:bg-slate-200"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

// ===========================================
// Routine Settings Modal (Enhanced with Medicine Editing)
// ===========================================

interface RoutineSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: RoutineSettings;
  routines: MedicineRoutine[];
  onSave: (settings: RoutineSettings, routines: MedicineRoutine[]) => void;
}

const RoutineSettingsModal: React.FC<RoutineSettingsModalProps> = ({ isOpen, onClose, settings, routines, onSave }) => {
  const [localSettings, setLocalSettings] = useState(settings);
  const [localRoutines, setLocalRoutines] = useState(routines);
  const [activeTab, setActiveTab] = useState<'times' | 'medicines'>('times');
  const [editingMedicine, setEditingMedicine] = useState<{routineId: string, medicineId: string} | null>(null);

  useEffect(() => {
    setLocalSettings(settings);
    setLocalRoutines(routines);
  }, [settings, routines]);

  if (!isOpen) return null;

  const handleSave = () => {
    onSave(localSettings, localRoutines);
    onClose();
  };

  const updateMedicine = (routineId: string, medicineId: string, updates: Partial<RoutineMedicine>) => {
    setLocalRoutines(prev => prev.map(routine => {
      if (routine.id === routineId) {
        return {
          ...routine,
          medicines: routine.medicines.map(med => 
            med.id === medicineId ? { ...med, ...updates } : med
          )
        };
      }
      return routine;
    }));
  };

  const deleteMedicine = (routineId: string, medicineId: string) => {
    setLocalRoutines(prev => prev.map(routine => {
      if (routine.id === routineId) {
        return {
          ...routine,
          medicines: routine.medicines.filter(med => med.id !== medicineId)
        };
      }
      return routine;
    }));
  };

  const addMedicine = (routineId: string) => {
    const newMedicine: RoutineMedicine = {
      id: `m${Date.now()}`,
      name: 'New Medicine',
      dosage: '1 tablet',
      type: 'pill',
      taken: false
    };
    setLocalRoutines(prev => prev.map(routine => {
      if (routine.id === routineId) {
        return {
          ...routine,
          medicines: [...routine.medicines, newMedicine]
        };
      }
      return routine;
    }));
    setEditingMedicine({ routineId, medicineId: newMedicine.id });
  };

  const getSlotIconLocal = (slot: string) => {
    switch (slot) {
      case 'morning': return <Sun size={20} />;
      case 'afternoon': return <Coffee size={20} />;
      case 'evening': return <Moon size={20} />;
      default: return <Clock size={20} />;
    }
  };

  const getSlotColorLocal = (slot: string) => {
    switch (slot) {
      case 'morning': return { bg: 'bg-amber-50', text: 'text-amber-600', icon: 'bg-amber-100' };
      case 'afternoon': return { bg: 'bg-orange-50', text: 'text-orange-600', icon: 'bg-orange-100' };
      case 'evening': return { bg: 'bg-indigo-50', text: 'text-indigo-600', icon: 'bg-indigo-100' };
      default: return { bg: 'bg-slate-50', text: 'text-slate-600', icon: 'bg-slate-100' };
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div 
        className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-teal-700 text-white p-6">
          <div className="flex justify-between items-center">
            <h3 className="text-xl font-bold">Medicine Settings</h3>
            <button onClick={onClose} className="p-2 hover:bg-teal-600 rounded-full">
              <X size={24} />
            </button>
          </div>
          
          {/* Tabs */}
          <div className="flex gap-2 mt-4">
            <button
              onClick={() => setActiveTab('times')}
              className={`flex-1 py-2 px-4 rounded-xl font-medium transition-all ${
                activeTab === 'times' 
                  ? 'bg-white text-teal-700' 
                  : 'bg-teal-600 text-teal-100 hover:bg-teal-500'
              }`}
            >
              <Clock size={16} className="inline mr-2" />
              Times
            </button>
            <button
              onClick={() => setActiveTab('medicines')}
              className={`flex-1 py-2 px-4 rounded-xl font-medium transition-all ${
                activeTab === 'medicines' 
                  ? 'bg-white text-teal-700' 
                  : 'bg-teal-600 text-teal-100 hover:bg-teal-500'
              }`}
            >
              <Pill size={16} className="inline mr-2" />
              Medicines
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {/* Times Tab */}
          {activeTab === 'times' && (
            <div className="space-y-4">
              <p className="text-slate-500 text-sm mb-4">Set when you take your medicines each day</p>
              
              {/* Morning */}
              <div className="flex items-center justify-between p-4 bg-amber-50 rounded-2xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center text-amber-600">
                    <Sun size={20} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-800">Morning</h4>
                    <p className="text-slate-500 text-xs">Breakfast time</p>
                  </div>
                </div>
                <input
                  type="time"
                  value={localSettings.morning}
                  onChange={e => setLocalSettings(prev => ({ ...prev, morning: e.target.value }))}
                  className="px-3 py-2 border border-amber-200 rounded-xl text-slate-800 font-medium focus:border-amber-400 outline-none bg-white"
                />
              </div>

              {/* Afternoon */}
              <div className="flex items-center justify-between p-4 bg-orange-50 rounded-2xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center text-orange-600">
                    <Coffee size={20} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-800">After Lunch</h4>
                    <p className="text-slate-500 text-xs">Post meal</p>
                  </div>
                </div>
                <input
                  type="time"
                  value={localSettings.afternoon}
                  onChange={e => setLocalSettings(prev => ({ ...prev, afternoon: e.target.value }))}
                  className="px-3 py-2 border border-orange-200 rounded-xl text-slate-800 font-medium focus:border-orange-400 outline-none bg-white"
                />
              </div>

              {/* Evening */}
              <div className="flex items-center justify-between p-4 bg-indigo-50 rounded-2xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600">
                    <Moon size={20} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-800">Evening</h4>
                    <p className="text-slate-500 text-xs">Dinner time</p>
                  </div>
                </div>
                <input
                  type="time"
                  value={localSettings.evening}
                  onChange={e => setLocalSettings(prev => ({ ...prev, evening: e.target.value }))}
                  className="px-3 py-2 border border-indigo-200 rounded-xl text-slate-800 font-medium focus:border-indigo-400 outline-none bg-white"
                />
              </div>
            </div>
          )}

          {/* Medicines Tab */}
          {activeTab === 'medicines' && (
            <div className="space-y-6">
              <p className="text-slate-500 text-sm">Add or edit your medicines for each time slot</p>
              
              {localRoutines.map(routine => {
                const colors = getSlotColorLocal(routine.slot);
                return (
                  <div key={routine.id} className="space-y-3">
                    {/* Slot Header */}
                    <div className={`flex items-center gap-2 p-3 rounded-xl ${colors.bg}`}>
                      <span className={colors.text}>{getSlotIconLocal(routine.slot)}</span>
                      <span className={`font-semibold ${colors.text}`}>{getSlotLabel(routine.slot)}</span>
                      <span className="text-slate-400 text-sm ml-auto">
                        {formatTime12Hour(localSettings[routine.slot])}
                      </span>
                    </div>

                    {/* Medicines List */}
                    {routine.medicines.map(med => (
                      <div key={med.id} className="ml-4 p-3 bg-white rounded-xl border border-slate-200 shadow-sm">
                        {editingMedicine?.routineId === routine.id && editingMedicine?.medicineId === med.id ? (
                          /* Edit Mode */
                          <div className="space-y-3">
                            <div>
                              <label className="text-xs text-slate-500 font-medium">Medicine Name</label>
                              <input
                                type="text"
                                value={med.name}
                                onChange={e => updateMedicine(routine.id, med.id, { name: e.target.value })}
                                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 font-medium focus:border-teal-500 outline-none mt-1"
                                placeholder="Enter medicine name"
                                autoFocus
                              />
                            </div>
                            <div className="flex gap-2">
                              <div className="flex-1">
                                <label className="text-xs text-slate-500 font-medium">Dosage</label>
                                <input
                                  type="text"
                                  value={med.dosage}
                                  onChange={e => updateMedicine(routine.id, med.id, { dosage: e.target.value })}
                                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 font-medium focus:border-teal-500 outline-none mt-1"
                                  placeholder="e.g., 500mg"
                                />
                              </div>
                              <div className="flex-1">
                                <label className="text-xs text-slate-500 font-medium">Type</label>
                                <select
                                  value={med.type}
                                  onChange={e => updateMedicine(routine.id, med.id, { type: e.target.value as RoutineMedicine['type'] })}
                                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 font-medium focus:border-teal-500 outline-none mt-1 bg-white"
                                >
                                  <option value="pill">Pill/Tablet</option>
                                  <option value="syrup">Syrup</option>
                                  <option value="injection">Injection</option>
                                </select>
                              </div>
                            </div>
                            <button
                              onClick={() => setEditingMedicine(null)}
                              className="w-full py-2 bg-teal-600 text-white rounded-lg font-medium hover:bg-teal-700"
                            >
                              Done
                            </button>
                          </div>
                        ) : (
                          /* View Mode */
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center text-teal-600">
                                {getMedicineIcon(med.type)}
                              </div>
                              <div>
                                <h4 className="font-bold text-slate-800">{med.name}</h4>
                                <p className="text-slate-500 text-xs">{med.dosage} • {med.type}</p>
                              </div>
                            </div>
                            <div className="flex gap-1">
                              <button
                                onClick={() => setEditingMedicine({ routineId: routine.id, medicineId: med.id })}
                                className="p-2 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg"
                              >
                                <Edit3 size={18} />
                              </button>
                              <button
                                onClick={() => deleteMedicine(routine.id, med.id)}
                                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                              >
                                <Trash2 size={18} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}

                    {/* Add Medicine Button */}
                    <button
                      onClick={() => addMedicine(routine.id)}
                      className="ml-4 w-[calc(100%-1rem)] py-3 border-2 border-dashed border-slate-200 rounded-xl text-slate-400 font-medium hover:border-teal-300 hover:text-teal-600 transition-colors flex items-center justify-center gap-2"
                    >
                      <Plus size={18} />
                      Add Medicine
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-semibold hover:bg-slate-200"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex-1 py-3 bg-teal-600 text-white rounded-xl font-semibold hover:bg-teal-700 shadow-lg"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
};

// ===========================================
// Main Component
// ===========================================

const MedicinesScreen: React.FC = () => {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showCalendar, setShowCalendar] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [routineSettings, setRoutineSettings] = useState<RoutineSettings>(DEFAULT_ROUTINE_SETTINGS);
  const [routines, setRoutines] = useState<MedicineRoutine[]>(DEFAULT_ROUTINES);

  // Update routine times when settings change
  useEffect(() => {
    setRoutines(prev => prev.map(routine => ({
      ...routine,
      time: formatTime12Hour(routineSettings[routine.slot])
    })));
  }, [routineSettings]);

  // Helper to get day info
  const getDayName = (date: Date) => date.toLocaleDateString('en-US', { weekday: 'short' });
  const getDayNum = (date: Date) => date.getDate();
  const isToday = (date: Date) => {
    const today = new Date();
    return date.toDateString() === today.toDateString();
  };

  // Generate date strip centered on selected date
  const dates = Array.from({ length: 5 }, (_, i) => {
    const d = new Date(selectedDate);
    d.setDate(selectedDate.getDate() + i - 2);
    return d;
  });

  // Toggle medicine taken status
  const toggleMedicineTaken = (routineId: string, medicineId: string) => {
    setRoutines(prev => prev.map(routine => {
      if (routine.id === routineId) {
        return {
          ...routine,
          medicines: routine.medicines.map(med => 
            med.id === medicineId ? { ...med, taken: !med.taken } : med
          )
        };
      }
      return routine;
    }));
  };

  // Calculate progress
  const totalMedicines = routines.reduce((sum, r) => sum + r.medicines.length, 0);
  const takenMedicines = routines.reduce((sum, r) => sum + r.medicines.filter(m => m.taken).length, 0);
  const progressPercent = totalMedicines > 0 ? Math.round((takenMedicines / totalMedicines) * 100) : 0;

  // Find next upcoming medicine
  const getNextMedicine = () => {
    for (const routine of routines) {
      const unTaken = routine.medicines.find(m => !m.taken);
      if (unTaken) {
        return { routine, medicine: unTaken };
      }
    }
    return null;
  };

  const nextMedicine = getNextMedicine();

  return (
    <div className="animate-fadeIn min-h-screen bg-slate-50 -mx-4 -mt-4 relative pb-24">
      {/* Calendar Modal */}
      <CalendarModal
        isOpen={showCalendar}
        onClose={() => setShowCalendar(false)}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
      />

      {/* Routine Settings Modal */}
      <RoutineSettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        settings={routineSettings}
        routines={routines}
        onSave={(newSettings, newRoutines) => {
          setRoutineSettings(newSettings);
          setRoutines(newRoutines);
        }}
      />

      {/* Header Section */}
      <div className="bg-teal-700 pt-6 pb-8 px-6 rounded-b-[2.5rem] shadow-lg relative z-10">
        <div className="flex justify-between items-center mb-6 text-white">
          <h2 className="text-2xl font-bold tracking-tight">Schedule</h2>
          <div className="flex gap-2">
            <button 
              onClick={() => setShowSettings(true)}
              className="p-2 bg-teal-600 rounded-xl hover:bg-teal-500 transition-colors"
              title="Routine Settings"
            >
              <Settings size={20} />
            </button>
            <button 
              onClick={() => setShowCalendar(true)}
              className="p-2 bg-teal-600 rounded-xl hover:bg-teal-500 transition-colors relative"
              title="Open Calendar"
            >
              <Calendar size={20} />
              {/* Today's date badge */}
              <span className="absolute -bottom-1 -right-1 bg-white text-teal-700 text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center shadow">
                {new Date().getDate()}
              </span>
            </button>
          </div>
        </div>

        {/* Date Strip */}
        <div className="flex justify-between items-center">
          {dates.map((date, idx) => {
            const isSelected = date.toDateString() === selectedDate.toDateString();
            const isTodayDate = isToday(date);
            return (
              <button 
                key={idx}
                onClick={() => setSelectedDate(date)}
                className={`flex flex-col items-center justify-center w-12 h-16 rounded-2xl transition-all duration-300 ${
                  isSelected 
                    ? 'bg-white text-teal-800 shadow-lg scale-110' 
                    : isTodayDate
                      ? 'bg-teal-500 text-white'
                      : 'bg-teal-800/40 text-teal-100 hover:bg-teal-800/60'
                }`}
              >
                <span className="text-xs font-medium mb-1 opacity-80">{getDayName(date)}</span>
                <span className={`text-lg font-bold ${isSelected ? 'text-xl' : ''}`}>{getDayNum(date)}</span>
                {(isSelected || isTodayDate) && <div className={`w-1.5 h-1.5 rounded-full mt-1 ${isSelected ? 'bg-teal-500' : 'bg-white'}`}></div>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content Container */}
      <div className="px-4 -mt-4 relative z-20 space-y-4">
        
        {/* Progress Card */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-800 text-lg">Daily Progress</h3>
            <p className="text-slate-500 text-xs mt-1">
              {takenMedicines} of {totalMedicines} medicines taken
            </p>
          </div>
          <div className="w-12 h-12 relative flex items-center justify-center">
            <svg className="transform -rotate-90 w-full h-full">
              <circle cx="24" cy="24" r="20" stroke="#e2e8f0" strokeWidth="4" fill="none" />
              <circle 
                cx="24" 
                cy="24" 
                r="20" 
                stroke="#0d9488" 
                strokeWidth="4" 
                fill="none" 
                strokeDasharray="125.6" 
                strokeDashoffset={125.6 * (1 - progressPercent / 100)} 
                strokeLinecap="round" 
              />
            </svg>
            <span className="absolute text-xs font-bold text-teal-700">
              {progressPercent}%
            </span>
          </div>
        </div>

        {/* Upcoming / Next Dose Highlight */}
        {nextMedicine && (
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider px-1">Upcoming</h3>
            <div className="bg-[#0f2922] rounded-3xl p-1 shadow-xl shadow-teal-900/10">
              <div className="bg-[#1a3830] rounded-[1.25rem] p-5 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-teal-500/10 rounded-full blur-2xl -mr-10 -mt-10"></div>
                
                <div className="flex justify-between items-start mb-4 relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-teal-500/20 rounded-xl flex items-center justify-center text-teal-300">
                      {getMedicineIcon(nextMedicine.medicine.type)}
                    </div>
                    <div>
                      <h4 className="text-white font-bold text-lg">{nextMedicine.medicine.name}</h4>
                      <p className="text-teal-200/80 text-sm">{nextMedicine.medicine.dosage} • {nextMedicine.routine.time}</p>
                    </div>
                  </div>
                  <div className="bg-teal-500 text-white text-[10px] font-bold px-2 py-1 rounded-md uppercase tracking-wider">
                    Next
                  </div>
                </div>
                
                <div className="flex gap-3">
                  <button 
                    onClick={() => toggleMedicineTaken(nextMedicine.routine.id, nextMedicine.medicine.id)}
                    className="flex-1 bg-teal-500 text-white py-3 rounded-xl font-bold shadow-lg shadow-teal-900/20 active:scale-95 transition-transform flex items-center justify-center gap-2"
                  >
                    <Check size={18} /> Take Now
                  </button>
                  <button className="px-4 py-3 bg-[#0f2922] border border-teal-500/30 text-teal-200 rounded-xl font-bold text-sm active:bg-teal-900/50">
                    Snooze
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {takenMedicines === totalMedicines && totalMedicines > 0 && (
          <div className="p-8 text-center text-slate-400 bg-white rounded-2xl border border-slate-100 border-dashed">
            <div className="text-4xl mb-2">🎉</div>
            <p className="text-sm font-medium">All medicines taken for today!</p>
          </div>
        )}

        {/* Routine-based Medicine List */}
        <div className="space-y-4 pt-2">
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider px-1">Today's Schedule</h3>
          
          {routines.map(routine => {
            const colors = getSlotColor(routine.slot);
            
            return (
              <div key={routine.id} className="space-y-2">
                {/* Slot Header */}
                <div className={`flex items-center gap-2 px-3 py-2 rounded-xl ${colors.bg} ${colors.border} border`}>
                  <span className={colors.text}>{getSlotIcon(routine.slot)}</span>
                  <span className={`font-semibold ${colors.text}`}>{getSlotLabel(routine.slot)}</span>
                  <span className="text-slate-400 text-sm ml-auto">{routine.time}</span>
                </div>

                {/* Medicines in this slot */}
                {routine.medicines.map(med => (
                  <div 
                    key={med.id}
                    className={`p-4 rounded-2xl border transition-all duration-300 flex items-center justify-between ml-4 ${
                      med.taken 
                        ? 'bg-slate-50 border-slate-100 opacity-60' 
                        : 'bg-white border-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.02)]'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
                        med.taken ? 'bg-slate-200 text-slate-400' : 'bg-teal-50 text-teal-600'
                      }`}>
                        {getMedicineIcon(med.type)}
                      </div>
                      <div>
                        <h4 className={`font-bold text-lg leading-tight ${med.taken ? 'text-slate-500 line-through' : 'text-slate-800'}`}>
                          {med.name}
                        </h4>
                        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mt-1">
                          <span>{med.dosage}</span>
                          <span>•</span>
                          <span className="capitalize">{med.type}</span>
                        </div>
                      </div>
                    </div>

                    <button 
                      onClick={() => toggleMedicineTaken(routine.id, med.id)}
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                        med.taken 
                          ? 'bg-teal-100 text-teal-600' 
                          : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                      }`}
                    >
                      <Check size={20} strokeWidth={3} />
                    </button>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Floating Add Button */}
      <button className="fixed bottom-24 right-6 w-14 h-14 bg-teal-600 rounded-full text-white shadow-xl shadow-teal-300 flex items-center justify-center active:scale-90 transition-transform z-50">
        <Plus size={32} />
      </button>
    </div>
  );
};

export default MedicinesScreen;
