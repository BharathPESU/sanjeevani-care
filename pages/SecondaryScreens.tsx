import React, { useState, useEffect } from 'react';
import { Activity, Phone, UserPlus, Clock, FileText, ChevronRight, Globe, Lock, Bell, Watch, Bluetooth, Heart, AlertTriangle, RefreshCw, X, Trash2, Loader2 } from 'lucide-react';
import { profileApi } from '../services/api';
import { EMERGENCY_NUMBERS } from '../constants';

// --- Heartbeat Monitoring Screen ---
export const HeartbeatScreen: React.FC = () => {
    const [isMeasuring, setIsMeasuring] = useState(false);
    const [bpm, setBpm] = useState(72);
    const [status, setStatus] = useState<'Normal' | 'High' | 'Low'>('Normal');
    
    // Mock data for graph
    const history = [68, 72, 75, 71, 73, 110, 72]; // Note the 110 spike

    const startMeasurement = () => {
        setIsMeasuring(true);
        // Simulate measurement
        setTimeout(() => {
            setIsMeasuring(false);
            const newBpm = Math.floor(Math.random() * (120 - 60) + 60);
            setBpm(newBpm);
            if (newBpm > 100) setStatus('High');
            else if (newBpm < 60) setStatus('Low');
            else setStatus('Normal');
        }, 3000);
    };

    const getStatusColor = () => {
        if (status === 'High') return 'text-red-500 bg-red-50 border-red-100';
        if (status === 'Low') return 'text-amber-500 bg-amber-50 border-amber-100';
        return 'text-emerald-500 bg-emerald-50 border-emerald-100';
    };

    return (
        <div className="animate-fadeIn space-y-6 pt-2 pb-6 px-2">
            {/* Header Area */}
            <div className="flex justify-between items-center px-2">
                <div>
                    <h2 className="text-2xl font-bold text-slate-900">Heart Rate</h2>
                    <p className="text-slate-500 text-sm font-medium">Today, {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                </div>
                <button 
                    onClick={startMeasurement}
                    disabled={isMeasuring}
                    className={`p-3 rounded-full border transition-all ${isMeasuring ? 'bg-slate-100 text-slate-400' : 'bg-white text-teal-600 border-slate-200 hover:bg-teal-50'}`}
                >
                    <RefreshCw size={20} className={isMeasuring ? 'animate-spin' : ''} />
                </button>
            </div>

            {/* Main Display Card */}
            <div className="glass-card p-8 relative overflow-hidden text-center">
                 {/* Background Pulse Effect */}
                 {isMeasuring && (
                     <>
                        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-red-50 rounded-full animate-ping opacity-20"></div>
                        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-48 h-48 bg-red-100 rounded-full animate-pulse opacity-30"></div>
                     </>
                 )}

                 <div className="relative z-10 flex flex-col items-center">
                     <div className="mb-4 text-red-500">
                         <Heart size={48} fill={isMeasuring ? "currentColor" : "none"} className={isMeasuring ? "animate-pulse" : ""} strokeWidth={2} />
                     </div>
                     
                     {isMeasuring ? (
                         <div className="h-24 flex items-center justify-center">
                             <span className="text-4xl font-bold text-slate-300 animate-pulse">Measuring...</span>
                         </div>
                     ) : (
                         <>
                            <div className="flex items-baseline justify-center gap-2 mb-2">
                                <span className={`text-7xl font-bold tracking-tighter ${status === 'High' ? 'text-red-600' : 'text-slate-900'}`}>{bpm}</span>
                                <span className="text-xl font-medium text-slate-400">BPM</span>
                            </div>
                            <div className={`px-4 py-1.5 rounded-full text-sm font-bold border flex items-center gap-2 ${getStatusColor()}`}>
                                <div className={`w-2 h-2 rounded-full ${status === 'High' ? 'bg-red-500' : 'bg-emerald-500'} animate-pulse`}></div>
                                {status} Heart Rate
                            </div>
                         </>
                     )}
                 </div>
            </div>

            {/* Emergency Alert (Conditional) */}
            {status === 'High' && !isMeasuring && (
                <div className="bg-red-50 border border-red-100 rounded-2xl p-4 flex items-start gap-4 animate-slideIn">
                    <div className="bg-red-100 p-2 rounded-full text-red-600 shrink-0">
                        <AlertTriangle size={24} />
                    </div>
                    <div className="flex-1">
                        <h3 className="font-bold text-red-800 text-lg">High Heart Rate Detected</h3>
                        <p className="text-red-600/80 text-sm mb-3">Your heart rate is above normal levels. Please sit down and relax.</p>
                        <button className="bg-red-600 text-white w-full py-3 rounded-xl font-bold shadow-lg shadow-red-200 active:scale-95 transition-transform">
                            Call Emergency (108)
                        </button>
                    </div>
                </div>
            )}

            {/* History Graph */}
            <div className="glass-card p-5">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="font-bold text-slate-900">History (Last 7 Days)</h3>
                    <button className="text-teal-600 text-xs font-bold bg-teal-50 px-2 py-1 rounded-md">Weekly View</button>
                </div>
                <div className="flex items-end justify-between h-32 px-2 gap-2">
                    {history.map((val, idx) => {
                        const height = (val / 120) * 100; // rough scale
                        const isHigh = val > 100;
                        return (
                            <div key={idx} className="flex flex-col items-center gap-2 flex-1 group">
                                <div className="relative w-full flex justify-center">
                                     {/* Tooltip */}
                                    <div className="absolute -top-8 bg-slate-800 text-white text-[10px] py-1 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10">
                                        {val} BPM
                                    </div>
                                    <div 
                                        className={`w-full max-w-[12px] rounded-t-full transition-all duration-500 ${isHigh ? 'bg-red-400' : 'bg-slate-200 group-hover:bg-teal-400'}`}
                                        style={{ height: `${height}%` }}
                                    ></div>
                                </div>
                                <span className="text-[10px] text-slate-400 font-medium">
                                    {['M','T','W','T','F','S','S'][idx]}
                                </span>
                            </div>
                        )
                    })}
                </div>
            </div>

            {/* Connect Wearable */}
            <button className="glass-card w-full p-4 border-dashed flex items-center justify-between group active:bg-slate-50/50 transition-colors">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Watch size={24} />
                    </div>
                    <div className="text-left">
                        <h3 className="font-bold text-slate-800">Connect Wearable</h3>
                        <p className="text-xs text-slate-500 font-medium">Pair Smart Watch / Band</p>
                    </div>
                </div>
                <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center text-slate-400">
                    <Bluetooth size={16} />
                </div>
            </button>
        </div>
    );
};

// --- Medical History Screen ---
export const HistoryScreen: React.FC = () => (
    <div className="animate-fadeIn space-y-4">
        <h2 className="text-2xl font-bold text-slate-800 mb-4">Medical History</h2>
        
        <div className="glass-card p-4 relative pl-6">
            <div className="absolute left-0 top-0 bottom-0 w-2 bg-teal-500 rounded-l-xl"></div>
            <div className="flex justify-between items-start mb-2">
                <h3 className="font-bold text-lg text-slate-800">Regular Checkup</h3>
                <span className="text-xs bg-slate-100 text-slate-500 px-2 py-1 rounded">12 Oct 2024</span>
            </div>
            <p className="text-slate-600 text-sm">Dr. Anjali Sharma • Apollo Heart Center</p>
            <p className="text-slate-500 text-xs mt-2">BP: 130/85, Sugar: 140 mg/dL</p>
            <div className="mt-3 flex gap-2">
                <button className="text-xs bg-blue-50 text-blue-600 px-3 py-1.5 rounded-lg font-medium flex items-center gap-1">
                    <FileText size={12} /> View Prescription
                </button>
            </div>
        </div>

        <div className="glass-card p-4 relative pl-6">
            <div className="absolute left-0 top-0 bottom-0 w-2 bg-slate-300 rounded-l-xl"></div>
            <div className="flex justify-between items-start mb-2">
                <h3 className="font-bold text-lg text-slate-800">Dental Cleaning</h3>
                <span className="text-xs bg-slate-100 text-slate-500 px-2 py-1 rounded">05 Aug 2024</span>
            </div>
            <p className="text-slate-600 text-sm">City Care Clinic</p>
        </div>
    </div>
);

// --- Emergency Contact Type ---
interface EmergencyContact {
    id: string;
    name: string;
    relation: string;
    phone: string;
}

// --- Emergency Contacts Screen ---
export const ContactsScreen: React.FC = () => {
    const [contacts, setContacts] = useState<EmergencyContact[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [newContact, setNewContact] = useState({ name: '', relation: '', phone: '' });
    const [isAdding, setIsAdding] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    // Load contacts on mount
    useEffect(() => {
        loadContacts();
    }, []);

    const loadContacts = async () => {
        setIsLoading(true);
        try {
            const data = await profileApi.getEmergencyContacts();
            setContacts(data);
        } catch (err) {
            console.error('Failed to load contacts:', err);
        } finally {
            setIsLoading(false);
        }
    };

    const handleAddContact = async () => {
        if (!newContact.name || !newContact.phone) {
            alert('Please fill in name and phone number');
            return;
        }
        
        setIsAdding(true);
        try {
            const added = await profileApi.addEmergencyContact(newContact);
            if (added && added.id) {
                setContacts(prev => [...prev, added]);
            } else {
                // If API doesn't return proper data, add locally with temp id
                setContacts(prev => [...prev, { ...newContact, id: Date.now().toString() }]);
            }
            setNewContact({ name: '', relation: '', phone: '' });
            setShowAddModal(false);
        } catch (err) {
            console.error('Failed to add contact:', err);
            // Still add locally for offline support
            setContacts(prev => [...prev, { ...newContact, id: Date.now().toString() }]);
            setNewContact({ name: '', relation: '', phone: '' });
            setShowAddModal(false);
        } finally {
            setIsAdding(false);
        }
    };

    const handleDeleteContact = async (contactId: string) => {
        setDeletingId(contactId);
        try {
            await profileApi.removeEmergencyContact(contactId);
            setContacts(prev => prev.filter(c => c.id !== contactId));
        } catch (err) {
            console.error('Failed to delete contact:', err);
        } finally {
            setDeletingId(null);
        }
    };

    const handleCall = (phone: string) => {
        window.location.href = `tel:${phone}`;
    };

    const getInitials = (name: string) => {
        return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    };

    return (
        <div className="animate-fadeIn space-y-6">
            <h2 className="text-2xl font-bold text-slate-800">Emergency Contacts</h2>
            
            {/* Emergency Services */}
            <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">Emergency Services</h3>
                <div className="grid grid-cols-2 gap-3">
                    {EMERGENCY_NUMBERS.map(num => (
                        <button 
                            key={num.number} 
                            onClick={() => handleCall(num.number)}
                            className="bg-red-50 p-4 rounded-xl border border-red-100 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
                        >
                            <Phone className="text-red-600 mb-1" />
                            <span className="font-bold text-red-800 text-lg">{num.number}</span>
                            <span className="text-xs text-red-600">{num.label}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Personal Contacts */}
            <div className="space-y-3">
                <div className="flex justify-between items-end">
                    <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">Family & Doctors</h3>
                    <button 
                        onClick={() => setShowAddModal(true)}
                        className="text-teal-600 text-sm font-bold flex items-center gap-1 active:scale-95 transition-transform"
                    >
                        <UserPlus size={16} /> Add New
                    </button>
                </div>
                
                {isLoading ? (
                    <div className="glass-card p-8 flex justify-center">
                        <Loader2 className="animate-spin text-teal-600" size={24} />
                    </div>
                ) : contacts.length === 0 ? (
                    <div className="glass-card p-6 text-center">
                        <UserPlus className="mx-auto text-slate-300 mb-2" size={32} />
                        <p className="text-slate-500 text-sm">No personal contacts added yet.</p>
                        <button 
                            onClick={() => setShowAddModal(true)}
                            className="mt-3 text-teal-600 font-semibold text-sm"
                        >
                            Add your first contact
                        </button>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {contacts.map(contact => (
                            <div key={contact.id} className="glass-card p-4 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-teal-100/80 rounded-full flex items-center justify-center text-teal-700 font-bold">
                                        {getInitials(contact.name)}
                                    </div>
                                    <div>
                                        <h4 className="font-bold text-slate-800">{contact.name}</h4>
                                        <p className="text-xs text-slate-500">{contact.relation}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button 
                                        onClick={() => handleCall(contact.phone)}
                                        className="p-2 bg-green-100 text-green-700 rounded-full active:scale-95 transition-transform"
                                        title={`Call ${contact.name}`}
                                    >
                                        <Phone size={20} />
                                    </button>
                                    <button 
                                        onClick={() => handleDeleteContact(contact.id)}
                                        disabled={deletingId === contact.id}
                                        className="p-2 bg-red-50 text-red-600 rounded-full active:scale-95 transition-transform disabled:opacity-50"
                                        title="Remove contact"
                                    >
                                        {deletingId === contact.id ? (
                                            <Loader2 size={20} className="animate-spin" />
                                        ) : (
                                            <Trash2 size={20} />
                                        )}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Add Contact Modal */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowAddModal(false)}>
                    <div 
                        className="glass-modal rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="bg-teal-700 text-white p-5">
                            <div className="flex justify-between items-center">
                                <h3 className="text-xl font-bold">Add Emergency Contact</h3>
                                <button onClick={() => setShowAddModal(false)} className="p-2 hover:bg-teal-600 rounded-full">
                                    <X size={24} />
                                </button>
                            </div>
                        </div>

                        {/* Form */}
                        <div className="p-5 space-y-4">
                            <div>
                                <label className="text-sm font-medium text-slate-600 block mb-1">Name *</label>
                                <input
                                    type="text"
                                    value={newContact.name}
                                    onChange={(e) => setNewContact(prev => ({ ...prev, name: e.target.value }))}
                                    placeholder="e.g., John Doe"
                                    className="w-full px-4 py-3 bg-white text-slate-900 placeholder-slate-400 border border-slate-200 rounded-xl focus:border-teal-500 focus:ring-2 focus:ring-teal-100 outline-none transition-all"
                                />
                            </div>
                            <div>
                                <label className="text-sm font-medium text-slate-600 block mb-1">Relationship</label>
                                <input
                                    type="text"
                                    value={newContact.relation}
                                    onChange={(e) => setNewContact(prev => ({ ...prev, relation: e.target.value }))}
                                    placeholder="e.g., Son, Doctor, Neighbor"
                                    className="w-full px-4 py-3 bg-white text-slate-900 placeholder-slate-400 border border-slate-200 rounded-xl focus:border-teal-500 focus:ring-2 focus:ring-teal-100 outline-none transition-all"
                                />
                            </div>
                            <div>
                                <label className="text-sm font-medium text-slate-600 block mb-1">Phone Number *</label>
                                <input
                                    type="tel"
                                    value={newContact.phone}
                                    onChange={(e) => setNewContact(prev => ({ ...prev, phone: e.target.value }))}
                                    placeholder="e.g., +91 98765 43210"
                                    className="w-full px-4 py-3 bg-white text-slate-900 placeholder-slate-400 border border-slate-200 rounded-xl focus:border-teal-500 focus:ring-2 focus:ring-teal-100 outline-none transition-all"
                                />
                            </div>
                        </div>

                        {/* Actions */}
                        <div className="px-5 pb-5 flex gap-3">
                            <button
                                onClick={() => setShowAddModal(false)}
                                className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-semibold hover:bg-slate-200 transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleAddContact}
                                disabled={!newContact.name || !newContact.phone || isAdding}
                                className="flex-1 py-3 bg-teal-600 text-white rounded-xl font-semibold hover:bg-teal-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                            >
                                {isAdding ? (
                                    <>
                                        <Loader2 size={18} className="animate-spin" />
                                        Adding...
                                    </>
                                ) : (
                                    <>
                                        <UserPlus size={18} />
                                        Add Contact
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// --- Settings Screen ---
export const SettingsScreen: React.FC = () => (
    <div className="animate-fadeIn space-y-4">
        <h2 className="text-2xl font-bold text-slate-800 mb-6">Settings</h2>
        
        <div className="glass-card overflow-hidden">
             <SettingItem icon={<Globe />} label="Language" value="English" />
             <div className="border-t border-slate-50"></div>
             <SettingItem icon={<Bell />} label="Notifications" value="On" />
             <div className="border-t border-slate-50"></div>
             <SettingItem icon={<Activity />} label="Health Data Sync" value="Enabled" />
             <div className="border-t border-slate-50"></div>
             <SettingItem icon={<Lock />} label="Privacy Policy" />
        </div>

        <div className="glass-card p-4 text-center mt-8">
            <h4 className="font-bold text-slate-700 mb-2">Need Help?</h4>
            <p className="text-sm text-slate-500 mb-4">Contact our support team for any assistance with the app.</p>
            <button className="bg-white/80 text-slate-700 px-6 py-2 rounded-lg text-sm font-bold border border-slate-200/50">Contact Support</button>
        </div>
    </div>
);

const SettingItem = ({ icon, label, value }: { icon: React.ReactNode, label: string, value?: string }) => (
    <button className="w-full flex items-center justify-between p-4 hover:bg-slate-50 transition-colors text-left">
        <div className="flex items-center gap-4 text-slate-600">
            <div className="text-slate-400">{React.cloneElement(icon as React.ReactElement, { size: 20 })}</div>
            <span className="font-medium text-slate-800">{label}</span>
        </div>
        <div className="flex items-center gap-2">
            {value && <span className="text-sm text-teal-600 font-medium">{value}</span>}
            <ChevronRight size={18} className="text-slate-300" />
        </div>
    </button>
);