// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import { useEffect, useState } from "react";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import { auth, saveUserProfile, getUserProfile } from "./firebase";
import { AuthContext } from "./authContextCore";

function inferRoleFromEmail(email = "") {
  const e = String(email || "").toLowerCase();
  if (e.includes("frontoffice") || e.includes("front_office")) return "front_office";
  if (e.startsWith("md@") || e.includes("senior")) return "md";
  if (e.includes("doctor") || e.startsWith("dr.")) return "doctor";
  return "front_office";
}

async function ensureProfile(firebaseUser) {
  const existing = await getUserProfile(firebaseUser.uid);
  if (existing) return existing;

  // Bootstrap missing profile for already-created Firebase Auth users.
  const fallback = {
    name: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "User",
    role: inferRoleFromEmail(firebaseUser.email),
    clinicName: "SIGNN Clinic",
    email: firebaseUser.email || "",
    createdAt: new Date().toISOString(),
  };
  await saveUserProfile(firebaseUser.uid, fallback);
  return fallback;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);       // Firebase user
  const [profile, setProfile] = useState(null); // Firestore profile (role, name, etc.)
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          const p = await ensureProfile(firebaseUser);
          setUser(firebaseUser);
          setProfile(p);
        } else {
          setUser(null);
          setProfile(null);
        }
      } catch (err) {
        console.error("Auth bootstrap failed:", err);
        setUser(firebaseUser || null);
        setProfile(null);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  async function login(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    let p;
    try {
      p = await ensureProfile(cred.user);
    } catch (err) {
      throw new Error("Signed in, but backend profile API failed. Check FastAPI server and VITE_API_BASE_URL.");
    }
    setProfile(p);
    return p;
  }

  async function register(email, password, profileData) {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    try {
      await saveUserProfile(cred.user.uid, profileData);
    } catch (err) {
      throw new Error("Account created, but backend profile save failed. Check FastAPI server and VITE_API_BASE_URL.");
    }
    setProfile(profileData);
    return profileData;
  }

  async function logout() {
    await signOut(auth);
    setUser(null);
    setProfile(null);
  }

  return (
    <AuthContext.Provider value={{ user, profile, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}


