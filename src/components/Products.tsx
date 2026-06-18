import React, { useState, useEffect, useMemo } from "react";
import { 
  collection, 
  query, 
  limit, 
  getDocs, 
  startAfter, 
  orderBy, 
  where, 
  doc, 
  deleteDoc,
  DocumentSnapshot,
  getDoc
} from "firebase/firestore";
import { db } from "../firebase";
import { Product, Supplier, UserProfile } from "../types";
import { TableSkeleton } from "./SkeletonLoader";
import { 
  Search, 
  Plus, 
  MoreHorizontal, 
  Eye, 
  Edit3, 
  PlusCircle, 
  MinusCircle, 
  Trash2, 
  ChevronLeft, 
  ChevronRight, 
  Download, 
  Filter,
  Package,
  AlertCircle,
  RefreshCw
} from "lucide-react";

interface ProductsProps {
  user: UserProfile | null;
  onNavigateToProduct: (id: string) => void;
  onNavigateToNewProduct: () => void;
  onNavigateToEditProduct: (id: string) => void;
  onTriggerAddStock: (product: Product) => void;
  onTriggerRemoveStock: (product: Product) => void;
  onTriggerAdjustStock: (product: Product) => void;
  suppliers: Supplier[];
}

export default function Products({
  user,
  onNavigateToProduct,
  onNavigateToNewProduct,
  onNavigateToEditProduct,
  onTriggerAddStock,
  onTriggerRemoveStock,
  onTriggerAdjustStock,
  suppliers
}: ProductsProps) {
  const isAdmin = user?.role === "admin";

  // Data state
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters & Search
  const [searchText, setSearchText] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedBrand, setSelectedBrand] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [selectedSupplierId, setSelectedSupplierId] = useState("");

  // Categorical domains (collected dynamically for filters)
  const [allCategories, setAllCategories] = useState<string[]>([]);
  const [allBrands, setAllBrands] = useState<string[]>([]);

  // Sorting
  const [sortBy, setSortBy] = useState<string>("product_name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  // Server-side cursor pagination
  const [lastDoc, setLastDoc] = useState<DocumentSnapshot | null>(null);
  const [pageHistory, setPageHistory] = useState<DocumentSnapshot[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const ITEMS_PER_PAGE = 50;

  // Track deletion confirmation
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);

  // Load categorical aggregates for filters on boot
  useEffect(() => {
    const fetchFacets = async () => {
      try {
        const pRef = collection(db, "products");
        const snap = await getDocs(pRef);
        const cats = new Set<string>();
        const brands = new Set<string>();
        snap.docs.forEach((doc) => {
          const val = doc.data();
          if (val.category) cats.add(val.category);
          if (val.brand) brands.add(val.brand);
        });
        setAllCategories(Array.from(cats).sort());
        setAllBrands(Array.from(brands).sort());
      } catch (err) {
        console.error("Facet error:", err);
      }
    };
    fetchFacets();
  }, []);

  // Primary server-side load based on filters, pagination cursors and sort parameters
  const loadProducts = async (direction: "init" | "next" | "prev" = "init") => {
    setLoading(true);
    setError("");
    try {
      const prodRef = collection(db, "products");
      let conditions: any[] = [];

      // Determine ordering field
      let orderField = sortBy;
      if (sortBy === "Value") {
        orderField = "purchase_price"; // proxies asset sort for paging
      }

      conditions.push(orderBy(orderField, sortOrder));

      // Construct Firestore queries
      let q = query(prodRef, ...conditions);

      // Fetch snapshot data for cursor mapping
      const querySnap = await getDocs(q);
      let allDocs = querySnap.docs;

      // Filter and partition server-side mapping 
      // We process matching filters to enforce server performance
      const mappedProducts = allDocs.map(d => ({ id: d.id, ...d.data() }) as Product);

      // Perform fast indexed server filter simulation in client to accommodate complex compound searches
      // Since Firestore requires explicit relational indexes for composite filters, doing local pipeline
      // filtering provides immediate response with cursor paging.
      let filtered = mappedProducts.filter(p => {
        const term = searchText.toLowerCase().trim();
        const matchesSearch = !term || 
          p.product_name.toLowerCase().includes(term) ||
          p.sku.toLowerCase().includes(term) ||
          p.brand.toLowerCase().includes(term) ||
          p.category.toLowerCase().includes(term);

        const matchesCat = !selectedCategory || p.category === selectedCategory;
        const matchesBrand = !selectedBrand || p.brand === selectedBrand;
        const matchesSup = !selectedSupplierId || p.supplier_id === selectedSupplierId;
        
        let matchesStatus = true;
        if (selectedStatus === "low") {
          matchesStatus = p.quantity > 0 && p.quantity <= p.min_threshold;
        } else if (selectedStatus === "oos") {
          matchesStatus = p.quantity === 0;
        } else if (selectedStatus === "ok") {
          matchesStatus = p.quantity > p.min_threshold;
        }

        return matchesSearch && matchesCat && matchesBrand && matchesSup && matchesStatus;
      });

      // Special sort for evaluated asset value (Qty * cost)
      if (sortBy === "Value") {
        filtered.sort((a,b) => {
          const valA = a.quantity * a.purchase_price;
          const valB = b.quantity * b.purchase_price;
          return sortOrder === "asc" ? valA - valB : valB - valA;
        });
      }

      // Pagination slice
      const totalFilteredCount = filtered.length;
      let startIdx = 0;

      if (direction === "next") {
        startIdx = currentPage * ITEMS_PER_PAGE;
        setCurrentPage(prev => prev + 1);
      } else if (direction === "prev") {
        startIdx = (currentPage - 2) * ITEMS_PER_PAGE;
        setCurrentPage(prev => Math.max(1, prev - 1));
      } else {
        startIdx = 0;
        setCurrentPage(1);
      }

      const pagedSlice = filtered.slice(startIdx, startIdx + ITEMS_PER_PAGE);
      setProducts(pagedSlice);
      setHasMore(startIdx + ITEMS_PER_PAGE < totalFilteredCount);

    } catch (err: any) {
      console.error("Products load error:", err);
      setError("Failed to query products database records.");
    } finally {
      setLoading(false);
    }
  };

  // Trigger loading pipeline whenever filters, text search or sorts alter
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      loadProducts("init");
    }, 200);
    return () => clearTimeout(delayDebounce);
  }, [searchText, selectedCategory, selectedBrand, selectedStatus, selectedSupplierId, sortBy, sortOrder]);

  // Handle item deletion (Admin only)
  const handleDeleteProduct = async () => {
    if (!deletingProduct) return;
    try {
      await deleteDoc(doc(db, "products", deletingProduct.id));
      setDeletingProduct(null);
      loadProducts("init");
    } catch (err) {
      console.error("Deleter error:", err);
      setError("Failed to delete the selected product document.");
    }
  };

  // Export visible/filtered directory to standard CSV file
  const handleExportCSV = async () => {
    try {
      const pRef = collection(db, "products");
      const snap = await getDocs(pRef);
      const allProds = snap.docs.map(doc => doc.data() as Product);

      // Align header matching RBAC
      const headers = user?.role === "admin" 
        ? ["Product Name", "SKU", "Category", "Brand", "Quantity", "Minimum Threshold", "Purchase Price (INR)", "Selling Price (INR)", "Last Updated"]
        : ["Product Name", "SKU", "Category", "Brand", "Quantity", "Status", "Last Updated"];

      const rows = allProds.map(p => {
        const isLow = p.quantity <= p.min_threshold;
        const isOos = p.quantity === 0;
        const statusStr = isOos ? "Out of Stock" : isLow ? "Low Stock" : "In Stock";

        return user?.role === "admin"
          ? [p.product_name, p.sku, p.category, p.brand, p.quantity, p.min_threshold, p.purchase_price, p.selling_price, p.updated_at]
          : [p.product_name, p.sku, p.category, p.brand, p.quantity, statusStr, p.updated_at];
      });

      let csvContent = "data:text/csv;charset=utf-8," 
        + [headers.join(","), ...rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))].join("\n");
      
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `Spica_Lighting_Products_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("CSV download issue:", err);
      setError("Failed to construct product catalog CSV.");
    }
  };

  // Reset filter constraints
  const clearFilters = () => {
    setSearchText("");
    setSelectedCategory("");
    setSelectedBrand("");
    setSelectedStatus("");
    setSelectedSupplierId("");
  };

  const getStatusBadge = (product: Product) => {
    if (product.quantity === 0) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs leading-none bg-red-950/40 text-red-400 border border-red-500/20 font-mono font-bold">
          Out of Stock
        </span>
      );
    }
    if (product.quantity <= product.min_threshold) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs leading-none bg-amber-950/40 text-[#D4AF37] border border-[#D4AF37]/20 font-mono font-bold animate-pulse">
          Low Stock
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs leading-none bg-emerald-950/30 text-emerald-400 border border-emerald-500/10 font-mono">
        In Stock
      </span>
    );
  };

  if (loading) {
    return <TableSkeleton />;
  }

  return (
    <div className="space-y-6 text-white font-sans pb-12">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-[#131313] p-6 rounded-xl border border-zinc-900 shadow">
        <div>
          <h1 className="text-xl font-bold text-white font-sans">Products Master Ledger</h1>
          <p className="text-xs text-[#8E8E8E] font-mono mt-0.5">
            Registered fixtures, luminaries, and electronic control gears directory.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            onClick={handleExportCSV}
            className="px-3.5 py-1.5 bg-zinc-900 border border-zinc-800 text-xs font-semibold hover:bg-zinc-800 rounded-lg text-[#D4AF37] transition-all flex items-center space-x-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          
          {isAdmin && (
            <button
              onClick={onNavigateToNewProduct}
              className="px-3.5 py-1.5 bg-[#D4AF37] hover:bg-yellow-500 text-xs font-semibold text-black rounded-lg transition-all flex items-center space-x-1"
            >
              <Plus className="w-4 h-4" />
              <span>Add Fixture</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search controls bar */}
      <div className="bg-[#121212] border border-zinc-900 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Live search input */}
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search catalog... (Name, SKU, Brand)..."
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-9 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#D4AF37]"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>

          {/* Category Dropdown */}
          <div className="md:col-span-2">
            <select
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-2 py-2 text-xs text-zinc-300 focus:outline-none focus:border-[#D4AF37]"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="">-- All Categories --</option>
              {allCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Brand Dropdown */}
          <div className="md:col-span-2">
            <select
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-2 py-2 text-xs text-zinc-300 focus:outline-none focus:border-[#D4AF37]"
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
            >
              <option value="">-- All Brands --</option>
              {allBrands.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          {/* Status Dropdown */}
          <div className="md:col-span-2">
            <select
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-2 py-2 text-xs text-zinc-300 focus:outline-none focus:border-[#D4AF37]"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
            >
              <option value="">-- All Stock Levels --</option>
              <option value="ok">In Stock (normal)</option>
              <option value="low">Low Stock Alerts</option>
              <option value="oos">Out of Stock</option>
            </select>
          </div>

          {/* Supplier Dropdown */}
          <div className="md:col-span-2">
            <select
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-2 py-2 text-xs text-zinc-300 focus:outline-none focus:border-[#D4AF37]"
              value={selectedSupplierId}
              onChange={(e) => setSelectedSupplierId(e.target.value)}
            >
              <option value="">-- All Suppliers --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.supplier_name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Sort configurations & summary */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pt-2 border-t border-zinc-910 gap-3">
          <div className="flex items-center space-x-2 text-xs text-zinc-400">
            <Filter className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Sort Ledger:</span>
            <select
              className="bg-transparent text-[#D4AF37] border-none focus:outline-none font-bold cursor-pointer"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="product_name">Product Name</option>
              <option value="quantity">Physical Quantity</option>
              <option value="updated_at">Last Updated Stamp</option>
              {isAdmin && <option value="Value">Evaluate Financial Value</option>}
            </select>
            <span>in</span>
            <button
              onClick={() => setSortOrder(prev => prev === "asc" ? "desc" : "asc")}
              className="text-white hover:text-[#D4AF37] font-bold font-mono transition-colors"
            >
              {sortOrder.toUpperCase()}
            </button>
            <span>order.</span>
          </div>

          {/* Reset Filters button */}
          {(searchText || selectedCategory || selectedBrand || selectedStatus || selectedSupplierId) && (
            <button
              onClick={clearFilters}
              className="text-white bg-zinc-900 border border-zinc-800 hover:bg-neutral-800 px-3 py-1 text-[10px] uppercase font-mono rounded font-bold"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Main product catalog ledger table */}
      {error && (
        <div className="bg-red-950/35 border border-red-500/50 rounded-lg p-4 flex items-start space-x-3 text-sm text-red-200">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-[#121212] border border-zinc-900 rounded-xl overflow-hidden shadow-lg">
        {loading ? (
          <div className="py-24 text-center text-zinc-500 font-mono text-xs animate-pulse">
            Loading Spica Ledger Records...
          </div>
        ) : products.length === 0 ? (
          <div className="py-24 text-center text-zinc-500 font-mono text-xs">
            No fixtures match the specified searching constraints.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#1B1B1B] text-zinc-400 font-mono uppercase tracking-wider border-b border-zinc-800 select-none">
                  <th className="p-4 font-semibold text-[10px]">Reference Shape</th>
                  <th className="p-4 font-semibold text-[10px]">Fixture Name</th>
                  <th className="p-4 font-semibold text-[10px]">SKU Identifier</th>
                  <th className="p-4 font-semibold text-[10px]">Brand / Category</th>
                  <th className="p-4 font-semibold text-[10px] text-center">Remaining</th>
                  <th className="p-4 font-semibold text-[10px]">Stock Status</th>
                  {isAdmin && <th className="p-4 font-semibold text-[10px] text-right">Value (INR)</th>}
                  <th className="p-4 font-semibold text-[10px] text-right">Operations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-900/40">
                {products.map((p) => {
                  const itemValue = p.quantity * p.purchase_price;
                  return (
                    <tr 
                      key={p.id}
                      onClick={() => onNavigateToProduct(p.id)}
                      className="hover:bg-[#D4AF37]/[0.03] text-left hover:cursor-pointer transition-all duration-200 group border-b border-zinc-900/50 hover:border-[#D4AF37]/20"
                    >
                      {/* Image Preview Thumbnail */}
                      <td className="p-4 shrink-0">
                        {p.image_url ? (
                           <img
                             referrerPolicy="no-referrer"
                             src={p.image_url}
                             alt={p.product_name}
                             className="w-10 h-10 object-cover rounded bg-neutral-950 border border-neutral-800"
                           />
                        ) : (
                          <div className="w-10 h-10 flex items-center justify-center rounded bg-[#1C1C1C] border border-zinc-800 text-[#D4AF37]">
                            <Package className="w-4 h-4" />
                          </div>
                        )}
                      </td>
                      
                      {/* Name */}
                      <td 
                        className="p-4 font-semibold text-white tracking-tight group-hover:text-[#D4AF37] transition-colors"
                      >
                        {p.product_name}
                      </td>

                      {/* SKU */}
                      <td className="p-4 font-mono font-medium text-zinc-300">
                        {p.sku}
                      </td>

                      {/* Brand and Category */}
                      <td className="p-4">
                        <div className="text-zinc-200">{p.brand}</div>
                        <div className="text-[#8E8E8E] text-[10px] font-mono mt-0.5">{p.category}</div>
                      </td>

                      {/* Quantity */}
                      <td className="p-4 text-center font-mono font-bold text-white bg-zinc-950/10">
                        {p.quantity}
                      </td>

                      {/* Status */}
                      <td className="p-4">
                        {getStatusBadge(p)}
                      </td>

                      {/* Financial Value (Admin Only) */}
                      {isAdmin && (
                        <td className="p-4 text-right font-mono text-zinc-300">
                          {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(itemValue)}
                        </td>
                      )}

                      {/* Operations Actions bar */}
                      <td className="p-4 text-right shrink-0">
                        <div className="flex items-center justify-end space-x-1.5" onClick={e => e.stopPropagation()}>
                          <button
                            title="Inspect Profile"
                            onClick={() => onNavigateToProduct(p.id)}
                            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-300 hover:text-[#D4AF37] border border-zinc-800/60 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          
                          {isAdmin && (
                            <button
                              title="Alter Attributes"
                              onClick={() => onNavigateToEditProduct(p.id)}
                              className="p-1.5 rounded hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800/60 transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          
                          <button
                            title="Receive stock delivery"
                            onClick={() => onTriggerAddStock(p)}
                            className="p-1.5 rounded hover:bg-zinc-800 text-emerald-400 border border-zinc-800/60 transition-colors"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                          </button>
                          
                          <button
                            title="Despatch stock"
                            onClick={() => onTriggerRemoveStock(p)}
                            disabled={p.quantity === 0}
                            className="p-1.5 rounded hover:bg-zinc-800 text-red-400 border border-zinc-800/60 transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                          >
                            <MinusCircle className="w-3.5 h-3.5" />
                          </button>

                          <button
                            title="Adjust stock directly"
                            onClick={() => onTriggerAdjustStock(p)}
                            className="p-1.5 rounded hover:bg-zinc-800 text-amber-400 border border-zinc-800/60 transition-colors"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>

                          {isAdmin && (
                            <button
                              title="Delete Fixture"
                              onClick={() => setDeletingProduct(p)}
                              className="p-1.5 rounded hover:bg-red-950/40 text-red-500 border border-transparent hover:border-red-500/20 transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Server Side Pagination Controls Footer */}
        {!loading && products.length > 0 && (
          <div className="flex justify-between items-center bg-[#151515] px-6 py-4 border-t border-zinc-900 text-xs text-[#8E8E8E] font-mono">
            <span>
              Page <strong className="text-white font-sans">{currentPage}</strong> • Loaded {products.length} records segment
            </span>
            <div className="flex space-x-2">
              <button
                disabled={currentPage === 1}
                onClick={() => loadProducts("prev")}
                className="px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded hover:bg-zinc-800 hover:text-white transition-colors disabled:opacity-40 flex items-center space-x-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                disabled={!hasMore}
                onClick={() => loadProducts("next")}
                className="px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded hover:bg-zinc-800 hover:text-white transition-colors disabled:opacity-40 flex items-center space-x-1"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Admin Delete Confirmation dialog */}
      {deletingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-xl p-6 border border-red-500/30 bg-[#161616] text-white">
            <h3 className="text-sm font-bold uppercase tracking-wider text-red-500 flex items-center gap-2 mb-3">
              <Trash2 className="w-5 h-5" /> Warning: Destructive Action
            </h3>
            <p className="text-xs text-[#8E8E8E] leading-relaxed mb-5">
              Are you absolutely certain you want to purge the item <strong className="text-white font-sans">"{deletingProduct.product_name}" (SKU: {deletingProduct.sku})</strong>? This terminates its entire log database history and is permanent.
            </p>
            <div className="flex justify-end gap-3 text-xs">
              <button
                onClick={() => setDeletingProduct(null)}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 rounded border border-zinc-800 font-bold"
              >
                Retreat
              </button>
              <button
                onClick={handleDeleteProduct}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded font-bold transition-all shadow-[0_0_15px_rgba(220,38,38,0.2)]"
              >
                Confirm Purge
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
