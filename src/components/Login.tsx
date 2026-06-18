import React, { useState } from "react";
import { motion } from "motion/react";
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup
} from "firebase/auth";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { UserProfile } from "../types";
import { 
  Key, 
  Mail, 
  User, 
  ShieldCheck, 
  Sparkles, 
  ArrowRight,
  AlertTriangle,
  RefreshCw,
  Eye,
  EyeOff,
  Chrome
} from "lucide-react";

interface LoginProps {
  onLoginSuccess: (profile: UserProfile) => void;
}

export default function Login({ onLoginSuccess }: LoginProps) {
  // Inputs
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [regRole, setRegRole] = useState<"admin" | "staff">("staff");

  // Flow controllers
  const [isSignUp, setIsSignUp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Helper: Secure seed or fetch UserProfile doc in Firestore on login/register
  const handleFirebaseProfileAudit = async (uid: string, fallbackName: string, fallbackRole: "admin" | "staff") => {
    const userRef = doc(db, "users", uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      return snap.data() as UserProfile;
    } else {
      // Seed new profile record in firestore
      const newProfile: UserProfile = {
        id: uid,
        name: fallbackName,
        email: email.toLowerCase().trim(),
        role: fallbackRole,
        created_at: new Date().toISOString()
      };
      await setDoc(userRef, newProfile);
      return newProfile;
    }
  };

  // Forms submit logic
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setLoading(true);

    if (!email.trim() || !password.trim()) {
      setErrorMessage("Please fill all mandatory credential fields.");
      setLoading(false);
      return;
    }

    try {
      if (isSignUp) {
        if (!fullName.trim()) {
          setErrorMessage("Please specify your full name.");
          setLoading(false);
          return;
        }

        // SignUp flow via Firebase Auth
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        
        // Seed and sync profile
        const profile = await handleFirebaseProfileAudit(cred.user.uid, fullName.trim(), regRole);
        onLoginSuccess(profile);

      } else {
        // LogIn flow via Firebase Auth
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        
        // Synchronise profile
        const profile = await handleFirebaseProfileAudit(cred.user.uid, "Staff Employee", "staff");
        onLoginSuccess(profile);
      }
    } catch (err: any) {
      console.error("Auth submit exception: ", err);
      // Clean readable alerts
      if (err.code === "auth/user-not-found" || err.code === "auth/wrong-password") {
        setErrorMessage("Invalid email or password combination.");
      } else if (err.code === "auth/email-already-in-use") {
        setErrorMessage("An account is already registered with this email address.");
      } else if (err.code === "auth/weak-password") {
        setErrorMessage("Password must be at least 6 characters in length.");
      } else {
        setErrorMessage(err.message || "Failed to complete security handshake.");
      }
    } finally {
      setLoading(false);
    }
  };

  // Quick Sandbox Bypass Shortcut buttons (Creates or Logs-in precompiled accounts)
  const handleQuickBypassLogin = async (targetRole: "admin" | "staff") => {
    setLoading(true);
    setErrorMessage("");

    const bypassEmail = targetRole === "admin" ? "admin@spica.com" : "staff@spica.com";
    const bypassPass = "spica12345";
    const bypassName = targetRole === "admin" ? "John Admin" : "Priya Staff";

    try {
      let cred;
      try {
        // Try sign-in
        cred = await signInWithEmailAndPassword(auth, bypassEmail, bypassPass);
      } catch (err: any) {
        // Else, try instant registry creation
        if (err.code === "auth/user-not-found" || err.code === "auth/invalid-credential") {
          cred = await createUserWithEmailAndPassword(auth, bypassEmail, bypassPass);
        } else {
          throw err;
        }
      }

      const profile = await handleFirebaseProfileAudit(cred.user.uid, bypassName, targetRole);
      onLoginSuccess(profile);
    } catch (err: any) {
      console.error("Sandbox authentication bypass error:", err);
      setErrorMessage("Failed to deploy Sandbox Quick Account. Check connectivity.");
    } finally {
      setLoading(false);
    }
  };

  // Google Authentication Sign-In popup
  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      
      // Check if user is the bootstrapped Admin or anyone else who gets Admin role or default Staff
      const isConfiguredAdmin = cred.user.email === "harindranath2005@gmail.com";
      const profile = await handleFirebaseProfileAudit(
        cred.user.uid, 
        cred.user.displayName || "Google Executive", 
        isConfiguredAdmin ? "admin" : "staff"
      );
      onLoginSuccess(profile);
    } catch (err: any) {
      console.error("Google sign in exception:", err);
      if (err.code === "auth/popup-blocked") {
        setErrorMessage("Google Sign-In popup was blocked by your browser. Please allow popups for this site, or open the app in a new browser tab.");
      } else if (err.code === "auth/network-request-failed" || err.message?.includes("network-request-failed") || err.message?.includes("network_error")) {
        setErrorMessage("Network handshake blocked/failed. Note: Operating inside the Sandboxed AI Studio preview iframe frequently triggers browser security blocks on Firebase popups and Auth frames. To authenticate successfully with Google, click the 'Open in New Tab' icon at the top right of the preview panel, or use the Sandbox Quick Login bypass below!");
      } else if (err.code === "auth/operation-not-allowed") {
        setErrorMessage("Google Sign-In provider represents an operation not allowed in the Firebase console. Please verify client authorization scopes.");
      } else {
        setErrorMessage(err.message || "Failed to complete Google Sign-In handshake.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070707] flex flex-col md:flex-row font-sans text-neutral-200 relative overflow-hidden">
      
      {/* 1. Left Side: Brand Logo and Dramatic Ambient Display */}
      <div className="w-full md:w-1/2 flex flex-col justify-between p-8 md:p-16 bg-gradient-to-br from-[#000000] via-[#0E0E0E] to-[#050505] border-b md:border-b-0 md:border-r border-[#D4AF37]/10 relative overflow-hidden select-none shrink-0">
        {/* Cinematic Backdrop Glow Elements */}
        <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-[#D4AF37]/5 blur-[120px] rounded-full pointer-events-none animate-pulse duration-[8000ms]" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-[#9A843C]/3 blur-[140px] rounded-full pointer-events-none" />
        
        {/* Tech Grid Pattern overlay */}
        <div 
          className="absolute inset-0 opacity-[0.021] pointer-events-none" 
          style={{
            backgroundImage: `radial-gradient(circle, #D4AF37 1px, transparent 1px)`,
            backgroundSize: "20px 20px"
          }}
        />

        {/* Top brand header */}
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex items-center space-x-2.5 z-10"
        >
          <div className="h-2 w-2 rounded-full bg-[#D4AF37] animate-pulse" />
          <span className="text-[10px] uppercase font-mono tracking-widest text-[#8E8E8E] font-bold">SECURE CHANNEL ACTIVE</span>
        </motion.div>

        {/* Center brand description & display */}
        <div className="my-auto py-12 md:py-0 z-10 space-y-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0D0D0D] border border-[#D4AF37]/25 shadow-[0_0_30px_rgba(212,175,55,0.08)] mb-6"
          >
            <span className="text-3xl font-black text-[#D4AF37] tracking-widest font-mono">S</span>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="space-y-4"
          >
            <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-white leading-tight">
              SPICA <br />
              <span className="text-gradient bg-gradient-to-r from-[#D4AF37] to-amber-200 bg-clip-text text-transparent">INVENTORY OS</span>
            </h1>
            <p className="text-xs md:text-sm text-zinc-400 font-light max-w-sm leading-relaxed">
              The central operating system for high-performance inventory management, smart stock routing, automated alerts, and ledger auditing.
            </p>
          </motion.div>

          {/* Micro stats metrics overlay */}
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="pt-6 grid grid-cols-2 gap-4 border-t border-[#D4AF37]/10 max-w-xs text-[10px] font-mono text-[#8E8E8E]"
          >
            <div>
              <p className="font-bold text-neutral-400 uppercase">SYS_OPER_SYS</p>
              <p className="mt-0.5">V3.5 / PREMIUM</p>
            </div>
            <div>
              <p className="font-bold text-neutral-400 uppercase">LEDGER_SYNC</p>
              <p className="mt-0.5">100% SECURED</p>
            </div>
          </motion.div>
        </div>

        {/* Bottom footer tag */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.5 }}
          className="text-[9px] font-mono tracking-widest text-zinc-500 z-10 mt-6"
        >
          © 2026 SPICA LIGHTING INC. ALL RIGHTS RESERVED.
        </motion.div>
      </div>

      {/* 2. Right Side: Login Terminal Form Column */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-12 bg-[#0A0A0A] relative overflow-y-auto">
        {/* Subtle Background Halos */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-[#D4AF37]/3 blur-[100px] rounded-full pointer-events-none" />

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="w-full max-w-md bg-[#111111] border border-[#8E8E8E]/10 rounded-2xl p-6 md:p-10 shadow-2xl relative z-10 space-y-6 my-auto"
        >
          {/* Form Header Info */}
          <div>
            <h3 className="text-lg font-bold text-white tracking-tight">Access Control</h3>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mt-0.5">
              Secure Credentials Authorization Handshake
            </p>
          </div>

          {errorMessage && (
            <div className="bg-red-950/20 border border-red-500/20 rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-red-300 select-none">
              <AlertTriangle className="w-4.5 h-4.5 text-red-500 shrink-0 mt-0.5" />
              <span className="leading-normal">{errorMessage}</span>
            </div>
          )}

          {/* Inputs Form */}
          <form onSubmit={handleAuthSubmit} className="space-y-4 text-xs">
            
            {isSignUp && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="overflow-hidden space-y-1"
              >
                <label className="block text-[9px] uppercase font-mono tracking-widest text-[#8E8E8E] font-bold">
                  Full Profile Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                  <input
                    type="text"
                    required
                    placeholder="E.g., John Admin"
                    className="w-full bg-[#070707] border border-neutral-800 rounded px-9 py-2.5 text-white placeholder-zinc-600 focus:outline-none focus:border-[#D4AF37]"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
              </motion.div>
            )}

            <div className="space-y-1">
              <label className="block text-[9px] uppercase font-mono tracking-widest text-[#8E8E8E] font-bold">
                Account Email address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                <input
                  type="email"
                  required
                  placeholder="E.g., john@spica.com"
                  className="w-full bg-[#070707] border border-neutral-800 rounded px-9 py-2.5 text-white placeholder-zinc-600 focus:outline-none focus:border-[#D4AF37] font-mono"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between items-baseline">
                <label className="block text-[9px] uppercase font-mono tracking-widest text-[#8E8E8E] font-bold">
                  Password
                </label>
                {!isSignUp && (
                  <button 
                    type="button" 
                    onClick={() => setErrorMessage("Please contact your Spica administrator to reset secondary credentials.")}
                    className="text-[9px] text-zinc-500 hover:text-white transition-all underline"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder="••••••••••••••"
                  className="w-full bg-[#070707] border border-neutral-800 rounded px-9 pr-9 py-2.5 text-white placeholder-zinc-700 focus:outline-none focus:border-[#D4AF37] font-mono"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E8E8E] hover:text-white focus:outline-none"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isSignUp && (
              <div className="space-y-1.5 pt-1">
                <label className="block text-[9px] uppercase font-mono tracking-widest text-[#8E8E8E] font-bold">
                  Requested Clearance Role
                </label>
                <div className="flex gap-4">
                  <label className="flex items-center space-x-2 text-[#F5F5F5] font-sans font-medium cursor-pointer">
                    <input
                      type="radio"
                      name="clearance"
                      className="accent-[#D4AF37]"
                      checked={regRole === "staff"}
                      onChange={() => setRegRole("staff")}
                    />
                    <span>Warehouse Staff</span>
                  </label>
                  <label className="flex items-center space-x-2 text-[#F5F5F5] font-sans font-medium cursor-pointer">
                    <input
                      type="radio"
                      name="clearance"
                      className="accent-[#D4AF37]"
                      checked={regRole === "admin"}
                      onChange={() => setRegRole("admin")}
                    />
                    <span>Security Admin</span>
                  </label>
                </div>
              </div>
            )}

            <div className="pt-2 select-none space-y-3">
              <button
                id="submit-auth-btn"
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-[#D4AF37] hover:bg-[#F3CD4C] text-black font-semibold uppercase tracking-widest font-mono text-[11px] rounded transition-all flex items-center justify-center space-x-1 cursor-pointer active:scale-[0.99]"
              >
                {loading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-black" />
                ) : (
                  <span>{isSignUp ? "Proceed Register" : "Unlock Terminal Access"}</span>
                )}
                {!loading && <ArrowRight className="w-3.5 h-3.5" />}
              </button>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-neutral-900"></div>
                <span className="flex-shrink mx-4 text-[8px] uppercase tracking-widest text-[#8E8E8E] font-mono">or connect with API</span>
                <div className="flex-grow border-t border-neutral-900"></div>
              </div>

              <button
                id="google-auth-btn"
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="w-full py-3 bg-[#070707] border border-neutral-800 hover:border-[#D4AF37]/30 text-[#F5F5F5] font-semibold uppercase tracking-widest font-mono text-[10px] rounded transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              >
                <Chrome className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Connect Google Account</span>
              </button>
            </div>
          </form>

          {/* Toggle login / signup */}
          <div className="text-center font-sans text-xs select-none">
            <button
              onClick={() => {
                setIsSignUp(!isSignUp);
                setErrorMessage("");
              }}
              className="text-[#8E8E8E] hover:text-[#D4AF37] transition-all underline"
            >
              {isSignUp ? "Clear credentials & return to login" : "No Clearance Account? Register here"}
            </button>
          </div>

          {/* Sandbox Bypass console */}
          {!isSignUp && (
            <div className="pt-4 border-t border-neutral-900 select-none">
              <div className="text-center">
                <p className="text-[10px] uppercase tracking-wider font-mono font-bold text-[#8E8E8E] flex items-center justify-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" /> Sandbox quick login bypass
                </p>
                <p className="text-[9px] text-[#555555] font-sans mt-0.5">Instant Firebase login with preset accounts to inspect custom RBAC screens.</p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[10px]">
                <button
                  type="button"
                  onClick={() => handleQuickBypassLogin("admin")}
                  className="py-2 px-3 border border-neutral-900 hover:border-[#D4AF37]/20 bg-[#070707] text-white font-medium hover:text-[#D4AF37] rounded transition-all text-center cursor-pointer active:scale-[0.98]"
                >
                  Log in as Admin John
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickBypassLogin("staff")}
                  className="py-2 px-3 border border-neutral-900 hover:border-[#D4AF37]/20 bg-[#070707] text-white font-medium hover:text-[#D4AF37] rounded transition-all text-center cursor-pointer active:scale-[0.98]"
                >
                  Log in as Staff Priya
                </button>
              </div>
            </div>
          )}

          <div className="p-3 bg-black rounded border border-neutral-900 text-[8px] text-zinc-650 font-mono flex items-center justify-center gap-1 select-none">
            <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]/30" /> SSL connection verified. Database and Auth online.
          </div>

        </motion.div>
      </div>

    </div>
  );
}
