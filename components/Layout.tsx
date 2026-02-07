import React, { useState } from 'react';
import { Menu, Home, MessageCircle, Map, User, Camera, Bell, X, Calendar, Pill, Activity, FileText, Users, Settings, Phone } from 'lucide-react';
import { Tab } from '../types';
import { useAuth } from '../contexts/AuthContext';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
}

const Layout: React.FC<LayoutProps> = ({ children, activeTab, onTabChange }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const { user, userProfile } = useAuth();

  // Get display name and initials
  const displayName = userProfile?.displayName || user?.displayName || 'User';
  const phoneNumber = userProfile?.phoneNumber || user?.email || '';
  const photoURL = userProfile?.photoURL || user?.photoURL;
  const initials = displayName
    .split(' ')
    .map(n => n.charAt(0))
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const toggleMenu = () => setIsMenuOpen(!isMenuOpen);

  const handleMenuClick = (tab: Tab) => {
    onTabChange(tab);
    setIsMenuOpen(false);
  };

  return (
    <div className="flex justify-center min-h-screen bg-slate-100">
      {/* Mobile Container */}
      <div className="w-full max-w-md bg-white min-h-screen shadow-2xl relative flex flex-col overflow-hidden">
        
        {/* Header */}
        <header className="bg-teal-700 text-white p-4 pt-6 pb-4 sticky top-0 z-20 shadow-md">
          <div className="flex justify-between items-center">
            <button onClick={toggleMenu} className="p-2 hover:bg-teal-600 rounded-full transition-colors" aria-label="Menu">
              <Menu size={28} />
            </button>
            
            <h1 className="text-xl font-bold tracking-wide">Sanjeevani</h1>
            
            <button 
                onClick={() => setShowEmergencyModal(true)}
                className="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1 animate-pulse"
                aria-label="Emergency SOS"
            >
                <span className="font-bold text-sm">SOS</span>
                <Phone size={16} fill="currentColor" />
            </button>
          </div>
        </header>

        {/* Hamburger Menu Overlay */}
        {isMenuOpen && (
          <div className="absolute inset-0 z-50 bg-black/50 backdrop-blur-sm" onClick={toggleMenu}>
            <div 
              className="w-3/4 h-full bg-white shadow-xl flex flex-col animate-slideRight"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-teal-700 p-6 pt-10 text-white">
                <div className="flex justify-between items-start mb-4">
                    {photoURL ? (
                      <img 
                        src={photoURL} 
                        alt="Profile" 
                        className="w-16 h-16 rounded-full border-2 border-white/50 object-cover"
                      />
                    ) : (
                      <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center text-2xl font-bold border-2 border-white/50">
                        {initials}
                      </div>
                    )}
                    <button onClick={toggleMenu}><X size={24} className="text-teal-100" /></button>
                </div>
                <h2 className="text-xl font-bold">{displayName}</h2>
                <p className="text-teal-100 text-sm">{phoneNumber}</p>
              </div>
              
              <nav className="flex-1 overflow-y-auto p-4 space-y-2">
                <MenuItem onClick={() => handleMenuClick(Tab.DOCTORS)} icon={<Calendar />} label="Book Appointment" />
                <MenuItem onClick={() => handleMenuClick(Tab.MEDICINES)} icon={<Pill />} label="Medicine Reminder" />
                <MenuItem onClick={() => handleMenuClick(Tab.SCAN)} icon={<Camera />} label="Scan Medicine Pack" />
                <MenuItem onClick={() => handleMenuClick(Tab.HEARTBEAT)} icon={<Activity />} label="Heartbeat Monitoring" />
                <MenuItem onClick={() => handleMenuClick(Tab.HISTORY)} icon={<FileText />} label="Medical History" />
                <MenuItem onClick={() => handleMenuClick(Tab.CONTACTS)} icon={<Users />} label="Emergency Contacts" />
                <div className="my-2 border-t border-slate-100"></div>
                <MenuItem onClick={() => handleMenuClick(Tab.SETTINGS)} icon={<Settings />} label="Settings & Privacy" />
              </nav>
              
              <div className="p-4 bg-slate-50 text-center text-slate-400 text-xs">
                Sanjeevani Care v1.0.2
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto pb-24 relative z-10 bg-slate-50">
            <div className="p-4">
                {children}
            </div>
        </main>

        {/* Emergency Modal */}
        {showEmergencyModal && (
            <div className="absolute inset-0 z-50 bg-red-900/90 flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white w-full rounded-2xl p-6 text-center shadow-2xl">
                    <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                        <Phone size={32} className="text-red-600" />
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900 mb-2">Emergency Help</h2>
                    <p className="text-slate-600 mb-6">Touching below will dial immediately.</p>
                    
                    <div className="space-y-3">
                        <a href="tel:108" className="block w-full bg-red-600 text-white py-4 rounded-xl text-xl font-bold shadow-lg active:scale-95 transition-transform flex items-center justify-center gap-3">
                            <Phone size={24} />
                            Call Ambulance (108)
                        </a>
                        <a href="tel:100" className="block w-full bg-slate-100 text-slate-800 py-4 rounded-xl text-lg font-semibold active:scale-95 transition-transform">
                            Call Police (100)
                        </a>
                        <button 
                            onClick={() => {
                                setShowEmergencyModal(false);
                                onTabChange(Tab.CONTACTS);
                            }} 
                            className="block w-full border-2 border-slate-200 text-slate-600 py-3 rounded-xl text-lg font-medium active:scale-95 transition-transform"
                        >
                            Call Family
                        </button>
                    </div>

                    <button 
                        onClick={() => setShowEmergencyModal(false)}
                        className="mt-6 text-slate-400 font-medium py-2 px-4 text-sm"
                    >
                        Cancel
                    </button>
                </div>
            </div>
        )}

        {/* Bottom Navigation */}
        <nav className="absolute bottom-0 w-full bg-white border-t border-slate-200 px-2 py-2 flex justify-between items-center z-30 pb-safe">
          <NavButton 
            active={activeTab === Tab.HOME} 
            onClick={() => onTabChange(Tab.HOME)} 
            icon={<Home size={22} />} 
            label="Home" 
          />
          <NavButton 
            active={activeTab === Tab.SCAN} 
            onClick={() => onTabChange(Tab.SCAN)} 
            icon={<Camera size={22} />} 
            label="Scan" 
          />
          <NavButton 
            active={activeTab === Tab.ASSISTANT} 
            onClick={() => onTabChange(Tab.ASSISTANT)} 
            icon={<MessageCircle size={22} />} 
            label="Assistant"
            highlight 
          />
          <NavButton 
            active={activeTab === Tab.MAPS} 
            onClick={() => onTabChange(Tab.MAPS)} 
            icon={<Map size={22} />} 
            label="Maps" 
          />
          <NavButton 
            active={activeTab === Tab.PROFILE} 
            onClick={() => onTabChange(Tab.PROFILE)} 
            icon={<User size={22} />} 
            label="Profile" 
          />
        </nav>

      </div>
    </div>
  );
};

const MenuItem = ({ icon, label, onClick }: { icon: React.ReactNode, label: string, onClick: () => void }) => (
    <div onClick={onClick} className="flex items-center gap-4 p-3 rounded-lg active:bg-slate-100 cursor-pointer text-slate-700 hover:bg-slate-50 transition-colors">
        <div className="text-teal-600">{React.cloneElement(icon as React.ReactElement, { size: 20 })}</div>
        <span className="font-medium text-base">{label}</span>
    </div>
);

const NavButton = ({ active, onClick, icon, label, highlight = false }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string, highlight?: boolean }) => (
  <button 
    onClick={onClick}
    className={`flex flex-col items-center justify-center w-1/5 py-1 transition-all duration-200 ${active ? 'text-teal-700' : 'text-slate-400'}`}
  >
    <div className={`p-1.5 rounded-2xl transition-all ${active ? 'bg-teal-50 scale-110' : ''} ${highlight && !active ? 'bg-teal-600 text-white shadow-lg -mt-4 mb-1 p-3 rounded-full' : ''} ${highlight && active ? 'bg-teal-700 text-white shadow-lg -mt-4 mb-1 p-3 rounded-full' : ''}`}>
        {icon}
    </div>
    <span className={`text-[10px] font-medium mt-0.5 ${highlight ? (active ? 'text-teal-700' : 'text-slate-400') : ''}`}>{label}</span>
  </button>
);

export default Layout;