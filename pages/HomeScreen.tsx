import React from 'react';
import { ChevronRight, Activity, Pill, Ambulance, Stethoscope, ClipboardList, FlaskConical } from 'lucide-react';
import { Tab } from '../types';
import { useAuth } from '../contexts/AuthContext';

interface HomeScreenProps {
    changeTab: (tab: Tab) => void;
}

const HomeScreen: React.FC<HomeScreenProps> = ({ changeTab }) => {
  const { user, userProfile } = useAuth();
  
  // Get first name for greeting
  const displayName = userProfile?.displayName || user?.displayName || 'User';
  const firstName = displayName.split(' ')[0];

  return (
    <div className="animate-fadeIn pb-8 pt-2 space-y-8 px-2">
      {/* Greeting */}
      <div>
        <h1 className="text-3xl font-bold text-slate-900 leading-tight tracking-tight">Namaste, {firstName}</h1>
        <p className="text-slate-500 font-medium mt-1">Have a healthy day ahead.</p>
      </div>

      {/* Next Dose Card */}
      <div className="bg-[#0f2922] text-white rounded-[2rem] p-6 shadow-xl shadow-teal-900/10 relative overflow-hidden group cursor-pointer active:scale-[0.99] transition-transform" onClick={() => changeTab(Tab.MEDICINES)}>
        {/* Decorative Circle */}
        <div className="absolute -right-10 -top-10 w-40 h-40 bg-white/5 rounded-full blur-3xl"></div>
        
        <div className="flex justify-between items-start mb-8 relative z-10">
            <div className="flex items-center gap-2 text-teal-400 font-bold text-xs tracking-widest uppercase">
                <div className="bg-teal-500/20 p-1.5 rounded-lg backdrop-blur-sm">
                    <Pill size={14} />
                </div>
                Next Dose
            </div>
            <div className="text-right">
                <span className="block text-3xl font-bold leading-none mb-0.5">2h</span>
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Remaining</span>
            </div>
        </div>
        
        <div className="relative z-10">
            <h2 className="text-2xl font-bold mb-1.5 tracking-wide">Metformin 500mg</h2>
            <p className="text-slate-400 text-sm font-medium flex items-center gap-2">
                After lunch <span className="w-1 h-1 bg-slate-500 rounded-full"></span> 2:00 PM
            </p>
        </div>
      </div>

      {/* Quick Actions Section */}
      <div className="space-y-4">
          <h3 className="text-lg font-bold text-slate-900 px-1">Quick Actions</h3>
          
          {/* Main Action - Book Appointment */}
          <button 
                onClick={() => changeTab(Tab.DOCTORS)}
                className="w-full bg-white p-5 rounded-[1.75rem] shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-slate-100 text-left hover:bg-slate-50 transition-colors group active:scale-[0.99]"
            >
                <div className="w-12 h-12 bg-teal-50 rounded-2xl flex items-center justify-center mb-4 group-active:scale-95 transition-transform border border-teal-100">
                    <Stethoscope size={24} className="text-teal-600" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-0.5">Book Appointment</h3>
                <p className="text-sm text-slate-500 font-medium">Find doctors near you</p>
            </button>

            {/* Secondary Actions Grid */}
            <div className="grid grid-cols-2 gap-4">
                <SmallActionCard 
                    icon={<Pill size={24} className="text-blue-600" />}
                    title="Medicines"
                    subtitle="Track dosage"
                    iconBg="bg-blue-50 border border-blue-100"
                    onClick={() => changeTab(Tab.MEDICINES)}
                />
                 <SmallActionCard 
                    icon={<ClipboardList size={24} className="text-purple-600" />}
                    title="Records"
                    subtitle="Prescriptions"
                    iconBg="bg-purple-50 border border-purple-100"
                    onClick={() => changeTab(Tab.HISTORY)}
                />
            </div>

            {/* Lab Reports List Item */}
            <button 
                onClick={() => changeTab(Tab.SCAN)}
                className="w-full bg-white p-4 rounded-[1.75rem] shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-slate-100 flex items-center justify-between hover:bg-slate-50 transition-colors active:scale-[0.99] group"
            >
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-orange-50 rounded-full flex items-center justify-center border border-orange-100 group-hover:scale-105 transition-transform">
                        <FlaskConical size={22} className="text-orange-500" /> 
                    </div>
                    <div className="text-left">
                        <h3 className="font-bold text-slate-900 text-base">Lab Reports</h3>
                        <p className="text-xs text-slate-500 font-medium mt-0.5">2 reports pending review</p>
                    </div>
                </div>
                <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 group-hover:bg-slate-100 group-hover:text-slate-600 transition-colors">
                    <ChevronRight size={18} />
                </div>
            </button>
      </div>

      {/* Emergency Button */}
      <div className="pt-2">
          <button 
            onClick={() => window.location.href = 'tel:108'}
            className="w-full bg-gradient-to-r from-red-500 via-red-600 to-rose-600 text-white p-5 rounded-[1.75rem] shadow-xl shadow-red-200 flex items-center justify-center gap-4 active:scale-[0.98] transition-transform relative overflow-hidden group"
          >
              <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] opacity-10"></div>
              <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-20 transition-opacity"></div>
              
              <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm shadow-inner border border-white/30 group-hover:scale-110 transition-transform duration-300">
                 <Ambulance size={24} className="text-white fill-white/20" /> 
              </div>
              <div className="text-left">
                  <span className="block text-xl font-bold tracking-wide leading-tight">Call Ambulance - 108</span>
                  <span className="text-[11px] text-red-100 font-medium opacity-90">Tap to call immediately</span>
              </div>
          </button>
          <p className="text-center text-[10px] text-slate-400 mt-3 font-medium opacity-80">
              For immediate medical emergencies only
          </p>
      </div>
    </div>
  );
};

const SmallActionCard = ({ icon, title, subtitle, iconBg, onClick }: any) => (
    <button 
        onClick={onClick}
        className="bg-white p-5 rounded-[1.75rem] shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-slate-100 text-left hover:bg-slate-50 transition-colors group active:scale-[0.98] h-full"
    >
        <div className={`w-12 h-12 ${iconBg} rounded-2xl flex items-center justify-center mb-3 group-active:scale-90 transition-transform`}>
            {icon}
        </div>
        <h3 className="font-bold text-slate-900 leading-tight mb-1 text-base">{title}</h3>
        <p className="text-xs text-slate-500 font-medium leading-relaxed">{subtitle}</p>
    </button>
);

export default HomeScreen;