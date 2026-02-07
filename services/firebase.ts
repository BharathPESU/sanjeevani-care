// ===========================================
// Firebase Client Configuration
// ===========================================
// For frontend authentication with MFA, Firestore, and Storage
// Healthcare-grade security implementation

import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  reauthenticateWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  User,
  sendPasswordResetEmail,
  updateProfile,
  RecaptchaVerifier,
  multiFactor,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  getMultiFactorResolver,
  MultiFactorResolver,
  MultiFactorError,
  browserLocalPersistence,
  setPersistence
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import { 
  getStorage, 
  ref, 
  uploadBytes, 
  getDownloadURL,
  deleteObject
} from 'firebase/storage';
import { setAuthToken } from './api';

// Firebase configuration
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();

// Set persistence to local (survives browser restarts)
setPersistence(auth, browserLocalPersistence);

// Configure Google provider for healthcare (request email always)
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

// ===========================================
// MFA Types & State
// ===========================================

export type AuthState = 
  | 'unauthenticated'      // Not logged in
  | 'pending_mfa_enrollment' // Logged in but needs to enroll MFA
  | 'pending_mfa_verification' // Needs to verify MFA
  | 'authenticated';        // Fully authenticated with MFA

export interface MFAState {
  resolver: MultiFactorResolver | null;
  verificationId: string | null;
  phoneNumber: string | null;
}

// Global MFA state (for handling multi-step flow)
let mfaState: MFAState = {
  resolver: null,
  verificationId: null,
  phoneNumber: null
};

// RecaptchaVerifier instance
let recaptchaVerifier: RecaptchaVerifier | null = null;

// ===========================================
// Profile Types
// ===========================================

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  phoneNumber?: string;
  dateOfBirth?: string;
  sex?: 'male' | 'female' | 'other';
  bloodGroup?: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
  height?: number;
  weight?: number;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  medicalConditions?: string[];
  allergies?: string[];
  currentMedications?: string[];
  address?: string;
  mfaEnabled?: boolean;
  mfaEnrolledAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

// ===========================================
// Profile Functions
// ===========================================

/**
 * Get user profile from Firestore
 */
export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  try {
    const docRef = doc(db, 'users', uid);
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      return docSnap.data() as UserProfile;
    }
    return null;
  } catch (error) {
    console.error('Error getting user profile:', error);
    return null;
  }
};

/**
 * Create or update user profile
 */
export const saveUserProfile = async (profile: Partial<UserProfile>): Promise<boolean> => {
  try {
    const user = auth.currentUser;
    if (!user) {
      console.error('Save profile failed: No authenticated user');
      throw new Error('No authenticated user');
    }

    console.log('Saving profile for user:', user.uid);

    const docRef = doc(db, 'users', user.uid);
    const docSnap = await getDoc(docRef);

    const profileData = {
      ...profile,
      uid: user.uid,
      email: user.email || '',
      updatedAt: serverTimestamp(),
    };

    console.log('Profile data to save:', profileData);

    if (docSnap.exists()) {
      await updateDoc(docRef, profileData);
      console.log('Profile updated successfully');
    } else {
      await setDoc(docRef, {
        ...profileData,
        createdAt: serverTimestamp(),
      });
      console.log('Profile created successfully');
    }

    // Update auth display name if provided
    if (profile.displayName && profile.displayName !== user.displayName) {
      await updateProfile(user, { displayName: profile.displayName });
    }

    return true;
  } catch (error: any) {
    console.error('Error saving user profile:', error);
    console.error('Error code:', error?.code);
    console.error('Error message:', error?.message);
    return false;
  }
};

/**
 * Upload profile picture to Cloud Storage
 */
export const uploadProfilePicture = async (file: File): Promise<string | null> => {
  try {
    const user = auth.currentUser;
    if (!user) throw new Error('No authenticated user');

    // Create a reference to the file location
    const fileExtension = file.name.split('.').pop() || 'jpg';
    const fileName = `profile_pictures/${user.uid}/avatar.${fileExtension}`;
    const storageRef = ref(storage, fileName);

    // Upload the file
    await uploadBytes(storageRef, file);

    // Get the download URL
    const downloadURL = await getDownloadURL(storageRef);

    // Update user profile with new photo URL
    await updateProfile(user, { photoURL: downloadURL });
    
    // Also save to Firestore
    await saveUserProfile({ photoURL: downloadURL });

    return downloadURL;
  } catch (error) {
    console.error('Error uploading profile picture:', error);
    return null;
  }
};

/**
 * Delete profile picture
 */
export const deleteProfilePicture = async (): Promise<boolean> => {
  try {
    const user = auth.currentUser;
    if (!user) throw new Error('No authenticated user');

    // Try to delete existing profile picture
    const extensions = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
    for (const ext of extensions) {
      try {
        const storageRef = ref(storage, `profile_pictures/${user.uid}/avatar.${ext}`);
        await deleteObject(storageRef);
      } catch (e) {
        // File might not exist with this extension, continue
      }
    }

    // Update user profile
    await updateProfile(user, { photoURL: '' });
    await saveUserProfile({ photoURL: '' });

    return true;
  } catch (error) {
    console.error('Error deleting profile picture:', error);
    return false;
  }
};

// ===========================================
// Auth Functions
// ===========================================

/**
 * Sign up with email and password
 */
export const signUpWithEmail = async (
  email: string, 
  password: string, 
  displayName: string
): Promise<User> => {
  const result = await createUserWithEmailAndPassword(auth, email, password);
  
  // Update display name
  await updateProfile(result.user, { displayName });
  
  // Get token and set for API calls
  const token = await result.user.getIdToken();
  setAuthToken(token);
  
  return result.user;
};

/**
 * Sign in with email and password
 */
export const signInWithEmail = async (
  email: string, 
  password: string
): Promise<User> => {
  const result = await signInWithEmailAndPassword(auth, email, password);
  
  // Get token and set for API calls
  const token = await result.user.getIdToken();
  setAuthToken(token);
  
  return result.user;
};

/**
 * Sign in with Google
 */
export const signInWithGoogle = async (): Promise<User> => {
  const result = await signInWithPopup(auth, googleProvider);
  
  // Get token and set for API calls
  const token = await result.user.getIdToken();
  setAuthToken(token);
  
  return result.user;
};

/**
 * Re-authenticate with Google (required for sensitive operations like MFA enrollment)
 * This refreshes the user's session to allow sensitive operations
 */
export const reauthenticateWithGoogle = async (): Promise<User> => {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('No user is currently signed in');
  }
  
  const result = await reauthenticateWithPopup(user, googleProvider);
  
  // Refresh token after reauthentication
  const token = await result.user.getIdToken(true);
  setAuthToken(token);
  
  return result.user;
};

/**
 * Sign out
 */
export const logout = async (): Promise<void> => {
  await signOut(auth);
  setAuthToken(null);
};

/**
 * Send password reset email
 */
export const resetPassword = async (email: string): Promise<void> => {
  await sendPasswordResetEmail(auth, email);
};

/**
 * Get current user
 */
export const getCurrentUser = (): User | null => {
  return auth.currentUser;
};

/**
 * Subscribe to auth state changes
 */
export const onAuthChange = (callback: (user: User | null) => void): (() => void) => {
  return onAuthStateChanged(auth, async (user) => {
    if (user) {
      // Refresh token on auth state change
      const token = await user.getIdToken();
      setAuthToken(token);
    } else {
      setAuthToken(null);
    }
    callback(user);
  });
};

/**
 * Get fresh ID token (for API calls)
 */
export const getIdToken = async (): Promise<string | null> => {
  const user = auth.currentUser;
  if (!user) return null;
  
  const token = await user.getIdToken(true); // Force refresh
  setAuthToken(token);
  return token;
};

// ===========================================
// MFA Functions (Healthcare Security)
// ===========================================

// Track the container ID for cleanup
let recaptchaContainerId: string | null = null;

/**
 * Initialize reCAPTCHA verifier for phone auth
 * Must be called before any phone-related MFA operations
 */
export const initRecaptcha = (containerId: string): RecaptchaVerifier => {
  // Clear existing verifier first
  clearRecaptcha();
  
  // Store container ID for cleanup
  recaptchaContainerId = containerId;
  
  // Find existing container and replace it with a fresh one
  const existingContainer = document.getElementById(containerId);
  if (existingContainer && existingContainer.parentNode) {
    const newContainer = document.createElement('div');
    newContainer.id = containerId;
    existingContainer.parentNode.replaceChild(newContainer, existingContainer);
  }
  
  recaptchaVerifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
    callback: () => {
      console.log('reCAPTCHA solved');
    },
    'expired-callback': () => {
      console.log('reCAPTCHA expired');
    }
  });
  
  return recaptchaVerifier;
};

/**
 * Clear reCAPTCHA verifier
 */
export const clearRecaptcha = (): void => {
  if (recaptchaVerifier) {
    try {
      recaptchaVerifier.clear();
    } catch (e) {
      console.warn('Error clearing reCAPTCHA:', e);
    }
    recaptchaVerifier = null;
  }
  
  // Also reset the container DOM element
  if (recaptchaContainerId) {
    const container = document.getElementById(recaptchaContainerId);
    if (container && container.parentNode) {
      const newContainer = document.createElement('div');
      newContainer.id = recaptchaContainerId;
      container.parentNode.replaceChild(newContainer, container);
    }
  }
};

/**
 * Check if current user has MFA enabled
 */
export const isMFAEnabled = (): boolean => {
  const user = auth.currentUser;
  if (!user) return false;
  
  const enrolledFactors = multiFactor(user).enrolledFactors;
  return enrolledFactors.length > 0;
};

/**
 * Get enrolled MFA factors for current user
 */
export const getEnrolledFactors = () => {
  const user = auth.currentUser;
  if (!user) return [];
  
  return multiFactor(user).enrolledFactors;
};

/**
 * Start MFA enrollment - sends OTP to phone number
 * @param phoneNumber - Phone number with country code (e.g., +919036931479)
 * @returns verificationId to use for completing enrollment
 */
export const startMFAEnrollment = async (phoneNumber: string): Promise<string> => {
  const user = auth.currentUser;
  if (!user) throw new Error('No authenticated user');
  
  if (!recaptchaVerifier) {
    throw new Error('reCAPTCHA not initialized. Call initRecaptcha first.');
  }
  
  // Get multi-factor session
  const multiFactorSession = await multiFactor(user).getSession();
  
  // Create phone info options
  const phoneInfoOptions = {
    phoneNumber: phoneNumber,
    session: multiFactorSession
  };
  
  // Send verification code
  const phoneAuthProvider = new PhoneAuthProvider(auth);
  const verificationId = await phoneAuthProvider.verifyPhoneNumber(
    phoneInfoOptions, 
    recaptchaVerifier
  );
  
  // Store in MFA state
  mfaState.verificationId = verificationId;
  mfaState.phoneNumber = phoneNumber;
  
  return verificationId;
};

/**
 * Complete MFA enrollment - verify OTP and enroll
 * @param verificationCode - 6-digit OTP from SMS
 * @param displayName - Optional name for this MFA factor
 */
export const completeMFAEnrollment = async (
  verificationCode: string, 
  displayName: string = 'Phone'
): Promise<void> => {
  const user = auth.currentUser;
  if (!user) throw new Error('No authenticated user');
  
  if (!mfaState.verificationId) {
    throw new Error('No verification in progress. Start enrollment first.');
  }
  
  // Create credential
  const cred = PhoneAuthProvider.credential(
    mfaState.verificationId, 
    verificationCode
  );
  
  // Create multi-factor assertion
  const multiFactorAssertion = PhoneMultiFactorGenerator.assertion(cred);
  
  // Enroll the second factor
  await multiFactor(user).enroll(multiFactorAssertion, displayName);
  
  // Update profile to mark MFA enabled
  await saveUserProfile({ 
    mfaEnabled: true, 
    mfaEnrolledAt: serverTimestamp(),
    phoneNumber: mfaState.phoneNumber || undefined
  });
  
  // Clear MFA state
  mfaState = { resolver: null, verificationId: null, phoneNumber: null };
  clearRecaptcha();
};

/**
 * Handle MFA challenge during sign-in
 * Called when sign-in throws MultiFactorError
 * @param error - The MultiFactorError from sign-in
 * @returns Information about the MFA challenge
 */
export const handleMFAChallenge = (error: MultiFactorError) => {
  const resolver = getMultiFactorResolver(auth, error);
  mfaState.resolver = resolver;
  
  // Get available hints (phone numbers user can verify with)
  const hints = resolver.hints.map((hint: any) => ({
    uid: hint.uid,
    displayName: hint.displayName,
    phoneNumber: hint.phoneNumber ? 
      hint.phoneNumber.replace(/(\d{2})(\d+)(\d{4})/, '+$1****$3') : 
      'Phone'
  }));
  
  return { resolver, hints };
};

/**
 * Send OTP for MFA verification (during sign-in challenge)
 * @param hintIndex - Index of the hint to use (usually 0 for first phone)
 */
export const sendMFAVerificationCode = async (hintIndex: number = 0): Promise<string> => {
  if (!mfaState.resolver) {
    throw new Error('No MFA challenge in progress');
  }
  
  if (!recaptchaVerifier) {
    throw new Error('reCAPTCHA not initialized. Call initRecaptcha first.');
  }
  
  const hint = mfaState.resolver.hints[hintIndex];
  
  const phoneAuthProvider = new PhoneAuthProvider(auth);
  const verificationId = await phoneAuthProvider.verifyPhoneNumber(
    { multiFactorHint: hint, session: mfaState.resolver.session },
    recaptchaVerifier
  );
  
  mfaState.verificationId = verificationId;
  
  return verificationId;
};

/**
 * Complete MFA verification (during sign-in challenge)
 * @param verificationCode - 6-digit OTP from SMS
 */
export const completeMFAVerification = async (verificationCode: string): Promise<User> => {
  if (!mfaState.resolver || !mfaState.verificationId) {
    throw new Error('No MFA verification in progress');
  }
  
  // Create credential
  const cred = PhoneAuthProvider.credential(
    mfaState.verificationId, 
    verificationCode
  );
  
  // Create assertion
  const multiFactorAssertion = PhoneMultiFactorGenerator.assertion(cred);
  
  // Complete sign-in
  const result = await mfaState.resolver.resolveSignIn(multiFactorAssertion);
  
  // Get token and set for API calls
  const token = await result.user.getIdToken();
  setAuthToken(token);
  
  // Clear MFA state
  mfaState = { resolver: null, verificationId: null, phoneNumber: null };
  clearRecaptcha();
  
  return result.user;
};

/**
 * Check if an error is an MFA required error
 */
export const isMFAError = (error: any): error is MultiFactorError => {
  return error?.code === 'auth/multi-factor-auth-required';
};

/**
 * Sign in with Google (handles MFA if enrolled)
 * @returns Object with user (if successful) or mfaRequired flag
 */
export const signInWithGoogleMFA = async (): Promise<{
  user: User | null;
  mfaRequired: boolean;
  mfaHints?: any[];
}> => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    
    // Get token and set for API calls
    const token = await result.user.getIdToken();
    setAuthToken(token);
    
    // Create/update user profile on first login
    await createOrUpdateUserOnLogin(result.user);
    
    return { user: result.user, mfaRequired: false };
  } catch (error: any) {
    if (isMFAError(error)) {
      // MFA is required - handle the challenge
      const { hints } = handleMFAChallenge(error);
      return { user: null, mfaRequired: true, mfaHints: hints };
    }
    throw error;
  }
};

/**
 * Create or update user profile on login
 */
const createOrUpdateUserOnLogin = async (user: User): Promise<void> => {
  try {
    const docRef = doc(db, 'users', user.uid);
    const docSnap = await getDoc(docRef);
    
    if (!docSnap.exists()) {
      // First time login - create profile
      await setDoc(docRef, {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
        photoURL: user.photoURL || '',
        phoneNumber: user.phoneNumber || '',
        mfaEnabled: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      console.log('New user profile created');
    } else {
      // Update last login
      await updateDoc(docRef, {
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.error('Error creating/updating user profile:', error);
  }
};

/**
 * Unenroll MFA factor (for testing/admin purposes)
 */
export const unenrollMFA = async (factorIndex: number = 0): Promise<void> => {
  const user = auth.currentUser;
  if (!user) throw new Error('No authenticated user');
  
  const factors = multiFactor(user).enrolledFactors;
  if (factors.length === 0) {
    throw new Error('No MFA factors enrolled');
  }
  
  await multiFactor(user).unenroll(factors[factorIndex]);
  
  // Update profile
  await saveUserProfile({ mfaEnabled: false });
};

// Export auth instance for advanced usage
export { auth, db, storage };
