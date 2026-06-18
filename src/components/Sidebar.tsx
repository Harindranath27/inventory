import React from "react";
import { motion } from "motion/react";
import { UserProfile } from "../types";
import {
  LayoutDashboard,
  Package,
  FileText,
  Truck,
  History,
  AlertTriangle,
  BarChart3,
  FileUp,
  Settings,
  LogOut,
  User,
  Zap,
} from "lucide-react";

interface SidebarProps {
  currentTab: string;
  setTab: (tab: string) => void;
  user: UserProfile | null;
  onLogout: () => void;
}

export default function Sidebar({ currentTab, setTab, user, onLogout }: SidebarProps) {
  const isAdmin = user?.role === "admin";

  const navigationItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, roleRestricted: false },
    { id: "products", label: "Products", icon: Package, roleRestricted: false },
    { id: "project-quotations", label: "Project Quotations", icon: FileText, roleRestricted: false },
    { id: "low-stock", label: "Low Stock", icon: AlertTriangle, roleRestricted: false },
    { id: "logs", label: "Stock Logs", icon: History, roleRestricted: false },
    { id: "suppliers", label: "Suppliers", icon: Truck, roleRestricted: true },
    { id: "reports", label: "BI Reports", icon: BarChart3, roleRestricted: true },
    { id: "import", label: "CSV Import", icon: FileUp, roleRestricted: true },
    { id: "settings", label: "Settings", icon: Settings, roleRestricted: true },
  ];

  return (
    <aside className="w-64 bg-[#161616] border-r border-[#D4AF37]/20 flex flex-col h-screen fixed left-0 top-0 text-[#F5F5F5] z-40 select-none">
      {/* Brand Header */}
      <div className="p-6 border-b border-[#D4AF37]/10 flex items-center gap-3">
        <div className="w-8 h-8 bg-[#D4AF37] rounded flex items-center justify-center shrink-0">
          <div className="w-4 h-4 bg-black rotate-45"></div>
        </div>
        <div>
          <span className="font-bold text-lg tracking-tighter block leading-none">
            SPICA <span className="text-[#D4AF37]">LIGHTING</span>
          </span>
          <p className="text-[9px] uppercase tracking-widest text-[#8E8E8E] font-mono leading-none mt-1">
            OS TERMINAL v2.0
          </p>
        </div>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto scrollbar-thin">
        {navigationItems.map((item) => {
          if (item.roleRestricted && !isAdmin) return null;
          const Icon = item.icon;
          const isActive = currentTab === item.id || (item.id === "products" && currentTab.startsWith("products/"));

          return (
            <button
              id={`sidebar-tab-${item.id}`}
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-xs font-semibold uppercase tracking-wider font-mono transition-colors duration-200 focus:outline-none relative ${
                isActive
                  ? "text-[#D4AF37]"
                  : "text-[#8E8E8E] hover:text-[#F5F5F5] hover:bg-neutral-800/10"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="activeTabGlow"
                  className="absolute inset-0 bg-[#D4AF37]/10 border border-[#D4AF37]/20 rounded-lg shadow-[inset_0_0_12px_rgba(212,175,55,0.08),0_0_8px_rgba(212,175,55,0.02)] pointer-events-none"
                  transition={{ type: "spring", stiffness: 350, damping: 28 }}
                />
              )}
              
              <motion.div
                whileHover={{ rotate: isActive ? 0 : 5, scale: isActive ? 1 : 1.1 }}
                className="shrink-0 relative z-10"
              >
                <Icon className={`w-4 h-4 ${isActive ? "text-[#D4AF37]" : "text-[#8E8E8E]"}`} />
              </motion.div>
              
              <span className="relative z-10 truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* User Session Footer */}
      {user && (
        <div className="p-4 border-t border-[#D4AF37]/10 bg-[#0D0D0D]">
          <div className="flex items-center gap-3 bg-[#161616] p-3 rounded-lg border border-neutral-800/40 mb-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#D4AF37] to-[#F5F5F5] flex-shrink-0 flex items-center justify-center font-bold text-black text-sm shadow">
              {user.name?.slice(0, 2).toUpperCase() || "SP"}
            </div>
            <div className="overflow-hidden flex-1">
              <p className="text-sm font-bold text-[#F5F5F5] truncate leading-tight">
                {user.name}
              </p>
              <span className="text-[9px] uppercase tracking-wider font-mono font-bold text-[#8E8E8E] leading-tight block">
                {user.role === "admin" ? "System Administrator" : "Warehouse Staff"}
              </span>
            </div>
          </div>
          <button
            id="sidebar-logout-btn"
            onClick={onLogout}
            className="w-full flex items-center justify-center space-x-2 px-3 py-2 text-xs bg-[#161616] border border-[#D4AF37]/20 hover:border-[#D4AF37]/45 text-red-400 hover:text-red-300 hover:bg-red-950/20 rounded-lg transition-colors font-mono font-medium uppercase"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Terminate Session</span>
          </button>
        </div>
      )}
    </aside>
  );
}
