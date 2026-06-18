import React, { useMemo } from "react";
import { motion } from "motion/react";
import { Product, Supplier, StockMovement, UserProfile } from "../types";
import { 
  Package, 
  Layers, 
  AlertTriangle, 
  TrendingUp, 
  Heart, 
  ChevronRight, 
  Clock, 
  Plus, 
  Minus,
  RefreshCw,
  Sparkles,
  Calendar,
  DollarSign,
  Sliders,
  Eye,
  Activity
} from "lucide-react";

interface DashboardProps {
  products: Product[];
  suppliers: Supplier[];
  movements: StockMovement[];
  user: UserProfile | null;
  setTab: (tab: string) => void;
  onQuickAddStock: (product: Product) => void;
  onQuickRemoveStock: (product: Product) => void;
  onQuickAdjustStock: (product: Product) => void;
}

export default function Dashboard({
  products,
  suppliers,
  movements,
  user,
  setTab,
  onQuickAddStock,
  onQuickRemoveStock,
  onQuickAdjustStock,
}: DashboardProps) {
  const isAdmin = user?.role === "admin";

  // Calculations for KPIs
  const totalProducts = products.length;
  
  const totalStockUnits = useMemo(() => {
    return products.reduce((sum, p) => sum + (p.quantity || 0), 0);
  }, [products]);

  const lowStockCount = useMemo(() => {
    return products.filter((p) => (p.quantity || 0) <= (p.min_threshold || 0)).length;
  }, [products]);

  const totalInventoryValue = useMemo(() => {
    return products.reduce((sum, p) => sum + ((p.quantity || 0) * (p.purchase_price || 0)), 0);
  }, [products]);

  // Inventory Health Score calculation:
  // Starts at 100.
  // Deduct points for:
  // - Each product with quantity <= min_threshold (-2 points each, max -30)
  // - Each product with no supplier linked (-1 point each, max -20)
  // - Each product with quantity = 0 / out of stock (-3 points each, max -30)
  // - Each product with no movement in 90+ days (-1 point each, max -20)
  // - Missing Purchase Price (-2 point each, max -15)
  // - Negative quantities (-5 points each, max -15)
  const healthMetrics = useMemo(() => {
    let score = 100;
    
    // 1. Low stock deduct: -2 each (max -30)
    const lowStockItems = products.filter((p) => p.quantity > 0 && p.quantity <= p.min_threshold);
    const lowStockDeduction = Math.min(30, lowStockItems.length * 2);
    
    // 2. No supplier linked: -1 each (max -20)
    const noSupplierItems = products.filter((p) => !p.supplier_id);
    const supplierDeduction = Math.min(20, noSupplierItems.length * 1);
    
    // 3. Out of stock (quantity = 0): -3 each (max -30)
    const outOfStockItems = products.filter((p) => p.quantity === 0);
    const oosDeduction = Math.min(30, outOfStockItems.length * 3);
    
    // 4. Dead stock (no movement in 90+ days): -1 each (max -20)
    const ninetyDaysAgo = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const deadStockItems = products.filter((p) => {
      const stamp = p.last_movement_at ? new Date(p.last_movement_at).getTime() : new Date(p.created_at).getTime();
      return stamp < ninetyDaysAgo;
    });
    const deadStockDeduction = Math.min(20, deadStockItems.length * 1);

    // 5. Missing purchase price: -2 points each (max -15)
    const missingPriceItems = products.filter((p) => !p.purchase_price || p.purchase_price <= 0);
    const missingPriceDeduction = Math.min(15, missingPriceItems.length * 2);

    // 6. Negative quantities: -5 points each (max -15)
    const negativeQtyItems = products.filter((p) => p.quantity < 0);
    const negativeQtyDeduction = Math.min(15, negativeQtyItems.length * 5);

    score = Math.max(0, 100 - lowStockDeduction - supplierDeduction - oosDeduction - deadStockDeduction - missingPriceDeduction - negativeQtyDeduction);
    
    return {
      score,
      lowStockDeduction,
      supplierDeduction,
      oosDeduction,
      deadStockDeduction,
      missingPriceDeduction,
      negativeQtyDeduction,
      deadStockCount: deadStockItems.length,
      outOfStockCount: outOfStockItems.length,
      missingPriceCount: missingPriceItems.length,
      negativeQtyCount: negativeQtyItems.length,
    };
  }, [products]);

  // 1. Recent Products Added (top 5)
  const recentProducts = useMemo(() => {
    return [...products]
      .sort((a, b) => {
        const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return tB - tA;
      })
      .slice(0, 5);
  }, [products]);

  // 2. Top Low Stock Items (top 5 sorted by quantity ascending)
  const topLowStock = useMemo(() => {
    return products
      .filter((p) => (p.quantity || 0) <= (p.min_threshold || 0))
      .sort((a, b) => (a.quantity || 0) - (b.quantity || 0))
      .slice(0, 5);
  }, [products]);

  // 3. Most Valuable Products (top 5 by current asset book value)
  const mostValuableProducts = useMemo(() => {
    return [...products]
      .sort((a, b) => {
        const vA = (a.quantity || 0) * (a.purchase_price || 0);
        const vB = (b.quantity || 0) * (b.purchase_price || 0);
        return vB - vA;
      })
      .slice(0, 5);
  }, [products]);

  // 4. Category-wise valuation database
  const categoryChartData = useMemo(() => {
    const cats: Record<string, { count: number; value: number }> = {};
    products.forEach((p) => {
      const cat = p.category || "General";
      if (!cats[cat]) cats[cat] = { count: 0, value: 0 };
      cats[cat].count += p.quantity || 0;
      cats[cat].value += (p.quantity || 0) * (p.purchase_price || 0);
    });
    return Object.entries(cats).map(([name, data]) => ({
      name,
      ...data
    })).sort((a, b) => b.value - a.value);
  }, [products]);

  // Format helper for currency (INR)
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(val);
  };

  // Helper relative time duration
  const getRelativeTime = (isoString?: string) => {
    if (!isoString) return "just now";
    const delta = Date.now() - new Date(isoString).getTime();
    const seconds = Math.floor(delta / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return "just now";
  };

  return (
    <div className="space-y-6 text-white pb-12 font-sans">
      {/* Upper header action status */}
      <div className="flex justify-between items-end bg-[#161616] p-8 rounded-xl border border-[#8E8E8E]/10 shadow">
        <div>
          <p className="text-[#8E8E8E] text-[10px] uppercase tracking-widest font-mono font-bold mb-1">Overview</p>
          <h1 className="text-3xl font-light tracking-tight text-[#F5F5F5] flex items-center gap-2.5">
            Production <span className="font-bold">Build v2.0</span> <Sparkles className="w-5 h-5 text-[#D4AF37] animate-pulse" />
          </h1>
          <p className="text-xs text-[#8E8E8E] font-mono mt-0.5">
            Core Real-time Terminal for Spica Lighting Inventory, Logistics and Distribution.
          </p>
        </div>
        <div className="flex gap-4">
          {isAdmin && (
            <button
              onClick={() => setTab("import")}
              className="px-5 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-[10px] font-bold uppercase tracking-wider font-mono text-[#D4AF37] hover:text-[#f3cd4c] rounded border border-[#D4AF37]/20 transition-all"
            >
              Bulk Imports
            </button>
          )}
          <button
            onClick={() => setTab("products")}
            className="px-5 py-2.5 bg-[#D4AF37] hover:bg-yellow-500 text-[10px] font-bold uppercase tracking-wider font-mono text-black rounded transition-transform active:scale-95 flex items-center space-x-1"
          >
            <span>Products Inventory</span>
            <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <motion.div 
        initial="hidden"
        animate="show"
        variants={{
          hidden: { opacity: 0 },
          show: {
            opacity: 1,
            transition: {
              staggerChildren: 0.08,
            }
          }
        }}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
      >
        {/* Card 1: Total Products */}
        <motion.div 
          variants={{
            hidden: { opacity: 0, y: 15 },
            show: { opacity: 1, y: 0, transition: { duration: 0.3 } }
          }}
          whileHover={{ scale: 1.02, translateY: -2 }}
          id="kpi-total-products" 
          className="bg-[#161616] border-l-4 border-[#D4AF37] p-5 shadow-lg relative overflow-hidden"
        >
          <p className="text-[10px] uppercase tracking-widest text-[#8E8E8E] font-mono font-bold mb-2">Total Products</p>
          <div className="flex justify-between items-baseline">
            <p className="text-3xl font-bold">{totalProducts}</p>
            <span className="text-[10px] text-green-500 font-mono font-bold">+12 this wk</span>
          </div>
          <p className="text-[9px] text-[#8E8E8E] mt-3 font-mono">Unique light SKUs registered in database.</p>
        </motion.div>

        {/* Card 2: Total Stock Units */}
        <motion.div 
          variants={{
            hidden: { opacity: 0, y: 15 },
            show: { opacity: 1, y: 0, transition: { duration: 0.3 } }
          }}
          whileHover={{ scale: 1.02, translateY: -2 }}
          id="kpi-stock-units" 
          className="bg-[#161616] border-l-4 border-[#8E8E8E] p-5 shadow-lg relative overflow-hidden"
        >
          <p className="text-[10px] uppercase tracking-widest text-[#8E8E8E] font-mono font-bold mb-2">Stock Units</p>
          <div className="flex justify-between items-baseline">
            <p className="text-3xl font-bold">{totalStockUnits.toLocaleString()}</p>
            <span className="text-[10px] text-[#8E8E8E] font-mono">Across 4 cat.</span>
          </div>
          <p className="text-[9px] text-[#8E8E8E] mt-3 font-mono">Aggregate physical units loaded across stores.</p>
        </motion.div>

        {/* Card 3: Out/Low Stock Count */}
        <motion.div 
          variants={{
            hidden: { opacity: 0, y: 15 },
            show: { opacity: 1, y: 0, transition: { duration: 0.3 } }
          }}
          whileHover={{ scale: 1.02, translateY: -2 }}
          id="kpi-low-stock" 
          className="bg-[#161616] border-l-4 border-red-500 p-5 shadow-lg relative overflow-hidden"
        >
          <p className="text-[10px] uppercase tracking-widest text-[#8E8E8E] font-mono font-bold mb-2">Low Stock Alerts</p>
          <div className="flex justify-between items-baseline">
            <p className={`text-3xl font-bold ${lowStockCount > 0 ? "text-red-500" : "text-[#F5F5F5]"}`}>{lowStockCount}</p>
            {lowStockCount > 0 && (
              <span onClick={() => setTab("low-stock")} className="text-[9px] text-red-500 font-mono underline cursor-pointer hover:text-red-400">
                View shortfalls
              </span>
            )}
          </div>
          <p className="text-[9px] text-[#8E8E8E] mt-3 font-mono">Items at or beneath critical threshold levels.</p>
        </motion.div>

        {/* Card 4: Inventory Total Value (Admin Locked) */}
        <motion.div 
          variants={{
            hidden: { opacity: 0, y: 15 },
            show: { opacity: 1, y: 0, transition: { duration: 0.3 } }
          }}
          whileHover={{ scale: 1.02, translateY: -2 }}
          id="kpi-inventory-value" 
          className="bg-[#161616] border-l-4 border-[#D4AF37] p-5 shadow-lg relative overflow-hidden"
        >
          <p className="text-[10px] uppercase tracking-widest text-[#8E8E8E] font-mono font-bold mb-2">Total Valuation</p>
          <div className="flex justify-between items-baseline">
            <p className="text-3xl font-bold text-[#D4AF37] font-mono">
              {isAdmin ? formatCurrency(totalInventoryValue) : "••••••"}
            </p>
            <span className="text-[9px] text-[#D4AF37] font-mono uppercase">INR - NET</span>
          </div>
          <p className="text-[9px] text-[#8E8E8E] mt-3 font-mono">
            {isAdmin ? "Calculated at current purchase price book value." : "Access restricted to Administrators."}
          </p>
        </motion.div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Core Column Left: Inventory Health Score Gauge */}
        <div className="lg:col-span-1 bg-[#161616] border border-[#8E8E8E]/10 rounded-xl p-6 flex flex-col justify-between shadow-lg">
          <div>
            <div className="flex items-center space-x-2 border-b border-[#8E8E8E]/10 pb-3 mb-4">
              <Heart className="w-4.5 h-4.5 text-[#D4AF37]" />
              <h3 className="text-xs font-bold uppercase tracking-widest font-mono text-[#8E8E8E]">Health Score</h3>
            </div>

            {/* Circular Gauge */}
            <div className="relative flex items-center justify-center py-6">
              <svg className="w-36 h-36 transform -rotate-90">
                <circle
                  cx="72"
                  cy="72"
                  r="62"
                  stroke="#1c1c1c"
                  strokeWidth="8"
                  fill="transparent"
                />
                <circle
                  cx="72"
                  cy="72"
                  r="62"
                  stroke={healthMetrics.score > 80 ? "#D4AF37" : healthMetrics.score > 50 ? "#AA7C11" : "#dc2626"}
                  strokeWidth="8"
                  fill="transparent"
                  strokeDasharray={2 * Math.PI * 62}
                  strokeDashoffset={2 * Math.PI * 62 * (1 - healthMetrics.score / 100)}
                  className="transition-all duration-1000 ease-out"
                />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="text-3xl font-extrabold text-white leading-none font-mono">
                  {healthMetrics.score}
                </span>
                <span className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono mt-1 font-bold">
                  / 100 max
                </span>
              </div>
            </div>

            {/* Deductions Breakdown */}
            <div className="space-y-1.5 mt-4">
              <div className="flex justify-between items-center text-xs p-2 rounded bg-zinc-900 border border-zinc-950 font-mono">
                <span className="text-[#8E8E8E]">Out of stock ({healthMetrics.outOfStockCount})</span>
                <span className={healthMetrics.oosDeduction > 0 ? "text-red-500 font-bold" : "text-emerald-500 font-bold"}>
                  {healthMetrics.oosDeduction > 0 ? `-${healthMetrics.oosDeduction} pts` : "Optimal"}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs p-2 rounded bg-zinc-900 border border-zinc-950 font-mono">
                <span className="text-[#8E8E8E]">Low stock items</span>
                <span className={healthMetrics.lowStockDeduction > 0 ? "text-amber-500 font-bold" : "text-emerald-500 font-bold"}>
                  {healthMetrics.lowStockDeduction > 0 ? `-${healthMetrics.lowStockDeduction} pts` : "Optimal"}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs p-2 rounded bg-zinc-900 border border-zinc-950 font-mono">
                <span className="text-[#8E8E8E]">No distributor linked</span>
                <span className={healthMetrics.supplierDeduction > 0 ? "text-yellow-600 font-bold" : "text-emerald-500 font-bold"}>
                  {healthMetrics.supplierDeduction > 0 ? `-${healthMetrics.supplierDeduction} pts` : "Optimal"}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs p-2 rounded bg-zinc-900 border border-zinc-950 font-mono">
                <span className="text-[#8E8E8E]">Dead inventory 90d+ ({healthMetrics.deadStockCount})</span>
                <span className={healthMetrics.deadStockDeduction > 0 ? "text-zinc-500 font-bold" : "text-emerald-500 font-bold"}>
                  {healthMetrics.deadStockDeduction > 0 ? `-${healthMetrics.deadStockDeduction} pts` : "Optimal"}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs p-2 rounded bg-zinc-900 border border-zinc-950 font-mono">
                <span className="text-[#8E8E8E]">No pricing listed ({healthMetrics.missingPriceCount})</span>
                <span className={healthMetrics.missingPriceDeduction > 0 ? "text-yellow-500 font-bold" : "text-emerald-500 font-bold"}>
                  {healthMetrics.missingPriceDeduction > 0 ? `-${healthMetrics.missingPriceDeduction} pts` : "Optimal"}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs p-2 rounded bg-zinc-900 border border-zinc-950 font-mono">
                <span className="text-[#8E8E8E]">Negative stocks count ({healthMetrics.negativeQtyCount})</span>
                <span className={healthMetrics.negativeQtyDeduction > 0 ? "text-red-400 font-bold" : "text-emerald-500 font-bold"}>
                  {healthMetrics.negativeQtyDeduction > 0 ? `-${healthMetrics.negativeQtyDeduction} pts` : "Optimal"}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#8E8E8E]/10 text-[10px] text-center text-[#8E8E8E] font-mono select-none">
            Maintained dynamically based on physical metrics.
          </div>
        </div>

        {/* Core Column Right: Real-time Recent Activity Log (20 items) */}
        <div className="lg:col-span-2 bg-[#161616] border border-[#8E8E8E]/10 rounded-xl p-6 flex flex-col justify-between shadow-lg">
          <div>
            <div className="flex justify-between items-center border-b border-[#8E8E8E]/10 pb-3 mb-4">
              <div className="flex items-center space-x-2">
                <Clock className="w-4.5 h-4.5 text-[#D4AF37]" />
                <h3 className="text-xs font-bold uppercase tracking-widest font-mono text-[#8E8E8E]">Recent Stock Activity Feed</h3>
              </div>
              <span className="text-[9px] uppercase font-bold text-[#D4AF37] px-2 py-0.5 bg-[#D4AF37]/10 rounded font-mono animate-pulse flex items-center gap-1">
                <RefreshCw className="w-2.5 h-2.5 animate-spin" /> Live Connection Active
              </span>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1 scrollbar-thin">
              {movements.length === 0 ? (
                <div className="py-20 text-center text-[#8E8E8E] text-xs font-mono">
                  No stock adjustments registered yet. Select a product to initiate operations.
                </div>
              ) : (
                movements.slice(0, 20).map((mov) => {
                  const isAdd = mov.movement_type === "add" || mov.movement_type === "import";
                  const isRemove = mov.movement_type === "remove";
                  const isCorrection = mov.movement_type === "correction";
                  
                  return (
                    <div 
                      key={mov.id} 
                      className={`p-3 rounded-lg border flex justify-between items-center bg-[#0D0D0D] transition-all duration-200 ${
                        isAdd 
                          ? "border-emerald-500/10 hover:border-emerald-500/30" 
                          : isRemove 
                            ? "border-red-500/10 hover:border-red-500/30" 
                            : "border-amber-500/10 hover:border-[#D4AF37]/30"
                      }`}
                    >
                      <div className="flex items-start space-x-3">
                        <div className={`mt-0.5 p-1 rounded-md ${
                          isAdd 
                            ? "bg-emerald-950/30 text-emerald-400" 
                            : isRemove 
                              ? "bg-red-950/30 text-red-500" 
                              : "bg-amber-950/30 text-[#D4AF37]"
                        }`}>
                          {isAdd ? <Plus className="w-3.5 h-3.5" /> : isRemove ? <Minus className="w-3.5 h-3.5 text-red-400" /> : <RefreshCw className="w-3.5 h-3.5" />}
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-[#F5F5F5]">
                            {mov.product_name} 
                            <span className="font-mono text-[10px] text-[#8E8E8E] font-medium ml-1.5">(SKU: {mov.sku})</span>
                          </div>
                          <p className="text-[10px] text-[#8E8E8E] mt-0.5 font-mono">
                            Reason: <span className="text-[#F5F5F5]">{mov.reason}</span> • By <span className="text-[#F5F5F5] font-bold">{mov.user_name}</span> ({mov.user_role || "Staff"})
                          </p>
                        </div>
                      </div>

                      <div className="text-right font-mono shrink-0">
                        <span className={`text-xs font-bold ${isAdd ? "text-emerald-400" : isRemove ? "text-red-400" : "text-[#D4AF37]"}`}>
                          {mov.quantity > 0 ? `+${mov.quantity}` : mov.quantity}
                        </span>
                        <div className="text-[9px] text-[#8E8E8E] mt-1">{getRelativeTime(mov.created_at)}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <button 
            onClick={() => setTab("logs")}
            className="w-full text-center py-3 bg-[#111111] hover:bg-[#161616] border border-[#D4AF37]/20 hover:border-[#D4AF37]/50 rounded-lg text-[10px] font-bold uppercase tracking-widest text-[#D4AF37] transition-all font-mono mt-4"
          >
            Inspect Cumulative Warehouse Logs
          </button>
        </div>
      </div>

      {/* --- ADDITIONS SECTION: METRICS & GRID PANELS --- */}

      {/* Category Asset Valuation Dynamic Progress Chart */}
      <div className="bg-[#161616] border border-[#8E8E8E]/10 rounded-xl p-6 shadow-lg">
        <div className="flex justify-between items-center border-b border-[#8E8E8E]/10 pb-3 mb-5">
          <div className="flex items-center space-x-2">
            <Activity className="w-5 h-5 text-[#D4AF37]" />
            <h3 className="text-xs font-bold uppercase tracking-widest font-mono text-[#8E8E8E]">Category Allocation & Financial Trend</h3>
          </div>
          <span className="text-[10px] font-mono text-zinc-400">Total Book Value Focus</span>
        </div>

        {categoryChartData.length === 0 ? (
          <div className="py-8 text-center text-zinc-600 text-xs font-mono">No categories mapped.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
            {categoryChartData.map((data) => {
              const maxVal = Math.max(...categoryChartData.map(c => c.value), 1);
              const percentage = Math.min(100, Math.max(8, (data.value / maxVal) * 100));

              return (
                <div key={data.name} className="space-y-1">
                  <div className="flex justify-between items-baseline text-xs font-mono text-neutral-300">
                    <span className="font-semibold text-white">{data.name}</span>
                    <div className="space-x-4 text-[11px]">
                      <span>{data.count} units</span>
                      <span className="text-[#D4AF37] font-bold">{isAdmin ? formatCurrency(data.value) : "••••••"}</span>
                    </div>
                  </div>
                  {/* Custom progress horizontal line representing trend value */}
                  <div className="w-full bg-[#0d0d0d] h-2.5 rounded-full overflow-hidden border border-zinc-900">
                    <div 
                      style={{ width: `${percentage}%` }}
                      className="bg-gradient-to-r from-amber-600 via-[#D4AF37] to-[#F5F5F5] h-full rounded-full transition-all duration-1000"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Three-column Grid for Recent, Low-Stock, and Most-Valuable lists */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Recent Products Added */}
        <div className="bg-[#161616] border border-[#8E8E8E]/10 rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex items-center space-x-2 border-b border-[#8E8E8E]/10 pb-2.5">
            <Calendar className="w-4 h-4 text-[#D4AF37]" />
            <h4 className="text-[11px] font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Recent Additions (New Lights)</h4>
          </div>
          <div className="divide-y divide-zinc-900 space-y-3">
            {recentProducts.length === 0 ? (
              <div className="py-6 text-center text-[11px] font-mono text-zinc-600">No products loaded.</div>
            ) : (
              recentProducts.map((p) => (
                <div key={p.id} className="pt-2.5 flex items-center justify-between font-sans">
                  <div>
                    <div className="text-xs font-semibold text-neutral-200 truncate max-w-[150px]">{p.product_name}</div>
                    <div className="text-[10px] font-mono text-[#8E8E8E]">SKU: {p.sku}</div>
                  </div>
                  <button 
                    onClick={() => onQuickAdjustStock(p)}
                    title="Quick Adjust"
                    className="px-2 py-0.5 rounded bg-[#0d0d0d] border border-zinc-900 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition-all text-[10px] font-mono"
                  >
                    Adjust
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Top low stock indicators */}
        <div className="bg-[#161616] border border-[#8E8E8E]/10 rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex items-center space-x-2 border-b border-[#8E8E8E]/10 pb-2.5">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <h4 className="text-[11px] font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Top Low Stock Shortfalls</h4>
          </div>
          <div className="divide-y divide-zinc-900 space-y-3">
            {topLowStock.length === 0 ? (
              <div className="py-6 text-center text-[11px] font-mono text-green-500">All lights stock levels adequate!</div>
            ) : (
              topLowStock.map((p) => (
                <div key={p.id} className="pt-2.5 flex items-center justify-between font-sans">
                  <div>
                    <div className="text-xs font-semibold text-neutral-200 truncate max-w-[150px]">{p.product_name}</div>
                    <div className="text-[10px] font-mono text-red-400">Qty: {p.quantity} / Min: {p.min_threshold}</div>
                  </div>
                  <button 
                    onClick={() => onQuickAddStock(p)}
                    className="px-2 py-0.5 rounded bg-emerald-950/20 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500 hover:text-black transition-all text-[10px] font-mono font-bold"
                  >
                    Refill
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Most Valuable Products */}
        <div className="bg-[#161616] border border-[#8E8E8E]/10 rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex items-center space-x-2 border-b border-[#8E8E8E]/10 pb-2.5">
            <DollarSign className="w-4 h-4 text-indigo-400" />
            <h4 className="text-[11px] font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Most Valuable Products</h4>
          </div>
          <div className="divide-y divide-zinc-900 space-y-3">
            {mostValuableProducts.length === 0 ? (
              <div className="py-6 text-center text-[11px] font-mono text-zinc-650">No products found.</div>
            ) : (
              mostValuableProducts.map((p) => {
                const totalVal = (p.quantity || 0) * (p.purchase_price || 0);

                return (
                  <div key={p.id} className="pt-2.5 flex items-center justify-between font-sans">
                    <div>
                      <div className="text-xs font-semibold text-neutral-200 truncate max-w-[150px]">{p.product_name}</div>
                      <div className="text-[10px] font-mono text-[#8E8E8E]">Qty: {p.quantity} units</div>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#D4AF37]">
                      {isAdmin ? formatCurrency(totalVal) : "••••"}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>

    </div>
  );
}
