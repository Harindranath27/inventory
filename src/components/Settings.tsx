import React, { useState, useEffect } from "react";
import { doc, getDoc, setDoc, updateDoc, collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { UserProfile, SystemSettings } from "../types";
import { 
  Settings as SettingsIcon, 
  User, 
  ShieldCheck, 
  Layers, 
  Bell, 
  Save, 
  CheckCircle2, 
  AlertTriangle,
  Users,
  Key,
  ShieldAlert,
  Sliders,
  UserCheck
} from "lucide-react";

interface SettingsProps {
  user: UserProfile | null;
  onRefreshUser: () => void;
}

export default function Settings({ user, onRefreshUser }: SettingsProps) {
  const isAdmin = user?.role === "admin";

  // System Settings state
  const [globalThreshold, setGlobalThreshold] = useState<number>(5);
  const [notifyOnLow, setNotifyOnLow] = useState(true);
  const [notifyOnNull, setNotifyOnNull] = useState(true);

  // Accounts state (Admin only details)
  const [systemUsers, setSystemUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Status logs
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Fetch current Settings and global Users from database on boot
  useEffect(() => {
    const fetchGlobalSettingsAndUsers = async () => {
      try {
        // 1. Fetch system custom settings (doc settings/global)
        const setSnap = await getDoc(doc(db, "settings", "global"));
        if (setSnap.exists()) {
          const s = setSnap.data() as SystemSettings;
          setGlobalThreshold(s.default_low_stock_threshold);
          setNotifyOnLow(s.enable_low_stock_notifications);
          setNotifyOnNull(s.enable_out_of_stock_notifications);
        }

        // 2. If Admin, fetch all users registered in the database for management
        if (isAdmin) {
          setLoadingUsers(true);
          const uSnap = await getDocs(collection(db, "users"));
          const list = uSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }) as UserProfile);
          setSystemUsers(list);
        }
      } catch (err) {
        console.error("Settings load issue:", err);
      } finally {
        setLoadingUsers(false);
      }
    };

    fetchGlobalSettingsAndUsers();
  }, [isAdmin]);

  // Promote / Demote Role immediately (Admin action)
  const handleToggleUserRole = async (targetUser: UserProfile) => {
    if (!isAdmin) return;
    if (targetUser.id === user?.id) {
      setErrorMsg("Cannot alter or restrict your own current active roles.");
      return;
    }

    try {
      setSuccessMsg("");
      setErrorMsg("");
      const newRole = targetUser.role === "admin" ? "staff" : "admin";
      await updateDoc(doc(db, "users", targetUser.id), { role: newRole });
      
      // Update local state
      setSystemUsers((prev) => 
        prev.map((u) => u.id === targetUser.id ? { ...u, role: newRole } : u)
      );
      setSuccessMsg(`Successfully toggled ${targetUser.name}'s role to ${newRole.toUpperCase()}.`);
    } catch (err) {
      console.error("Role toggle failure:", err);
      setErrorMsg("Failed to update security credentials.");
    }
  };

  // Save strategic threshold configuration values
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg("");
    setErrorMsg("");
    setIsSaving(true);

    try {
      const payload: SystemSettings = {
        default_low_stock_threshold: globalThreshold,
        enable_low_stock_notifications: notifyOnLow,
        enable_out_of_stock_notifications: notifyOnNull,
        last_updated_by: user?.name || "Admin",
        updated_at: new Date().toISOString()
      };

      await setDoc(doc(db, "settings", "global"), payload);
      setSuccessMsg("System configuration values committed to Cloud Firestore successfully.");
    } catch (err) {
      console.error("Settings save error:", err);
      setErrorMsg("Failed to write global configurations.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-white font-sans pb-12">
      
      {/* Header action panel */}
      <div className="bg-[#131313] p-6 rounded-xl border border-zinc-900 shadow select-none flex items-center space-x-2.5">
        <SettingsIcon className="w-6 h-6 text-[#D4AF37]" />
        <div>
          <h1 className="text-xl font-bold text-white font-sans">System & Safety Configuration</h1>
          <p className="text-xs text-[#8E8E8E] font-mono mt-0.5">
            Optimize strategic alert criteria, buffer margins, and user authorization logs.
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="bg-emerald-950/45 border border-emerald-500/50 rounded-xl p-4 flex items-start gap-3 text-sm text-emerald-200 select-none">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-950/45 border border-red-500/50 rounded-xl p-4 flex items-start gap-3 text-sm text-red-200 select-none">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Settings Left Column (Form Options - Span 2) */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-[#121212] border border-zinc-909 rounded-xl p-6 shadow-lg">
            <div className="flex items-center space-x-2 border-b border-zinc-800 pb-3 mb-5 select-none">
              <Sliders className="w-4.5 h-4.5 text-[#D4AF37]" />
              <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Buffer & Stock Settings</h3>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-5 text-xs text-zinc-300">
              <div className="space-y-2">
                <label className="block text-[11px] uppercase font-mono tracking-wider font-bold text-[#8E8E8E]">
                  Default Global Reorder Threshold Alert Limit
                </label>
                <div className="flex gap-3">
                  <input
                    type="number"
                    min="1"
                    disabled={!isAdmin}
                    className="w-32 bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs font-mono font-bold text-white focus:outline-none focus:border-[#D4AF37] disabled:opacity-40"
                    value={globalThreshold}
                    onChange={(e) => setGlobalThreshold(Math.max(1, parseInt(e.target.value) || 0))}
                  />
                  <div className="text-[10px] text-zinc-500 font-sans leading-relaxed self-center">
                    Units limit beneath which lighting elements trigger low-supply alert feeds globally.
                  </div>
                </div>
              </div>

              {/* Notification Toggles */}
              <div className="space-y-4 pt-4 border-t border-zinc-900 select-none">
                <label className="block text-[11px] uppercase font-mono tracking-wider font-bold text-[#8E8E8E] mb-3">
                  System Notification Feeds
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    className="mt-0.5 border-zinc-800 bg-zinc-900 checked:bg-[#D4AF37] h-4 w-4 rounded"
                    checked={notifyOnLow}
                    onChange={(e) => setNotifyOnLow(e.target.checked)}
                  />
                  <div>
                    <span className="font-semibold text-white block">Broadcast low stock notifications</span>
                    <span className="text-[10px] text-zinc-500 leading-normal block mt-0.5">Post an instant alert thread inside top system notification tray when items fall under threshold.</span>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    className="mt-0.5 border-zinc-800 bg-zinc-900 checked:bg-[#D4AF37] h-4 w-4 rounded"
                    checked={notifyOnNull}
                    onChange={(e) => setNotifyOnNull(e.target.checked)}
                  />
                  <div>
                    <span className="font-semibold text-white block">Broadcast out of stock (Null Quantity) alerts</span>
                    <span className="text-[10px] text-zinc-500 leading-normal block mt-0.5">Flag urgent red alert warnings to all personnel when unique SKUs sit completely vacant.</span>
                  </div>
                </label>
              </div>

              {isAdmin && (
                <div className="pt-5 border-t border-zinc-900 select-none">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2.5 bg-[#D4AF37] hover:bg-yellow-500 text-black font-bold text-xs rounded-lg transition-all flex items-center space-x-1.5 shadow-md"
                  >
                    <Save className="w-4 h-4 text-black" />
                    <span>{isSaving ? "Saving..." : "Commit Global Rules"}</span>
                  </button>
                </div>
              )}
            </form>
          </div>

          {/* Admin User Accounts Control Console Table */}
          {isAdmin && (
            <div className="bg-[#121212] border border-zinc-900 rounded-xl p-6 shadow-lg select-none">
              <div className="flex items-center space-x-2 border-b border-zinc-800 pb-3 mb-5">
                <Users className="w-4.5 h-4.5 text-[#D4AF37]" />
                <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Operations Staff Directory ({systemUsers.length})</h3>
              </div>

              {loadingUsers ? (
                <div className="py-12 text-center text-zinc-500 font-mono text-xs animate-pulse">
                  Querying database profiles...
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse font-sans">
                    <thead>
                      <tr className="bg-zinc-950 text-zinc-400 font-mono uppercase tracking-wider text-[9px] border-b border-zinc-900">
                        <th className="p-3">User name</th>
                        <th className="p-3">Contact Email</th>
                        <th className="p-3 text-center">Assigned Role</th>
                        <th className="p-3 text-right">Adjustment Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-950 text-xs">
                      {systemUsers.map((u) => {
                        const isSelf = u.id === user?.id;
                        return (
                          <tr key={u.id} className="hover:bg-zinc-900/30">
                            <td className="p-3 font-semibold text-white flex items-center gap-1.5">
                              {u.name} {isSelf && <span className="text-[9px] font-mono font-bold bg-[#D4AF37]/10 text-[#D4AF37] px-1 rounded">SELF</span>}
                            </td>
                            <td className="p-3 text-zinc-400 font-mono">{u.email}</td>
                            <td className="p-3 text-center uppercase font-mono text-[10px]">
                              <span className={`inline-block px-2 py-0.5 rounded font-bold border ${
                                u.role === "admin" 
                                  ? "bg-amber-950/40 text-[#D4AF37] border-[#D4AF37]/20" 
                                  : "bg-zinc-950 text-zinc-400 border-zinc-800"
                              }`}>
                                {u.role}
                              </span>
                            </td>
                            <td className="p-3 text-right">
                              <button
                                disabled={isSelf}
                                onClick={() => handleToggleUserRole(u)}
                                className="px-2.5 py-1 rounded bg-zinc-950 border border-zinc-800 hover:border-zinc-700 hover:bg-zinc-900 text-[10px] font-mono text-[#D4AF37] font-bold transition-all disabled:opacity-40"
                              >
                                Toggle Role
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* User Context Right Panel Information (Span 1) */}
        <div className="space-y-6">
          <div className="bg-[#121212] border border-zinc-900 rounded-xl p-6 shadow-lg select-none">
            <div className="flex items-center space-x-2 border-b border-zinc-800 pb-3 mb-5">
              <UserCheck className="w-4.5 h-4.5 text-[#D4AF37]" />
              <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Authorized Profile</h3>
            </div>

            <div className="space-y-4">
              <div className="flex items-center space-x-3.5 pb-4 border-b border-zinc-900">
                <div className="h-12 w-12 rounded-full border border-[#D4AF37] flex items-center justify-center bg-zinc-950 text-[#D4AF37] font-bold font-sans text-lg shadow-[0_0_15px_rgba(212,175,55,0.15)]">
                  {user?.name?.slice(0, 2).toUpperCase() || "SP"}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white tracking-tight">{user?.name}</h4>
                  <p className="text-[10px] text-[#8E8E8E] font-mono mt-0.5 uppercase tracking-wide font-bold flex items-center gap-1">
                    <Key className="w-3 h-3 text-[#D4AF37]" /> {user?.role || "Staff User"} Auth
                  </p>
                </div>
              </div>

              <div className="space-y-3.5 text-xs">
                <div>
                  <span className="text-[10px] text-[#8E8E8E] uppercase font-mono tracking-wider block">Local Node ID IP</span>
                  <span className="font-mono text-zinc-300 block mt-1">spica-client-{user?.id?.slice(0, 8)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#8E8E8E] uppercase font-mono tracking-wider block">Session Authority level</span>
                  <p className="text-zinc-300 leading-normal mt-1 leading-relaxed">
                    {isAdmin 
                      ? "Full Read and Write authority over Spica Lighting's Cloud master ledger tables, suppliers files, import conduits, strategic threshold indices and system configurations." 
                      : "Standard Read authority across catalogue tables, and designated stock ledger updates (Receive/Dispatch). No financial evaluations or strategic assets deletions are authorized."
                    }
                  </p>
                </div>
              </div>
            </div>
          </div>
          
          <div className="p-4 bg-zinc-900/40 rounded-xl border border-zinc-910 text-[10px] text-zinc-500 font-mono flex items-center gap-1.5 select-none text-center justify-center">
            <ShieldCheck className="w-4 h-4 text-[#D4AF37]" /> Secure SSL Terminal encrypted via Spica OS.
          </div>
        </div>

      </div>
    </div>
  );
}
