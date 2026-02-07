import React, { useState } from 'react';
import { Search, Star, MapPin, Phone } from 'lucide-react';
import { DOCTORS } from '../constants';

const DoctorsScreen: React.FC = () => {
    const [searchTerm, setSearchTerm] = useState('');

    const filteredDoctors = DOCTORS.filter(doc => 
        doc.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        doc.specialty.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="space-y-4 animate-fadeIn">
            {/* Search Bar */}
            <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" size={20} />
                <input 
                    type="text" 
                    placeholder="Search doctor or specialty..." 
                    className="glass-card w-full pl-10 pr-4 py-3 focus:ring-2 focus:ring-teal-500 text-slate-700 placeholder-slate-400 text-lg"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </div>

            {/* Tags */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
                <Badge text="All" active />
                <Badge text="Cardiologist" />
                <Badge text="General" />
                <Badge text="Orthopedic" />
                <Badge text="Dental" />
            </div>

            {/* List */}
            <div className="space-y-4 pt-2">
                {filteredDoctors.map(doctor => (
                    <div key={doctor.id} className="glass-card p-4 flex gap-4">
                        <img src={doctor.image} alt={doctor.name} className="w-20 h-20 rounded-xl object-cover bg-slate-200" />
                        <div className="flex-1">
                            <div className="flex justify-between items-start">
                                <h3 className="font-bold text-slate-800 text-lg leading-tight">{doctor.name}</h3>
                                <div className="flex items-center gap-1 bg-yellow-50 px-1.5 py-0.5 rounded text-yellow-700 text-xs font-bold">
                                    <Star size={12} fill="currentColor" />
                                    {doctor.rating}
                                </div>
                            </div>
                            <p className="text-teal-600 text-sm font-medium">{doctor.specialty}</p>
                            <p className="text-slate-400 text-xs mt-1">{doctor.experience} experience • {doctor.hospital}</p>
                            
                            <div className="flex gap-2 mt-3">
                                <button className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${doctor.available ? 'bg-teal-600 text-white shadow-md active:bg-teal-700' : 'bg-slate-100 text-slate-400 cursor-not-allowed'}`}>
                                    {doctor.available ? 'Book Now' : 'Unavailable'}
                                </button>
                                <button className="p-2 bg-slate-50 text-slate-600 rounded-lg border border-slate-100">
                                    <Phone size={18} />
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

const Badge = ({ text, active = false }: { text: string, active?: boolean }) => (
    <span className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${active ? 'bg-teal-600 text-white shadow-md' : 'glass-card py-2'}`}>
        {text}
    </span>
);

export default DoctorsScreen;