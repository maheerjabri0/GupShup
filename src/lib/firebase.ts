import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const signInWithGooglePopup = () => signInWithPopup(auth, googleAuthProvider);
export const registerWithFirebaseEmail = (email: string, password: string) =>
  createUserWithEmailAndPassword(auth, email, password);
export const signInWithFirebaseEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);
export const sendFirebaseVerification = () => {
  if (!auth.currentUser) throw new Error('Not signed in.');
  return sendEmailVerification(auth.currentUser);
};
export const sendFirebasePasswordReset = (email: string) =>
  sendPasswordResetEmail(auth, email);
export const updateFirebaseDisplayName = (displayName: string) => {
  if (!auth.currentUser) return Promise.resolve();
  return updateProfile(auth.currentUser, { displayName });
};
export const signOutFirebase = () => signOut(auth);
