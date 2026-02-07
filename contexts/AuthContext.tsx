// ===========================================
// Authentication Context for Healthcare App
// ===========================================
// Provides authentication state throughout the app (Google Sign-In only)

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from 'firebase/auth';
import {
  auth,
  onAuthChange,
  getUserProfile,
  UserProfile,
  logout as firebaseLogout
} from '../services/firebase';

// ===========================================
// Types
// ===========================================

export type AuthState = 'unauthenticated' | 'authenticated';

interface AuthContextType {
  // User state
  user: User | null;
  userProfile: UserProfile | null;
  
  // Auth state
  authState: AuthState;
  isLoading: boolean;
  
  // Actions
  setAuthState: (state: AuthState) => void;
  refreshUserProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

// ===========================================
// Context Creation
// ===========================================

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// ===========================================
// Auth Provider Component
// ===========================================

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authState, setAuthState] = useState<AuthState>('unauthenticated');
  const [isLoading, setIsLoading] = useState(true);

  // Listen to auth state changes
  useEffect(() => {
    const unsubscribe = onAuthChange(async (firebaseUser) => {
      console.log('Auth state changed:', firebaseUser?.uid);
      setUser(firebaseUser);
      
      if (firebaseUser) {
        // Load user profile
        const profile = await getUserProfile(firebaseUser.uid);
        setUserProfile(profile);
        setAuthState('authenticated');
      } else {
        // Not logged in
        setAuthState('unauthenticated');
        setUserProfile(null);
      }
      
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Refresh user profile
  const refreshUserProfile = async () => {
    if (user) {
      const profile = await getUserProfile(user.uid);
      setUserProfile(profile);
    }
  };

  // Logout
  const logout = async () => {
    await firebaseLogout();
    setUser(null);
    setUserProfile(null);
    setAuthState('unauthenticated');
  };

  const value: AuthContextType = {
    user,
    userProfile,
    authState,
    isLoading,
    setAuthState,
    refreshUserProfile,
    logout
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// ===========================================
// Custom Hook
// ===========================================

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
