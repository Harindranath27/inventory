import React, { useState, useEffect, useMemo } from "react";
import { motion } from "motion/react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  doc, 
  getDoc,
  setDoc
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { Product, Supplier, StockMovement, UserProfile } from "./types";

// Import Sidebar & Command Palette components
import Sidebar from "./components/Sidebar";
import CommandPalette from "./components/CommandPalette";
import { AddStockModal, RemoveStockModal, AdjustStockModal } from "./components/StockModals";

// Import Tabs Pages
import StartScreen from "./components/StartScreen";
import Login from "./components/Login";
import Dashboard from "./components/Dashboard";
import Products from "./components/Products";
import ProductDetail from "./components/ProductDetail";
import AddProduct from "./components/AddProduct";
import Logs from "./components/Logs";
import LowStock from "./components/LowStock";
import Suppliers from "./components/Suppliers";
import Reports from "./components/Reports";
import Import from "./components/Import";
import Settings from "./components/Settings";
import ProjectQuotations from "./components/ProjectQuotations";

// Offline syncing helpers
import { getOfflineQueue, processOfflineQueue } from "./utils/offlineQueue";

// Lucide icons
import { 
  Bell, 
  Search, 
  Wifi, 
  WifiOff, 
  CheckCircle2, 
  X,
  AlertTriangle,
  Sparkles,
  Zap,
  RefreshCw
} from "lucide-react";

export default function App() {
  // Auth state
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [hasEnteredSystem, setHasEnteredSystem] = useState(false);

  // Collections state
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  // Navigation tab routing state
  const [currentTab, setCurrentTab] = useState<string>("dashboard");
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);

  // Layout controllers & overlays
  const [commandOpen, setCommandOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  
  // Real-time Stock modal target anchors
  const [activeRefillProduct, setActiveRefillProduct] = useState<Product | null>(null);
  const [activeDispatchProduct, setActiveDispatchProduct] = useState<Product | null>(null);
  const [activeAdjustProduct, setActiveAdjustProduct] = useState<Product | null>(null);

  // Network connection status state tracking
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [queueSize, setQueueSize] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState("");

  // Product detail reload tick helper
  const [detailReloadTrigger, setDetailReloadTrigger] = useState(0);

  // Monitor network switches dynamically
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      attemptQueueFlush();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setQueueSize(getOfflineQueue().length);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    setQueueSize(getOfflineQueue().length);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [user]);

  // Flush queued transactions upon online connection restoration
  const attemptQueueFlush = async () => {
    if (!user) return;
    const queue = getOfflineQueue();
    if (queue.length === 0) return;

    setSyncing(true);
    setSyncBanner("Synchronizing offline stock adjustments to Spica Cloud...");
    try {
      await processOfflineQueue(user, (action, status, message) => {
        console.log(`Sync complete: ${status} - ${message}`);
      });
      setQueueSize(getOfflineQueue().length);
      setSyncBanner("Sync Completed. Local movements merged successfully!");
      setDetailReloadTrigger(prev => prev + 1);
      setTimeout(() => setSyncBanner(""), 3000);
    } catch (err: any) {
      console.error("Offline sync error:", err);
      setSyncBanner("Sync conflicted. Merges pending network restabilisation.");
      setTimeout(() => setSyncBanner(""), 5000);
    } finally {
      setSyncing(false);
    }
  };

  // Setup Firebase Auth State Listeners
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (srvUser) => {
      if (srvUser) {
        try {
          const userRef = doc(db, "users", srvUser.uid);
          const userSnap = await getDoc(userRef);

          if (userSnap.exists()) {
            setUser(userSnap.data() as UserProfile);
          } else {
            // Seed a fallback account database record
            const fallback: UserProfile = {
              id: srvUser.uid,
              name: srvUser.displayName || (srvUser.email === "admin@spica.com" ? "John Admin" : "Priya Staff"),
              email: srvUser.email || "staff@spica.com",
              role: srvUser.email === "admin@spica.com" ? "admin" : "staff",
              created_at: new Date().toISOString()
            };
            await setDoc(userRef, fallback);
            setUser(fallback);
          }
        } catch (err) {
          console.error("User profile sync error:", err);
        }
      } else {
        setUser(null);
      }
      setAuthLoading(false);
    });

    return unsub;
  }, []);

  // Setup Reactive real-time Snapshots on Database collections
  useEffect(() => {
    if (!user) return;

    // 1. Snapshot monitor products catalog
    const unsubProducts = onSnapshot(collection(db, "products"), (snap) => {
      const list = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Product);
      setProducts(list);
    }, (err) => console.error("Products snap fetch failed:", err));

    // 2. Snapshot monitor supplier registry
    const unsubSuppliers = onSnapshot(collection(db, "suppliers"), (snap) => {
      const list = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Supplier);
      setSuppliers(list);
    }, (err) => console.error("Suppliers snap fetch failed:", err));

    // 3. Snapshot monitor movements logs sorted chronologically
    const unsubMovements = onSnapshot(query(collection(db, "stock_movements"), orderBy("created_at", "desc")), (snap) => {
      const list = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as StockMovement);
      setMovements(list);
    }, (err) => console.error("Movements snap fetch failed:", err));

    // Auto attempt sync check on login
    attemptQueueFlush();

    return () => {
      unsubProducts();
      unsubSuppliers();
      unsubMovements();
    };
  }, [user]);

  // Command palette global key listener shortcut key hook (Ctrl / Cmd + K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // User trigger Logout Terminate Session
  const handleLogout = async () => {
    try {
      await signOut(auth);
      setUser(null);
      setCurrentTab("dashboard");
    } catch (err) {
      console.error("Auth logout failure:", err);
    }
  };

  // Safe navigation wrapper: Clear selected details when moving tabs
  const handleSetTab = (tab: string) => {
    setCurrentTab(tab);
    setNotificationsOpen(false);
    if (!tab.startsWith("products/")) {
      setSelectedProductId(null);
    }
  };

  const handleNavigateToProductProfile = (productId: string) => {
    setSelectedProductId(productId);
    setCurrentTab("products/detail");
  };

  const handleNavigateToEditProductForm = (productId: string) => {
    setSelectedProductId(productId);
    setCurrentTab("products/edit");
  };

  const handleNavigateToNewProductForm = () => {
    setSelectedProductId(null);
    setCurrentTab("products/new");
  };

  // Re-pull user settings profile
  const handleRefreshUser = async () => {
    if (!user) return;
    try {
      const snap = await getDoc(doc(db, "users", user.id));
      if (snap.exists()) {
        setUser(snap.data() as UserProfile);
      }
    } catch (err) {
      console.error("User refresh issue:", err);
    }
  };

  // Compute urgent alerts on-the-fly for the local Notifications Dropdown
  const notificationsList = useMemo(() => {
    const alerts: { id: string; type: "low" | "oos" | "new" | "adjustment" | "supplier" | "import"; message: string; productId?: string }[] = [];
    
    // 1. OOS and Low Stock Alerts
    products.forEach((p) => {
      if (p.quantity === 0) {
        alerts.push({
          id: `notif-oos-${p.id}`,
          type: "oos",
          message: `🚨 OUT OF STOCK: "${p.product_name}" is empty.`,
          productId: p.id
        });
      } else if (p.quantity <= p.min_threshold) {
        alerts.push({
          id: `notif-low-${p.id}`,
          type: "low",
          message: `⚠️ LOW STOCK: "${p.product_name}" drops to ${p.quantity} units.`,
          productId: p.id
        });
      }

      // 2. New Product Alert (registered in last 48 hours)
      if (p.created_at) {
        const diffMs = Date.now() - new Date(p.created_at).getTime();
        const diffHours = diffMs / (1000 * 60 * 60);
        if (diffHours < 48) {
          alerts.push({
            id: `notif-new-${p.id}`,
            type: "new",
            message: `✨ NEW FIXTURE: "${p.product_name}" registered.`,
            productId: p.id
          });
        }
      }
    });

    // 3. Recent Stock Adjustments & Imports (From recent movements)
    const recentMovements = [...movements].slice(0, 5);
    recentMovements.forEach((m) => {
      const prodName = m.product_name || `SKU ${m.sku}`;
      if (m.movement_type === "import") {
        alerts.push({
          id: `notif-import-${m.id}`,
          type: "import",
          message: `📦 CSV IMPORT: Loaded ${m.quantity_change} units for "${prodName}".`,
          productId: m.product_id
        });
      } else if (m.movement_type === "correction") {
        alerts.push({
          id: `notif-adjustment-${m.id}`,
          type: "adjustment",
          message: `⚙️ ADJ CORRECTION: "${prodName}" adjusted by ${m.quantity_change > 0 ? "+" : ""}${m.quantity_change}.`,
          productId: m.product_id
        });
      } else if (m.movement_type === "add" || m.movement_type === "remove") {
        alerts.push({
          id: `notif-adjustment-${m.id}`,
          type: "adjustment",
          message: `🔄 QUANTITY RECORD: "${prodName}" updated by ${m.quantity_change > 0 ? "+" : ""}${m.quantity_change} units.`,
          productId: m.product_id
        });
      }
    });

    // 4. Supplier Alerts
    suppliers.slice(0, 2).forEach((s) => {
      alerts.push({
        id: `notif-supplier-${s.id}`,
        type: "supplier",
        message: `🚚 SUPPLIER ACTIVE: "${s.name}" is verified.`,
      });
    });

    return alerts;
  }, [products, movements, suppliers]);

  // Loading Splash Screen
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#070707] flex flex-col items-center justify-center space-y-4 font-sans select-none relative">
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#D4AF37]/5 blur-[120px] rounded-full pointer-events-none" />
        
        <div className="w-12 h-12 rounded-xl bg-zinc-950 border border-[#D4AF37]/20 shadow-md flex items-center justify-center animate-pulse">
          <Zap className="w-6 h-6 text-[#D4AF37] animate-bounce" />
        </div>
        <p className="text-[#D4AF37] text-xs font-mono font-bold tracking-widest uppercase animate-pulse">
          Spica OS Loading...
        </p>
      </div>
    );
  }

  // Not Logged In Layout
  if (!user) {
    if (!hasEnteredSystem) {
      return <StartScreen onEnter={() => setHasEnteredSystem(true)} />;
    }
    return <Login onLoginSuccess={(profile) => setUser(profile)} />;
  }

  return (
    <div className="min-h-screen bg-[#0D0D0D] text-[#F5F5F5] flex font-sans">
      
      {/* Left Sidebar Layout */}
      <Sidebar 
        currentTab={currentTab} 
        setTab={handleSetTab} 
        user={user} 
        onLogout={handleLogout} 
      />

      {/* Right Core Content Frame */}
      <div className="flex-1 pl-64 flex flex-col min-h-screen">
        
        {/* Top Control Header Toolbar */}
        <header className="sticky top-0 z-30 h-16 bg-[#0D0D0D]/80 backdrop-blur-md border-b border-[#D4AF37]/10 px-8 flex justify-between items-center select-none animate-fade-in">
          
          {/* Global search trigger */}
          <button
            id="g-search-trigger"
            onClick={() => setCommandOpen(true)}
            className="flex items-center justify-between bg-[#161616] border border-[#8E8E8E]/30 hover:border-[#D4AF37]/45 transition-colors px-5 py-2.5 rounded-full text-xs text-[#8E8E8E] w-72 text-left relative focus:outline-none"
          >
            <span className="flex items-center space-x-2">
              <Search className="w-3.5 h-3.5 text-[#8E8E8E]" />
              <span>Search inventory (CMD+K)</span>
            </span>
            <div className="text-[9px] border border-[#8E8E8E]/30 px-1.5 py-0.5 rounded font-mono font-bold">K</div>
          </button>

          {/* Tray commands & badges */}
          <div className="flex items-center space-x-4">
            
            {/* Connection Status Flag */}
            <div className="text-[10px] font-mono uppercase tracking-wider font-bold flex items-center gap-1.5 px-3 py-1.5 bg-[#161616] border border-neutral-800/60 rounded-md">
              {isOnline ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Cloud Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-red-500 animate-pulse" />
                  <span className="text-red-400">Queueing ({queueSize})</span>
                </>
              )}
            </div>

            {/* Alert Notifications System Tray Bell Button */}
            <div className="relative">
              <button
                id="g-notifications-bell"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="w-10 h-10 flex items-center justify-center bg-[#161616] border border-[#8E8E8E]/30 rounded-full relative hover:text-[#D4AF37] hover:border-[#D4AF37]/30 transition-all focus:outline-none"
              >
                <Bell className="w-4.5 h-4.5 text-[#8E8E8E] hover:text-[#F5F5F5]" />
                {notificationsList.length > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 bg-[#D4AF37] rounded-full ring-4 ring-[#0D0D0D]"></span>
                )}
              </button>

              {/* Dynamic Dropping Alerts box */}
              {notificationsOpen && (
                <motion.div 
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  className="absolute right-0 mt-2.5 w-80 rounded-xl border border-[#D4AF37]/30 bg-[#141414] p-4 text-[#F5F5F5] shadow-2xl z-50 space-y-3"
                >
                  <div className="flex justify-between items-center border-b border-neutral-900 pb-2">
                    <span className="text-[9px] uppercase font-mono tracking-widest font-bold text-[#8E8E8E]">Triggered Alerts Tray</span>
                    <button 
                      onClick={() => setNotificationsOpen(false)} 
                      className="text-[#8E8E8E] hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1 scrollbar-thin">
                    {notificationsList.length === 0 ? (
                      <div className="py-8 text-center text-zinc-650 font-mono text-xs">
                        Every lighting fixture is adequate.
                      </div>
                    ) : (
                      notificationsList.map((notif) => (
                        <div 
                          key={notif.id}
                          onClick={() => {
                            if (notif.productId) {
                              handleNavigateToProductProfile(notif.productId);
                            }
                            setNotificationsOpen(false);
                          }}
                          className={`p-2.5 rounded text-[11px] leading-relaxed cursor-pointer font-sans transition-all border ${
                            notif.type === "oos" 
                              ? "bg-red-950/25 text-red-300 border-red-500/15 hover:border-red-500/30" 
                              : notif.type === "low"
                                ? "bg-amber-950/25 text-[#D4AF37] border-[#D4AF37]/15 hover:border-[#D4AF37]/30"
                                : notif.type === "new"
                                  ? "bg-emerald-950/25 text-emerald-400 border-emerald-500/15 hover:border-emerald-500/30"
                                  : notif.type === "adjustment"
                                    ? "bg-indigo-950/25 text-indigo-300 border-indigo-500/15 hover:border-indigo-500/30"
                                    : notif.type === "import"
                                      ? "bg-blue-950/25 text-blue-300 border-blue-500/15 hover:border-blue-500/30"
                                      : "bg-neutral-900 text-neutral-300 border-neutral-800 hover:border-neutral-700"
                          }`}
                        >
                          {notif.message}
                        </div>
                      ))
                    )}
                  </div>

                  {notificationsList.length > 0 && (
                    <button
                      onClick={() => {
                        handleSetTab("low-stock");
                        setNotificationsOpen(false);
                      }}
                      className="w-full text-center py-2 bg-black hover:bg-zinc-950 rounded border border-neutral-900 text-[10px] uppercase font-mono font-bold text-[#D4AF37] transition-all cursor-pointer"
                    >
                      Audit shortfalls board
                    </button>
                  )}
                </motion.div>
              )}
            </div>

          </div>
        </header>

        {/* Offline sync feedback Banner */}
        {syncBanner && (
          <div className="bg-[#D4AF37] text-black font-semibold text-xs px-8 py-2.5 flex items-center justify-between shadow-inner animate-pulse">
            <span className="flex items-center gap-1.5">
              <RefreshCw className="w-4 h-4 animate-spin" /> {syncBanner}
            </span>
          </div>
        )}

        {/* Selected Component Mount Zone */}
        <main className="flex-grow p-8 max-w-7xl w-full mx-auto">
          {currentTab === "dashboard" && (
            <Dashboard 
              products={products}
              suppliers={suppliers}
              movements={movements}
              user={user}
              setTab={handleSetTab}
              onQuickAddStock={(p) => setActiveRefillProduct(p)}
              onQuickRemoveStock={(p) => setActiveDispatchProduct(p)}
              onQuickAdjustStock={(p) => setActiveAdjustProduct(p)}
            />
          )}

          {currentTab === "products" && (
            <Products
              user={user}
              suppliers={suppliers}
              onNavigateToProduct={handleNavigateToProductProfile}
              onNavigateToNewProduct={handleNavigateToNewProductForm}
              onNavigateToEditProduct={handleNavigateToEditProductForm}
              onTriggerAddStock={(p) => setActiveRefillProduct(p)}
              onTriggerRemoveStock={(p) => setActiveDispatchProduct(p)}
              onTriggerAdjustStock={(p) => setActiveAdjustProduct(p)}
            />
          )}

          {currentTab === "products/detail" && selectedProductId && (
            <ProductDetail
              productId={selectedProductId}
              user={user}
              onBack={() => handleSetTab("products")}
              onEdit={handleNavigateToEditProductForm}
              onTriggerAddStock={(p) => setActiveRefillProduct(p)}
              onTriggerRemoveStock={(p) => setActiveDispatchProduct(p)}
              onTriggerAdjustStock={(p) => setActiveAdjustProduct(p)}
              reloadTrigger={detailReloadTrigger}
            />
          )}

          {(currentTab === "products/new" || currentTab === "products/edit") && (
            <AddProduct
              editingProductId={selectedProductId}
              user={user}
              suppliers={suppliers}
              onBack={() => handleSetTab("products")}
              onSuccess={() => {
                setDetailReloadTrigger(prev => prev + 1);
              }}
            />
          )}

          {currentTab === "logs" && <Logs user={user} />}

          {currentTab === "low-stock" && (
            <LowStock
              products={products}
              suppliers={suppliers}
              user={user}
              onTriggerAddStock={(p) => setActiveRefillProduct(p)}
              onNavigateToProduct={handleNavigateToProductProfile}
            />
          )}

          {currentTab === "suppliers" && (
            <Suppliers
              user={user}
              suppliers={suppliers}
              products={products}
              onRefresh={() => {}}
              onViewSuppliedProducts={(supId) => {
                // Navigate to products and let parent handle supplier pre-selection
                // Since Products page handles local state, custom query triggers supplier filtering
                handleSetTab("products");
                // Set immediate search parameters inside products
                setTimeout(() => {
                  const selectEl = document.querySelector("select[value='']") as HTMLSelectElement;
                  if (selectEl) {
                    selectEl.value = supId;
                    selectEl.dispatchEvent(new Event("change", { bubbles: true }));
                  }
                }, 100);
              }}
            />
          )}

          {currentTab === "reports" && (
            <Reports
              products={products}
              suppliers={suppliers}
              movements={movements}
              user={user}
              onNavigateToProduct={handleNavigateToProductProfile}
            />
          )}

          {currentTab === "import" && (
            <Import
              user={user}
              suppliers={suppliers}
              onSuccess={() => {
                setDetailReloadTrigger(prev => prev + 1);
              }}
            />
          )}

          {currentTab === "settings" && (
            <Settings 
              user={user} 
              onRefreshUser={handleRefreshUser} 
            />
          )}

          {currentTab === "project-quotations" && (
            <ProjectQuotations 
              user={user}
              products={products}
            />
          )}
        </main>
      </div>

      {/* CENTRAL GLOBAL POPUP MODALS OVERLAYS */}

      {/* Global command search pallete */}
      <CommandPalette
        isOpen={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigateToProduct={handleNavigateToProductProfile}
        onAddStock={(p) => setActiveRefillProduct(p)}
        onRemoveStock={(p) => setActiveDispatchProduct(p)}
        onAdjustStock={(p) => setActiveAdjustProduct(p)}
        onSetTab={handleSetTab}
      />

      {/* Global Add Stock modal refill */}
      <AddStockModal
        isOpen={!!activeRefillProduct}
        onClose={() => setActiveRefillProduct(null)}
        product={activeRefillProduct}
        user={user}
        onSuccess={() => {
          setDetailReloadTrigger(prev => prev + 1);
        }}
      />

      {/* Global Remove Stock modal dispatch */}
      <RemoveStockModal
        isOpen={!!activeDispatchProduct}
        onClose={() => setActiveDispatchProduct(null)}
        product={activeDispatchProduct}
        user={user}
        onSuccess={() => {
          setDetailReloadTrigger(prev => prev + 1);
        }}
      />

      {/* Global Stock Adjustment Modal */}
      <AdjustStockModal
        isOpen={!!activeAdjustProduct}
        onClose={() => setActiveAdjustProduct(null)}
        product={activeAdjustProduct}
        user={user}
        onSuccess={() => {
          setDetailReloadTrigger(prev => prev + 1);
        }}
      />

    </div>
  );
}
