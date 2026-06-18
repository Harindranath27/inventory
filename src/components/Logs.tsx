import React, { useState, useEffect, useMemo } from "react";
import { collection, getDocs, query, orderBy, limit } from "firebase/firestore";
import { db } from "../firebase";
import { StockMovement, UserProfile } from "../types";
import { 
  History, 
  Calendar, 
  User, 
  Search, 
  Download, 
  ChevronLeft, 
  ChevronRight, 
  RefreshCw,
  Plus,
  Minus,
  AlertTriangle
} from "lucide-react";

interface LogsProps {
  user: UserProfile | null;
}

export default function Logs({ user }: LogsProps) {
  const isAdmin = user?.role === "admin";
  const [logs, setLogs] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filter params
  const [dateRange, setDateRange] = useState<"all" | "today" | "7d" | "30d" | "custom">("all");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [selectedUser, setSelectedUser] = useState("");
  const [searchProduct, setSearchProduct] = useState("");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 50;

  // Aggregate user lists for filtering
  const [usersList, setUsersList] = useState<string[]>([]);

  // Initial Load of all log entries
  useEffect(() => {
    const fetchLogs = async () => {
      setLoading(true);
      setError("");
      try {
        const snap = await getDocs(query(collection(db, "stock_movements"), orderBy("created_at", "desc")));
        const parsed = snap.docs.map(doc => doc.data() as StockMovement);
        setLogs(parsed);

        // Calculate unique users list for filter
        const uniqueUsers = Array.from(new Set(parsed.map(l => l.user_name))).sort();
        setUsersList(uniqueUsers);
      } catch (err) {
        console.error("Logs load error:", err);
        setError("Failed to fetch stock movement log entries.");
      } finally {
        setLoading(false);
      }
    };
    fetchLogs();
  }, [currentPage]);

  // Handle client-side composite filtering of logs for immediate responses
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      // 1. User Filter
      if (selectedUser && log.user_name !== selectedUser) return false;

      // 2. Product Search
      if (searchProduct.trim()) {
        const term = searchProduct.toLowerCase();
        const matchesType = log.product_name.toLowerCase().includes(term) || log.sku.toLowerCase().includes(term);
        if (!matchesType) return false;
      }

      // 3. Date Filtering
      const logTime = new Date(log.created_at).getTime();
      const now = Date.now();

      if (dateRange === "today") {
        const startOfToday = new Date().setHours(0,0,0,0);
        if (logTime < startOfToday) return false;
      } else if (dateRange === "7d") {
        const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
        if (logTime < sevenDaysAgo) return false;
      } else if (dateRange === "30d") {
        const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
        if (logTime < thirtyDaysAgo) return false;
      } else if (dateRange === "custom") {
        if (customStart) {
          const startLimit = new Date(customStart).getTime();
          if (logTime < startLimit) return false;
        }
        if (customEnd) {
          const endLimit = new Date(customEnd).setHours(23, 59, 59, 999);
          if (logTime > endLimit) return false;
        }
      }

      return true;
    });
  }, [logs, selectedUser, searchProduct, dateRange, customStart, customEnd]);

  // Paginate list
  const paginatedLogs = useMemo(() => {
    const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredLogs.slice(startIdx, startIdx + ITEMS_PER_PAGE);
  }, [filteredLogs, currentPage]);

  const hasMore = filteredLogs.length > currentPage * ITEMS_PER_PAGE;

  // Export Filtered logs as CSV
  const handleExportCSV = () => {
    if (!isAdmin) return;
    try {
      const headers = ["User", "User Role", "Product Name", "SKU", "Action", "Delta Quantity", "Previous Quantity", "New Quantity", "Reason", "Timestamp"];
      const rows = filteredLogs.map((log) => [
        log.user_name,
        log.user_role || "Staff",
        log.product_name,
        log.sku,
        log.movement_type.toUpperCase(),
        log.quantity,
        log.previous_quantity,
        log.new_quantity,
        log.reason,
        log.created_at,
      ]);

      let csvContent = "data:text/csv;charset=utf-8," 
        + [headers.join(","), ...rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))].join("\n");
      
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `Spica_Stock_Movement_Logs_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Export logs error:", err);
      setError("Failed to compile logs CSV.");
    }
  };

  return (
    <div className="space-y-6 text-white font-sans pb-12">
      
      {/* Header action panel */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-[#131313] p-6 rounded-xl border border-zinc-900 shadow select-none">
        <div>
          <h1 className="text-xl font-bold text-white font-sans flex items-center gap-2">
            <History className="w-5 h-5 text-[#D4AF37]" /> Stock Operations Logs
          </h1>
          <p className="text-xs text-[#8E8E8E] font-mono mt-0.5">
            Immutable trace log audit of all physical stock adjustments.
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={handleExportCSV}
            className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-805 text-xs text-[#D4AF37] font-semibold rounded-lg transition-all flex items-center space-x-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Generate PDF/CSV Export</span>
          </button>
        )}
      </div>

      {/* Advanced Filter Configuration */}
      <div className="bg-[#121212] border border-zinc-900 rounded-xl p-4 gap-4 grid grid-cols-1 md:grid-cols-12 items-center">
        
        {/* Date Filters buttons */}
        <div className="md:col-span-4 space-y-1.5">
          <label className="block text-[10px] uppercase font-mono tracking-wider font-bold text-[#8E8E8E]">Date Boundary</label>
          <div className="flex gap-1.5 flex-wrap">
            {["all", "today", "7d", "30d", "custom"].map((range) => (
              <button
                key={range}
                onClick={() => {
                  setDateRange(range as any);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 text-[10px] font-mono font-bold uppercase rounded border transition-all ${
                  dateRange === range
                    ? "bg-[#D4AF37] border-[#D4AF37] text-black"
                    : "bg-zinc-950 border-zinc-850 hover:border-zinc-700 text-[#8E8E8E]"
                }`}
              >
                {range}
              </button>
            ))}
          </div>
        </div>

        {/* User filter */}
        <div className="md:col-span-3 space-y-1.5">
          <label className="block text-[10px] uppercase font-mono tracking-wider font-bold text-[#8E8E8E]">Actor Personnel</label>
          <select
            className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-[#D4AF37]"
            value={selectedUser}
            onChange={(e) => {
              setSelectedUser(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="">-- All Staff --</option>
            {usersList.map((uname) => (
              <option key={uname} value={uname}>{uname}</option>
            ))}
          </select>
        </div>

        {/* Product SKU/Name text filter */}
        <div className="md:col-span-5 space-y-1.5">
          <label className="block text-[10px] uppercase font-mono tracking-wider font-bold text-[#8E8E8E]">Search by Fixture / SKU</label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="E.g., Pendant, Philips, SKU..."
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-8 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#D4AF37]"
              value={searchProduct}
              onChange={(e) => {
                setSearchProduct(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>
        </div>

        {/* Custom date range inputs */}
        {dateRange === "custom" && (
          <div className="md:col-span-12 grid grid-cols-2 gap-3 pt-3 border-t border-zinc-910">
            <div>
              <label className="block text-[9px] uppercase font-mono tracking-wider text-[#8E8E8E] mb-1">Start Date</label>
              <input
                type="date"
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-[#D4AF37]"
                value={customStart}
                onChange={(e) => {
                  setCustomStart(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>
            <div>
              <label className="block text-[9px] uppercase font-mono tracking-wider text-[#8E8E8E] mb-1">End Date</label>
              <input
                type="date"
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-[#D4AF37]"
                value={customEnd}
                onChange={(e) => {
                  setCustomEnd(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="bg-red-950/45 border border-red-500/50 rounded-lg p-4 text-xs text-red-200">
          <span>{error}</span>
        </div>
      )}

      {/* Primary logs table ledger */}
      <div className="bg-[#121212] border border-zinc-900 rounded-xl overflow-hidden shadow-lg select-none">
        {loading ? (
          <div className="py-24 text-center text-zinc-500 font-mono text-xs animate-pulse">
            Reconciling logs registry...
          </div>
        ) : paginatedLogs.length === 0 ? (
          <div className="py-24 text-center text-zinc-500 font-mono text-xs">
            No stock movements registered for current filter filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#1B1B1B] text-zinc-400 font-mono uppercase tracking-wider border-b border-zinc-800">
                  <th className="p-4 font-semibold text-[10px]">Timestamp</th>
                  <th className="p-4 font-semibold text-[10px]">Actor User</th>
                  <th className="p-4 font-semibold text-[10px]">Product / SKU</th>
                  <th className="p-4 font-semibold text-[10px] text-center">Operation</th>
                  <th className="p-4 font-semibold text-[10px] text-center">Adjustment</th>
                  <th className="p-4 font-semibold text-[10px] text-center">Trace</th>
                  <th className="p-4 font-semibold text-[10px]">Justification / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900 font-sans">
                {paginatedLogs.map((log) => {
                  const isAdd = log.movement_type === "add" || log.movement_type === "import";
                  const isRemove = log.movement_type === "remove";

                  let rowBg = "hover:bg-[#151515] border-b border-zinc-900";
                  let actionBadge = "bg-amber-950/40 text-[#D4AF37] border-amber-500/20";
                  let diffColor = "text-[#D4AF37]";

                  if (isAdd) {
                    rowBg = "bg-emerald-950/5 hover:bg-emerald-950/10 border-b border-emerald-500/10";
                    actionBadge = "bg-emerald-950/30 text-emerald-400 border-emerald-500/20";
                    diffColor = "text-emerald-400";
                  } else if (isRemove) {
                    rowBg = "bg-red-950/5 hover:bg-red-950/10 border-b border-red-500/10";
                    actionBadge = "bg-red-950/30 text-red-400 border-red-500/20";
                    diffColor = "text-red-400";
                  }

                  return (
                    <tr key={log.id} className={rowBg}>
                      {/* Timestamp */}
                      <td className="p-4 font-mono text-[#8E8E8E] font-medium shrink-0">
                        {new Date(log.created_at).toLocaleString()}
                      </td>

                      {/* User Context */}
                      <td className="p-4">
                        <div className="font-semibold text-white">{log.user_name}</div>
                        <div className="text-[9px] uppercase font-mono text-[#8E8E8E] font-bold mt-0.5">{log.user_role || "Staff"}</div>
                      </td>

                      {/* Product */}
                      <td className="p-4">
                        <div className="font-semibold text-white">{log.product_name}</div>
                        <div className="text-zinc-400 font-mono text-[10px] mt-0.5">SKU: {log.sku}</div>
                      </td>

                      {/* Action Code */}
                      <td className="p-4 text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[9px] uppercase tracking-wider font-mono border font-bold ${actionBadge}`}>
                          {log.movement_type}
                        </span>
                      </td>

                      {/* Delta change */}
                      <td className={`p-4 text-center font-mono font-bold ${diffColor}`}>
                        {log.quantity > 0 ? `+${log.quantity}` : log.quantity}
                      </td>

                      {/* Quantities Trace flow */}
                      <td className="p-4 text-center text-[10px] font-mono text-[#8E8E8E]">
                        {log.previous_quantity} → {log.new_quantity}
                      </td>

                      {/* Reason */}
                      <td className="p-4 text-zinc-300 max-w-xs truncate leading-normal italic font-serif">
                        "{log.reason}"
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer controls */}
        {!loading && filteredLogs.length > 0 && (
          <div className="flex justify-between items-center bg-[#151515] px-6 py-4 border-t border-zinc-900 text-xs text-[#8E8E8E] font-mono select-none">
            <span>
              Showing {(currentPage - 1) * ITEMS_PER_PAGE + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, filteredLogs.length)} out of {filteredLogs.length} entries
            </span>
            <div className="flex space-x-2">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                className="px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded hover:bg-zinc-850 hover:text-white transition-all disabled:opacity-45"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                disabled={!hasMore}
                onClick={() => setCurrentPage(prev => prev + 1)}
                className="px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded hover:bg-zinc-850 hover:text-white transition-all disabled:opacity-45"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
