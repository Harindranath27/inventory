import React, { useMemo } from "react";
import { Product, Supplier, UserProfile } from "../types";
import { 
  AlertTriangle, 
  Package, 
  Layers, 
  PhoneCall, 
  RefreshCw, 
  ArrowRight,
  TrendingDown,
  Inbox
} from "lucide-react";

interface LowStockProps {
  products: Product[];
  suppliers: Supplier[];
  user: UserProfile | null;
  onTriggerAddStock: (product: Product) => void;
  onNavigateToProduct: (id: string) => void;
}

export default function LowStock({
  products,
  suppliers,
  user,
  onTriggerAddStock,
  onNavigateToProduct
}: LowStockProps) {

  // Filter under-threshold products dynamically and calculate the shortfall gap
  const lowStockList = useMemo(() => {
    return products
      .filter((p) => p.quantity <= p.min_threshold)
      .map((p) => {
        const shortfall = p.min_threshold - p.quantity;
        const linkedSupplier = suppliers.find((s) => s.id === p.supplier_id);
        return {
          ...p,
          shortfall,
          supplierName: linkedSupplier?.supplier_name || "No linked partner",
          supplierPhone: linkedSupplier?.phone || "No contact logged"
        };
      })
      // Sort by Shortfall (highest reorder deficit first) by default
      .sort((a, b) => b.shortfall - a.shortfall);
  }, [products, suppliers]);

  return (
    <div className="space-y-6 text-white font-sans pb-12">
      
      {/* Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-[#131313] p-6 rounded-xl border border-zinc-900 shadow select-none animate-pulse">
        <div>
          <h1 className="text-xl font-bold text-white font-sans flex items-center gap-2">
            <AlertTriangle className="text-[#D4AF37] w-5.5 h-5.5" /> Reorder & Low Stock Alerts
          </h1>
          <p className="text-xs text-[#8E8E8E] font-mono mt-0.5">
            Active alert board for items under targeted buffer margins. Replenish immediately.
          </p>
        </div>
        <div className="text-xs font-mono bg-zinc-900 border border-zinc-800 px-3.5 py-1.5 rounded-lg text-white">
          Active alerts: <strong className="text-[#D4AF37] font-semibold">{lowStockList.length} items</strong>
        </div>
      </div>

      {/* Primary table or clean empty state */}
      <div className="bg-[#121212] border border-zinc-900 rounded-xl overflow-hidden shadow-lg select-none">
        
        {lowStockList.length === 0 ? (
          <div className="py-24 text-center text-zinc-500 font-mono text-xs flex flex-col items-center justify-center space-y-4">
            <Inbox className="w-12 h-12 text-zinc-700 stroke-[1.2]" />
            <div className="space-y-1">
              <p className="text-emerald-400 font-bold">Spica Warehouses Optimised!</p>
              <p className="text-zinc-650 text-[10px]">Every catalogued lighting fixture meets or exceeds targeted buffer levels.</p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#1B1B1B] text-zinc-400 font-mono uppercase tracking-wider border-b border-zinc-800 select-none">
                  <th className="p-4 font-semibold text-[10px]">Lighting Item</th>
                  <th className="p-4 font-semibold text-[10px]">SKU Ref</th>
                  <th className="p-4 font-semibold text-[10px]">Category</th>
                  <th className="p-4 font-semibold text-[10px] text-center">In-Stock</th>
                  <th className="p-4 font-semibold text-[10px] text-center">Threshold</th>
                  <th className="p-4 font-semibold text-[10px] text-center text-red-400">Shortfall</th>
                  <th className="p-4 font-semibold text-[10px]">Replex Supplier</th>
                  <th className="p-4 font-semibold text-[10px] text-right">Quick action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900">
                {lowStockList.map((p) => {
                  const isOOS = p.quantity === 0;
                  return (
                    <tr 
                      key={p.id}
                      className={`hover:bg-[#151515] transition-all border-b border-zinc-900 ${isOOS ? "bg-red-950/5" : ""}`}
                    >
                      {/* Name with navigation link */}
                      <td className="p-4">
                        <span 
                          onClick={() => onNavigateToProduct(p.id)}
                          className="font-semibold text-white hover:text-[#D4AF37] tracking-tight cursor-pointer transition-colors block"
                        >
                          {p.product_name}
                        </span>
                        <span className="text-[10px] text-[#8E8E8E] font-mono block mt-0.5">{p.brand}</span>
                      </td>

                      {/* SKU */}
                      <td className="p-4 font-mono font-medium text-zinc-300">
                        {p.sku}
                      </td>

                      {/* Category */}
                      <td className="p-4 text-zinc-400">
                        {p.category}
                      </td>

                      {/* Quantity */}
                      <td className={`p-4 text-center font-mono font-bold ${isOOS ? "text-red-500 font-extrabold" : "text-amber-500"}`}>
                        {p.quantity}
                      </td>

                      {/* Threshold limit */}
                      <td className="p-4 text-center font-mono text-zinc-400">
                        {p.min_threshold}
                      </td>

                      {/* Shortfall gap */}
                      <td className="p-4 text-center font-mono font-bold text-red-500 bg-red-950/10">
                        {p.shortfall}
                      </td>

                      {/* Linked Supplier details */}
                      <td className="p-4">
                        <div className="font-semibold text-zinc-200">{p.supplierName}</div>
                        <div className="text-[10px] text-[#8E8E8E] font-mono flex items-center space-x-1 mt-0.5">
                          <PhoneCall className="w-3 h-3 text-[#D4AF37]" />
                          <span>{p.supplierPhone}</span>
                        </div>
                      </td>

                      {/* Fast Replenishment actions */}
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            onClick={() => onNavigateToProduct(p.id)}
                            className="p-1 px-2 border border-zinc-800 rounded bg-zinc-950 hover:bg-zinc-900 text-[10px] uppercase font-mono tracking-wider font-bold transition-all text-neutral-400 hover:text-white"
                          >
                            Profile
                          </button>
                          
                          <button
                            onClick={() => onTriggerAddStock(p)}
                            className="px-3 py-1.5 bg-[#D4AF37] hover:bg-yellow-500 text-black font-bold text-[10px] uppercase font-mono tracking-wider rounded transition-all flex items-center space-x-1 shadow-md hover:scale-[1.02]"
                          >
                            <RefreshCw className="w-3 h-3 text-black animate-spin" />
                            <span>Refill</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

      </div>
    </div>
  );
}
