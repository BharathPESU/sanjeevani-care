import React, { useState } from 'react';
import { HashRouter } from 'react-router-dom';
import Layout from './components/Layout';
import { Tab } from './types';

// Main App Screens
import HomeScreen from './pages/HomeScreen';
import DoctorsScreen from './pages/DoctorsScreen';
import AssistantScreen from './pages/AssistantScreen';
import MedicinesScreen from './pages/MedicinesScreen';
import ScanScreen from './pages/ScanScreen';
import MapsScreen from './pages/MapsScreen';
import ProfileScreen from './pages/ProfileScreen';
import { HeartbeatScreen, HistoryScreen, ContactsScreen, SettingsScreen } from './pages/SecondaryScreens';

// Auth Screens
import LoginScreen from './pages/auth/LoginScreen';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Loader2 } from 'lucide-react';

// ===========================================
// Protected App Content
// ===========================================

const AppContent: React.FC = () => {
  const { authState, isLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>(Tab.HOME);

  // Show loading spinner while checking auth state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-teal-50 to-white flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-teal-600 animate-spin mx-auto mb-4" />
          <p className="text-slate-500">Loading...</p>
        </div>
      </div>
    );
  }

  // Show login if not authenticated
  if (authState === 'unauthenticated') {
    return <LoginScreen />;
  }

  // User is fully authenticated - show main app
  const renderScreen = () => {
    switch (activeTab) {
      case Tab.HOME: return <HomeScreen changeTab={setActiveTab} />;
      
      // Primary Bottom Nav
      case Tab.SCAN: return <ScanScreen />;
      case Tab.ASSISTANT: return <AssistantScreen />;
      case Tab.MAPS: return <MapsScreen />;
      case Tab.PROFILE: return <ProfileScreen />;
      
      // Secondary / Menu Features
      case Tab.DOCTORS: return <DoctorsScreen />;
      case Tab.MEDICINES: return <MedicinesScreen />;
      case Tab.HEARTBEAT: return <HeartbeatScreen />;
      case Tab.HISTORY: return <HistoryScreen />;
      case Tab.CONTACTS: return <ContactsScreen />;
      case Tab.SETTINGS: return <SettingsScreen />;
      
      default: return <HomeScreen changeTab={setActiveTab} />;
    }
  };

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab}>
      {renderScreen()}
    </Layout>
  );
};

// ===========================================
// Main App with Auth Provider
// ===========================================

const App: React.FC = () => {
  return (
    <HashRouter>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </HashRouter>
  );
};

export default App;