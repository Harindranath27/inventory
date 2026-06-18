import React, { useState, useEffect } from "react";
import { doc, getDoc, collection, query, where, getDocs, orderBy } from "firebase/firestore";
import { db } from "../firebase";
import { Product, Supplier, StockMovement, UserProfile } from "../types";
import { 
  ArrowLeft, 
  Package, 
  User, 
  Truck, 
  FileText, 
  Layers, 
  AlertTriangle, 
  DollarSign, 
  ShoppingBag,
  History,
  PlusCircle,
  MinusCircle,
  Edit,
  ShieldCheck,
  Calendar,
  RefreshCw
} from "lucide-react";

interface ProductDetailProps {
  productId: string;
  user: UserProfile | null;
  onBack: () => void;
  onEdit: (id: string) => void;
  onTriggerAddStock: (product: Product) => void;
  onTriggerRemoveStock: (product: Product) => void;
  onTriggerAdjustStock: (product: Product) => void;
  // Trigger data reload in parent
  reloadTrigger: number;
}

export default function ProductDetail({
  productId,
  user,
  onBack,
  onEdit,
  onTriggerAddStock,
  onTriggerRemoveStock,
  onTriggerAdjustStock,
  reloadTrigger,
}: ProductDetailProps) {
  const isAdmin = user?.role === "admin";
  const [product, setProduct] = useState<Product | null>(null);
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [movements, setMovements] = useState<StockMovement[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load product, matching supplier, and its associated movements chronologically
  useEffect(() => {
    const fetchProductDetails = async () => {
      setLoading(true);
      setError("");
      try {
        // 1. Fetch Product doc
        const prodSnap = await getDoc(doc(db, "products", productId));
        if (!prodSnap.exists()) {
          setError("Product fixture document could not be found.");
          setLoading(false);
          return;
        }
        const prodData = { id: prodSnap.id, ...prodSnap.data() } as Product;
        setProduct(prodData);

        // 2. Fetch Supplier info if linked
        if (prodData.supplier_id) {
          const supSnap = await getDoc(doc(db, "suppliers", prodData.supplier_id));
          if (supSnap.exists()) {
            setSupplier({ id: supSnap.id, ...supSnap.data() } as Supplier);
          } else {
            setSupplier(null);
          }
        } else {
          setSupplier(null);
        }

        // 3. Fetch Stock movements for this product sorted by newest first
        const movRef = collection(db, "stock_movements");
        const q = query(
          movRef, 
          where("product_id", "==", productId),
          orderBy("created_at", "desc")
        );
        const movSnap = await getDocs(q);
        const logs = movSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }) as StockMovement);
        setMovements(logs);

      } catch (err) {
        console.error("Error loading product profile:", err);
        setError("Failed to query product historical ledger.");
      } finally {
        setLoading(false);
      }
    };

    fetchProductDetails();
  }, [productId, reloadTrigger]);

  if (loading) {
    return (
      <div className="py-24 text-center text-zinc-500 font-mono text-xs animate-pulse">
        Polling ledger details from Spica Cloud...
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="space-y-4 max-w-xl mx-auto py-12">
        <div className="bg-red-950/40 border border-red-500/50 rounded-xl p-6 text-red-200">
          <h4 className="text-sm font-bold uppercase tracking-wider mb-2">Ledger Error</h4>
          <p className="text-xs">{error || "Unable to acquire the product document."}</p>
        </div>
        <button
          onClick={onBack}
          className="px-4 py-2 bg-zinc-900 border border-zinc-800 rounded font-semibold text-xs text-[#D4AF37] flex items-center space-x-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Masters List</span>
        </button>
      </div>
    );
  }

  const isLowStock = product.quantity > 0 && product.quantity <= product.min_threshold;
  const isOOS = product.quantity === 0;

  return (
    <div className="space-y-6 text-white font-sans pb-16">
      {/* Back button and profile actions */}
      <div className="flex justify-between items-center bg-[#131414] p-4 rounded-xl border border-zinc-900 shadow">
        <button
          id="btn-back-to-products"
          onClick={onBack}
          className="px-3.5 py-1.5 bg-zinc-900 border border-zinc-800 text-xs font-semibold hover:bg-zinc-800 rounded-lg text-neutral-300 hover:text-white transition-all flex items-center space-x-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Product Ledger</span>
        </button>

        <div className="flex gap-2">
          <button
            onClick={() => onTriggerAddStock(product)}
            className="px-3.5 py-1.5 bg-zinc-900 border border-zinc-800 text-xs text-emerald-400 font-semibold hover:bg-zinc-800 rounded-lg transition-colors flex items-center space-x-1"
          >
            <PlusCircle className="w-4 h-4 text-emerald-400" />
            <span>Receive Stock (Refill)</span>
          </button>
          
          <button
            onClick={() => onTriggerRemoveStock(product)}
            disabled={isOOS}
            className="px-3.5 py-1.5 bg-zinc-900 border border-zinc-800 text-xs text-red-400 font-semibold hover:bg-zinc-800 rounded-lg transition-colors flex items-center space-x-1 disabled:opacity-40"
          >
            <MinusCircle className="w-4 h-4 text-red-400" />
            <span>Dispatch (Reduce)</span>
          </button>

          <button
            onClick={() => onTriggerAdjustStock(product)}
            className="px-3.5 py-1.5 bg-zinc-900 border border-zinc-800 text-xs text-amber-400 font-semibold hover:bg-zinc-800 rounded-lg transition-colors flex items-center space-x-1"
          >
            <RefreshCw className="w-4 h-4 text-amber-400" />
            <span>Direct Adjust (Audit)</span>
          </button>
          
          {isAdmin && (
            <button
              onClick={() => onEdit(product.id)}
              className="px-3.5 py-1.5 bg-[#D4AF37] hover:bg-yellow-500 font-bold text-xs text-black rounded-lg transition-colors flex items-center space-x-1"
            >
              <Edit className="w-3.5 h-3.5" />
              <span>Modify Attributes</span>
            </button>
          )}
        </div>
      </div>

      {/* Main product profile card layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Profile Card Block */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-[#121212] border border-zinc-900 rounded-xl overflow-hidden shadow-lg p-6 relative">
            
            {/* Status indicators */}
            <div className="absolute right-6 top-6">
              {isOOS ? (
                <span className="p-2 border border-red-500/20 bg-red-950/20 text-red-400 text-[10px] font-bold uppercase tracking-wider font-mono rounded">
                  OUT OF STOCK
                </span>
              ) : isLowStock ? (
                <span className="p-2 border border-amber-500/20 bg-amber-950/20 text-[#D4AF37] text-[10px] font-bold uppercase tracking-wider font-mono rounded animate-pulse">
                  LOW STOCK ALERT
                </span>
              ) : (
                <span className="p-2 border border-emerald-500/25 bg-emerald-950/20 text-emerald-300 text-[10px] font-bold uppercase tracking-wider font-mono rounded">
                  STOCK ADEQUATE
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 pb-6 border-b border-zinc-900">
              {/* Product Large image */}
              {product.image_url ? (
                <img
                  referrerPolicy="no-referrer"
                  src={product.image_url}
                  alt={product.product_name}
                  className="w-24 h-24 object-cover rounded-xl bg-neutral-950 border border-zinc-800 shadow"
                />
              ) : (
                <div className="w-24 h-24 rounded-xl bg-[#1C1C1C] border border-zinc-800 text-[#D4AF37] flex items-center justify-center">
                  <Package className="w-12 h-12 stroke-[1.5]" />
                </div>
              )}

              <div className="space-y-1">
                <span className="text-[10px] font-mono uppercase bg-[#D4AF37]/10 text-[#D4AF37] px-2 py-0.5 rounded font-bold">
                  {product.brand}
                </span>
                <h2 className="text-2xl font-bold tracking-tight text-white mb-1 font-sans">{product.product_name}</h2>
                <p className="text-xs font-mono text-zinc-400">
                  SKU ID Ref: <span className="text-white font-semibold">{product.sku}</span> • Category: <span className="text-white font-semibold">{product.category}</span>
                </p>
              </div>
            </div>

            {/* Sub detail specs mapping */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-6 border-b border-zinc-900">
              
              {/* Current Quantity */}
              <div className="bg-[#171717] p-4 rounded-lg border border-zinc-950">
                <div className="flex items-center space-x-1 text-[#8E8E8E] text-[10px] uppercase font-mono tracking-wider font-bold">
                  <Layers className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Physical Stock</span>
                </div>
                <p className="text-xl font-bold font-mono text-white mt-2">{product.quantity} <span className="text-xs text-neutral-400 font-normal">units</span></p>
              </div>

              {/* Threshold Level */}
              <div className="bg-[#171717] p-4 rounded-lg border border-zinc-950">
                <div className="flex items-center space-x-1 text-[#8E8E8E] text-[10px] uppercase font-mono tracking-wider font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Min Threshold</span>
                </div>
                <p className="text-xl font-bold font-mono text-white mt-2">{product.min_threshold} <span className="text-xs text-neutral-400 font-normal">units</span></p>
              </div>

              {/* Purchase price (Admin strictly locked) */}
              <div className="bg-[#171717] p-4 rounded-lg border border-zinc-950">
                <div className="flex items-center space-x-1 text-[#8E8E8E] text-[10px] uppercase font-mono tracking-wider font-bold">
                  <DollarSign className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Cost Price</span>
                </div>
                <p className="text-xl font-bold font-mono text-[#D4AF37] mt-2">
                  {isAdmin ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(product.purchase_price) : "LOCKED"}
                </p>
              </div>

              {/* Selling price (Admin strictly locked) */}
              <div className="bg-[#171717] p-4 rounded-lg border border-zinc-950">
                <div className="flex items-center space-x-1 text-[#8E8E8E] text-[10px] uppercase font-mono tracking-wider font-bold">
                  <ShoppingBag className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Selling Price</span>
                </div>
                <p className="text-xl font-bold font-mono text-emerald-400 mt-2">
                  {isAdmin ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(product.selling_price) : "LOCKED"}
                </p>
              </div>
            </div>

            {/* Bottom aggregate card value (Admin only) */}
            {isAdmin && (
              <div className="py-4 px-5 rounded-lg bg-[#D4AF37]/5 border border-[#D4AF37]/15 flex justify-between items-center">
                <div className="text-xs text-zinc-400 font-mono">
                  Calculated Inventory Value (Qty × Cost):
                </div>
                <div className="text-base font-bold font-mono text-[#D4AF37]">
                  {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(product.quantity * product.purchase_price)}
                </div>
              </div>
            )}

            {/* Notes Section */}
            <div className="pt-6">
              <div className="flex items-center space-x-2 text-zinc-400 text-xs font-mono uppercase tracking-wider mb-2 select-none">
                <FileText className="w-4 h-4" />
                <span>Notes / Fixture Specifications</span>
              </div>
              <div className="bg-[#181818] p-4 rounded-lg border border-zinc-950 text-xs text-zinc-300 leading-relaxed font-sans">
                {product.notes || "No notes or specific electrical properties logged for this light component."}
              </div>
            </div>
          </div>

          {/* Supplier Info card block */}
          <div className="bg-[#121212] border border-zinc-900 rounded-xl p-6 shadow-lg">
            <div className="flex items-center space-x-2 border-b border-zinc-800 pb-3 mb-4 select-none">
              <Truck className="w-4.5 h-4.5 text-[#D4AF37]" />
              <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Linked Distributor Details</h3>
            </div>

            {supplier ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-sans">
                <div>
                  <span className="text-[10px] text-[#8E8E8E] uppercase font-mono tracking-wider block">Company Distributor</span>
                  <p className="text-sm font-semibold text-white mt-1">{supplier.supplier_name}</p>
                </div>
                <div>
                  <span className="text-[10px] text-[#8E8E8E] uppercase font-mono tracking-wider block">Telephone Contract</span>
                  <p className="text-zinc-300 mt-1">{supplier.phone || "No phone registered"}</p>
                </div>
                <div>
                  <span className="text-[10px] text-[#8E8E8E] uppercase font-mono tracking-wider block">Contract Email Address</span>
                  <p className="text-zinc-300 mt-1">{supplier.email || "No email registered"}</p>
                </div>
                <div>
                  <span className="text-[10px] text-[#8E8E8E] uppercase font-mono tracking-wider block">Warehouse Address</span>
                  <p className="text-zinc-300 mt-1">{supplier.address || "No address logged"}</p>
                </div>
                
                {product.last_movement_at && (
                  <div className="md:col-span-2 pt-2 border-t border-zinc-910">
                    <span className="text-[10px] text-[#8E8E8E] uppercase font-mono tracking-wider block">Last Stock Movement Stamp</span>
                    <p className="text-zinc-300 mt-1 font-mono flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" /> {new Date(product.last_movement_at).toLocaleString()}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-6 text-center bg-zinc-900/40 rounded-lg border border-dashed border-zinc-800/60 text-zinc-500 font-mono text-xs">
                ⚠️ No Supplier Linked. Link a supplier partner in Edit form to secure replenishment pipelines.
              </div>
            )}
          </div>
        </div>

        {/* Chronological Movements Timeline Column Right */}
        <div className="lg:col-span-1 bg-[#121212] border border-zinc-900 rounded-xl p-6 shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 border-b border-zinc-800 pb-3 mb-5 select-none">
              <History className="w-4.5 h-4.5 text-[#D4AF37]" />
              <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Movement Ledger Timeline</h3>
            </div>

            <div className="space-y-6 overflow-y-auto max-h-128 pr-1 scrollbar-thin relative pl-4 border-l-2 border-zinc-850">
              {!movements || movements.length === 0 ? (
                <div className="py-16 text-center text-zinc-500 font-mono text-xs pl-0">
                  No chronological stock adjustments found.
                </div>
              ) : (
                movements.map((mov, index) => {
                  const isAdd = mov.movement_type === "add" || mov.movement_type === "import";
                  const isRemove = mov.movement_type === "remove";
                  const isCorrection = mov.movement_type === "correction";

                  // Timeline circle color classes
                  let dotColor = "bg-amber-500 ring-amber-950";
                  let badgeColor = "bg-amber-950/40 text-amber-300 border-amber-500/20";
                  
                  if (isAdd) {
                    dotColor = "bg-emerald-500 ring-emerald-950";
                    badgeColor = "bg-emerald-950/40 text-emerald-400 border-emerald-500/20";
                  } else if (isRemove) {
                    dotColor = "bg-red-500 ring-red-950";
                    badgeColor = "bg-red-950/30 text-red-400 border-red-500/20";
                  }

                  return (
                    <div key={mov.id} className="relative select-none text-xs">
                      {/* Floating Timeline dot indicator */}
                      <span className={`absolute -left-6.5 top-0.5 w-3.5 h-3.5 rounded-full ring-4 ${dotColor} z-10`} />

                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className={`font-mono text-[9px] font-bold border px-1.5 py-0.5 rounded uppercase leading-none ${badgeColor}`}>
                            {mov.quantity > 0 ? `+${mov.quantity}` : `${mov.quantity}`} units
                          </span>
                          <span className="text-[10px] text-zinc-500 font-mono font-bold">
                            {new Date(mov.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        
                        <p className="font-semibold text-white text-xs mt-1 leading-normal">{mov.reason || "Manual Stock Adjustment"}</p>
                        
                        <div className="flex items-center space-x-1.5 text-[10px] text-zinc-400 font-mono mt-0.5">
                          <User className="w-3.5 h-3.5 text-[#D4AF37] stroke-[2.5]" />
                          <span>{mov.user_name} ({mov.user_role || "Staff"})</span>
                        </div>
                        
                        <div className="text-[9px] text-[#8E8E8E] font-mono mt-1 pt-1 border-t border-zinc-910">
                          Trace: {mov.previous_quantity} → {mov.new_quantity} current
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          
          <div className="pt-4 border-t border-zinc-800 mt-6 flex justify-between items-center text-[10px] text-[#8E8E8E] font-mono select-none">
            <span className="flex items-center gap-1 text-[#D4AF37] font-bold"><ShieldCheck className="w-3.5 h-3.5" /> Immutable ledger records</span>
            <span>Total logs: {movements?.length || 0}</span>
          </div>
        </div>

      </div>
    </div>
  );
}
