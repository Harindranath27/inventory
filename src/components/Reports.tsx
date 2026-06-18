import React, { useMemo } from "react";
import { Product, Supplier, StockMovement, UserProfile } from "../types";
import { 
  BarChart2, 
  TrendingUp, 
  DollarSign, 
  AlertTriangle, 
  Clock, 
  Download, 
  Sparkles, 
  Heart,
  ChevronRight,
  ShieldAlert,
  Inbox
} from "lucide-react";

interface ReportsProps {
  products: Product[];
  suppliers: Supplier[];
  movements: StockMovement[];
  user: UserProfile | null;
  onNavigateToProduct: (id: string) => void;
}

export default function Reports({
  products,
  suppliers,
  movements,
  user,
  onNavigateToProduct
}: ReportsProps) {
  const isAdmin = user?.role === "admin";

  // Financial aggregates calculation
  const stats = useMemo(() => {
    let totalCostAsset = 0;
    let totalRetailProjections = 0;
    let totalItems = 0;
    
    products.forEach((p) => {
      totalCostAsset += (p.quantity || 0) * (p.purchase_price || 0);
      totalRetailProjections += (p.quantity || 0) * (p.selling_price || 0);
      totalItems += p.quantity;
    });

    const potentialProfit = totalRetailProjections - totalCostAsset;
    const avgProfitMargin = totalRetailProjections > 0 ? (potentialProfit / totalRetailProjections) * 100 : 0;

    return {
      totalCostAsset,
      totalRetailProjections,
      potentialProfit,
      avgProfitMargin,
      totalItems,
    };
  }, [products]);

  // Dead Stock Identification: items with 90+ days of absolute silence
  const deadStockList = useMemo(() => {
    const ninetyDaysAgo = Date.now() - 90 * 24 * 60 * 60 * 1000;
    return products.filter((p) => {
      // Determine when the product was last adjusted
      const stamp = p.last_movement_at 
        ? new Date(p.last_movement_at).getTime() 
        : new Date(p.created_at).getTime();
      return stamp < ninetyDaysAgo && p.quantity > 0;
    }).map((p) => {
      const stamp = p.last_movement_at 
        ? new Date(p.last_movement_at).getTime() 
        : new Date(p.created_at).getTime();
      const idleDays = Math.floor((Date.now() - stamp) / (1000 * 60 * 60 * 24));
      return {
        ...p,
        idleDays,
      };
    }).sort((a, b) => b.idleDays - a.idleDays);
  }, [products]);

  // Category values calculation for the SVG chart mapping
  const categoryStats = useMemo(() => {
    const map: Record<string, { cost: number; count: number }> = {};
    products.forEach((p) => {
      if (!map[p.category]) {
        map[p.category] = { cost: 0, count: 0 };
      }
      map[p.category].cost += p.quantity * p.purchase_price;
      map[p.category].count += p.quantity;
    });

    const list = Object.entries(map).map(([key, value]) => ({
      name: key,
      value: value.cost,
      count: value.count
    }));

    // Sort by largest financial locked asset value
    return list.sort((a, b) => b.value - a.value).slice(0, 6);
  }, [products]);

  const maxValForChart = useMemo(() => {
    if (categoryStats.length === 0) return 1;
    return Math.max(...categoryStats.map(c => c.value));
  }, [categoryStats]);

  // Export financial summary report to CSV
  const handleExportSummaryCSV = () => {
    if (!isAdmin) return;
    try {
      const headers = ["Indicator Metric", "Evaluated Inventory Value (INR)"];
      const rows = [
        ["Total Asset Cost Stock", stats.totalCostAsset],
        ["Total Assessed Retail Projection", stats.totalRetailProjections],
        ["Assessed Net Margin Potential Value", stats.potentialProfit],
        ["Aggregated Profit Margin Target", `${stats.avgProfitMargin.toFixed(2)}%`],
        ["Physical Catalog Units Loaded", stats.totalItems],
        ["Unique SKUs Monitored", products.length]
      ];

      let csvContent = "data:text/csv;charset=utf-8," 
        + [headers.join(","), ...rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))].join("\n");
      
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `Spica_Asset_Financials_Summary_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Export error:", err);
    }
  };

  // Export dead stock alert sheet
  const handleExportDeadStockCSV = () => {
    if (!isAdmin) return;
    try {
      const headers = ["Product Name", "SKU", "Category", "Quantity Left", "Cost Basis Price (INR)", "Cumulative Locked Capital (INR)", "Days Absolute Inactivity"];
      const rows = deadStockList.map((p) => [
        p.product_name,
        p.sku,
        p.category,
        p.quantity,
        p.purchase_price,
        p.quantity * p.purchase_price,
        p.idleDays
      ]);

      let csvContent = "data:text/csv;charset=utf-8," 
        + [headers.join(","), ...rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))].join("\n");
      
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `Spica_Dead_Items_Analysis_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Export idle items error:", err);
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(val);
  };

  // Staff guard blockage
  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto py-16 text-center select-none font-sans">
        <div className="bg-[#121212] border border-red-500/25 rounded-xl p-8 shadow-md">
          <ShieldAlert className="w-12 h-12 text-red-500 mx-auto mb-4 stroke-[1.5]" />
          <h3 className="text-base font-bold text-white uppercase tracking-wider mb-2">Restrained Access Privileges</h3>
          <p className="text-xs text-[#8E8E8E] leading-relaxed">
            Financial asset valuations, potential earnings projections, dead-stock capital lists and segment charts represent sensitive commercial data reserved for Spica Lighting Executive and Admin staff.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-white font-sans pb-12">
      
      {/* Header action panel */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-[#131313] p-6 rounded-xl border border-zinc-900 shadow select-none">
        <div>
          <h1 className="text-xl font-bold text-white font-sans flex items-center gap-2">
            <BarChart2 className="w-6 h-6 text-[#D4AF37]" /> Strategic Financials & Optimization
          </h1>
          <p className="text-xs text-[#8E8E8E] font-mono mt-0.5">
            Audit locked commercial assets, dead inventory assets, and sector evaluations.
          </p>
        </div>
        
        <button
          onClick={handleExportSummaryCSV}
          className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-805 text-xs text-[#D4AF37] font-semibold rounded-lg transition-all flex items-center space-x-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Inventory Capitalization Ledger</span>
        </button>
      </div>

      {/* Advanced performance analysis widgets summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 select-none">
        
        {/* Total Cost Basis */}
        <div className="bg-[#121212] border border-zinc-907 rounded-xl p-5 shadow-md">
          <p className="text-[10px] uppercase font-mono tracking-wider text-[#8E8E8E] font-semibold">Total Cost Investment</p>
          <h3 className="text-2xl font-bold text-white mt-2 font-mono">
            {formatCurrency(stats.totalCostAsset)}
          </h3>
          <p className="text-[9px] font-mono text-zinc-500 mt-2.5">Capital value currently stored across warehouses.</p>
        </div>

        {/* Total retail basis */}
        <div className="bg-[#121212] border border-zinc-907 rounded-xl p-5 shadow-md">
          <p className="text-[10px] uppercase font-mono tracking-wider text-[#8E8E8E] font-semibold">Projected Retail Value</p>
          <h3 className="text-2xl font-bold text-emerald-400 mt-2 font-mono">
            {formatCurrency(stats.totalRetailProjections)}
          </h3>
          <p className="text-[9px] font-mono text-zinc-500 mt-2.5">Cumulative yield value under standard selling tags.</p>
        </div>

        {/* Potential Profit */}
        <div className="bg-[#121212] border border-zinc-907 rounded-xl p-5 shadow-md">
          <p className="text-[10px] uppercase font-mono tracking-wider text-[#8E8E8E] font-semibold">Expected Cash Margins</p>
          <h3 className="text-2xl font-bold text-[#D4AF37] mt-2 font-mono">
            {formatCurrency(stats.potentialProfit)}
          </h3>
          <p className="text-[9px] font-mono text-zinc-500 mt-2.5">Potential cash earnings following standard fulfillment.</p>
        </div>

        {/* Average Profit Margin */}
        <div className="bg-[#121212] border border-zinc-907 rounded-xl p-5 shadow-md">
          <p className="text-[10px] uppercase font-mono tracking-wider text-[#8E8E8E] font-semibold">Target Margins Index</p>
          <h3 className="text-2xl font-bold text-blue-400 mt-2 font-mono">
            {stats.avgProfitMargin.toFixed(1)}%
          </h3>
          <p className="text-[9px] font-mono text-zinc-500 mt-2.5">Aggregate premium margin index added on fittings.</p>
        </div>
      </div>

      {/* Split layout: SVG Allocation Bar Chart + Dead Stock list */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 select-none">
        
        {/* Left Column: Cost Evaluation by Segment (SVG Bar Chart) */}
        <div className="bg-[#121212] border border-zinc-900 rounded-xl p-6 shadow-lg">
          <div className="flex items-center space-x-2 border-b border-zinc-800 pb-3 mb-5">
            <BarChart2 className="w-4.5 h-4.5 text-[#D4AF37]" />
            <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Asset Locked by Category (INR Cost)</h3>
          </div>

          {categoryStats.length === 0 ? (
            <div className="py-20 text-center text-zinc-500 font-mono text-xs">
              No categories listed. Populate product elements to inspect.
            </div>
          ) : (
            <div className="space-y-4">
              {categoryStats.map((cat, i) => {
                const percentage = (cat.value / maxValForChart) * 100;
                return (
                  <div key={cat.name} className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs font-sans">
                      <span className="font-semibold text-white truncate max-w-[200px]" title={cat.name}>
                        {cat.name} <span className="text-[10px] text-zinc-500 font-mono font-medium">({cat.count} units)</span>
                      </span>
                      <span className="font-mono text-[#8E8E8E] font-medium">{formatCurrency(cat.value)}</span>
                    </div>

                    {/* Responsive clean SVG custom Bar progress tracking */}
                    <div className="h-2 w-full bg-[#1A1A1A] rounded-full overflow-hidden border border-zinc-910">
                      <div 
                        style={{ width: `${percentage}%` }}
                        className="h-full bg-gradient-to-r from-[#8C6D11] to-[#D4AF37] rounded-full transition-all duration-1000 ease-out"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-8 pt-4 border-t border-zinc-800 flex justify-between items-center text-[10px] text-[#8E8E8E] font-mono">
            <span>Aggregates refreshed live in Cloud cache</span>
            <span>Segments: {categoryStats.length} displayed</span>
          </div>
        </div>

        {/* Right Column: Dead stock reports (Inactivity >= 90 days) */}
        <div className="bg-[#121212] border border-zinc-900 rounded-xl p-6 shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center border-b border-zinc-800 pb-3 mb-5">
              <div className="flex items-center space-x-2">
                <Clock className="w-4.5 h-4.5 text-[#D4AF37]" />
                <h2 className="text-xs font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Dead & Inactive Stock Audit</h2>
              </div>
              {deadStockList.length > 0 && (
                <button
                  onClick={handleExportDeadStockCSV}
                  className="p-1 px-2 rounded bg-red-950/20 border border-red-500/25 hover:bg-neutral-800 text-red-400 text-[10px] font-mono font-bold transition-colors flex items-center space-x-1"
                >
                  <Download className="w-3 h-3" />
                  <span>CSV Sheet</span>
                </button>
              )}
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto pr-1 scrollbar-thin">
              {deadStockList.length === 0 ? (
                <div className="py-20 text-center text-zinc-500 font-mono text-xs flex flex-col items-center justify-center space-y-3">
                  <Inbox className="w-10 h-10 text-zinc-700 stroke-[1.2]" />
                  <p className="text-[#8E8E8E]">No dead stock detected. Good inventory turnover speed.</p>
                </div>
              ) : (
                deadStockList.slice(0, 8).map((p) => {
                  const idleValue = p.quantity * p.purchase_price;
                  return (
                    <div 
                      key={p.id}
                      onClick={() => onNavigateToProduct(p.id)}
                      className="p-3 bg-[#151515] hover:bg-[#1A1A1A] rounded-lg border border-red-500/10 hover:border-red-500/30 transition-all flex justify-between items-center cursor-pointer"
                    >
                      <div>
                        <span className="text-xs font-semibold text-white block truncate max-w-[170px]" title={p.product_name}>
                          {p.product_name}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-mono block mt-0.5">
                          In-stock: {p.quantity} units • Locked: <strong className="text-red-400 font-mono">{formatCurrency(idleValue)}</strong>
                        </span>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-950/40 text-[#D4AF37] border border-[#D4AF37]/20">
                          {p.idleDays} Days Idle
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-800 mt-6 text-[10px] text-[#8E8E8E] font-mono flex items-center justify-between">
            <span className="flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 text-[#D4AF37]" /> Focus liquidation strategies on high-idle fittings.</span>
            <span>Total idle: {deadStockList.length}</span>
          </div>
        </div>

      </div>
    </div>
  );
}
