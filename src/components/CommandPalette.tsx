import React, { useState, useEffect, useRef } from "react";
import { collection, query, getDocs, limit } from "firebase/firestore";
import { db } from "../firebase";
import { Product } from "../types";
import { Search, Package, Plus, Minus, ArrowRight, X, Compass, BarChart2, Users, Settings, RefreshCw, HelpCircle } from "lucide-react";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToProduct: (id: string) => void;
  onAddStock: (product: Product) => void;
  onRemoveStock: (product: Product) => void;
  onAdjustStock: (product: Product) => void;
  onSetTab?: (tab: string) => void;
}

interface CommandItem {
  icon: React.ReactNode;
  label: string;
  commandText: string;
  action: () => void;
}

export default function CommandPalette({
  isOpen,
  onClose,
  onNavigateToProduct,
  onAddStock,
  onRemoveStock,
  onAdjustStock,
  onSetTab,
}: CommandPaletteProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Esc and outside clicks to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Debounce search input
  useEffect(() => {
    if (!searchTerm.trim()) {
      setResults([]);
      return;
    }

    setIsLoading(true);
    const handler = setTimeout(async () => {
      try {
        const prodRef = collection(db, "products");
        const q = query(prodRef, limit(100)); // Scan for filtering
        const snap = await getDocs(q);
        
        const term = searchTerm.toLowerCase();
        
        let cleanedTerm = term;
        // Strip prefixes if user is typing specific commands to match the item
        if (term.startsWith("open product ")) cleanedTerm = term.replace("open product ", "");
        else if (term.startsWith("add stock ")) cleanedTerm = term.replace("add stock ", "");
        else if (term.startsWith("remove stock ")) cleanedTerm = term.replace("remove stock ", "");
        else if (term.startsWith("search ")) cleanedTerm = term.replace("search ", "");

        const filtered = snap.docs
          .map((doc) => ({ id: doc.id, ...doc.data() }) as Product)
          .filter((p) => {
            return (
              p.product_name.toLowerCase().includes(cleanedTerm) ||
              p.sku.toLowerCase().includes(cleanedTerm) ||
              p.category.toLowerCase().includes(cleanedTerm) ||
              p.brand.toLowerCase().includes(cleanedTerm)
            );
          });
          
        setResults(filtered.slice(0, 10)); // Top 10 results
      } catch (err) {
        console.error("Search error:", err);
      } finally {
        setIsLoading(false);
      }
    }, 200);

    return () => clearTimeout(handler);
  }, [searchTerm]);

  const handleSetTabAndClose = (tabName: string) => {
    if (onSetTab) {
      onSetTab(tabName);
    }
    onClose();
  };

  // Static/Matches commands lists
  const availableCommands: CommandItem[] = [
    {
      icon: <Compass className="w-4 h-4 text-[#D4AF37]" />,
      label: "Go Dashboard",
      commandText: "go dashboard",
      action: () => handleSetTabAndClose("dashboard")
    },
    {
      icon: <BarChart2 className="w-4 h-4 text-emerald-400" />,
      label: "Go Reports",
      commandText: "go reports",
      action: () => handleSetTabAndClose("reports")
    },
    {
      icon: <Users className="w-4 h-4 text-blue-400" />,
      label: "Go Suppliers",
      commandText: "go suppliers",
      action: () => handleSetTabAndClose("suppliers")
    },
    {
      icon: <Package className="w-4 h-4 text-amber-500" />,
      label: "Go Products Catalog",
      commandText: "go products",
      action: () => handleSetTabAndClose("products")
    }
  ];

  // Match current text input against specific syntax commands
  const getActiveCommandMatch = () => {
    const text = searchTerm.trim().toLowerCase();
    if (!text) return null;

    if (text === "go dashboard" || text === "dashboard") {
      return {
        label: "Execute Mode: Route to Main Dashboard Screen",
        action: () => handleSetTabAndClose("dashboard"),
      };
    }
    if (text === "go reports" || text === "reports") {
      return {
        label: "Execute Mode: Route to BI & Financial Reports",
        action: () => handleSetTabAndClose("reports"),
      };
    }
    if (text === "go suppliers" || text === "suppliers") {
      return {
        label: "Execute Mode: Route to Suppliers Registry",
        action: () => handleSetTabAndClose("suppliers"),
      };
    }

    // Matching prefixes
    const openProductMatch = searchTerm.trim().match(/^open\s+product\s+(.+)$/i);
    const addStockMatch = searchTerm.trim().match(/^add\s+stock\s+(.+)$/i);
    const removeStockMatch = searchTerm.trim().match(/^remove\s+stock\s+(.+)$/i);
    const searchMatch = searchTerm.trim().match(/^search\s+(.+)$/i);

    if (openProductMatch && results.length > 0) {
      return {
        label: `Execute Mode: Open profile for '${results[0].product_name}'`,
        action: () => {
          onNavigateToProduct(results[0].id);
          onClose();
        }
      };
    }

    if (addStockMatch && results.length > 0) {
      return {
        label: `Execute Mode: Launch Restock delivery for '${results[0].product_name}'`,
        action: () => {
          onAddStock(results[0]);
          onClose();
        }
      };
    }

    if (removeStockMatch && results.length > 0) {
      return {
        label: `Execute Mode: Launch Dispatch reduction for '${results[0].product_name}'`,
        action: () => {
          onRemoveStock(results[0]);
          onClose();
        }
      };
    }

    if (searchMatch && results.length > 0) {
      return {
        label: `Execute Mode: Look up '${results[0].product_name}' Details`,
        action: () => {
          onNavigateToProduct(results[0].id);
          onClose();
        }
      };
    }

    return null;
  };

  const commandMatch = getActiveCommandMatch();

  // Instant execution upon enter key
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      if (commandMatch) {
        commandMatch.action();
        setSearchTerm("");
      } else if (results.length > 0) {
        // Fallback: enter opens the first product result
        onNavigateToProduct(results[0].id);
        onClose();
        setSearchTerm("");
      }
    }
  };

  if (!isOpen) return null;

  // Filter navigation suggestions
  const matchedNavSuggestions = searchTerm 
    ? availableCommands.filter(cmd => cmd.commandText.includes(searchTerm.toLowerCase()) || cmd.label.toLowerCase().includes(searchTerm.toLowerCase()))
    : availableCommands;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/75 backdrop-blur-xs" onClick={onClose}>
      <div 
        className="w-full max-w-2xl overflow-hidden rounded-xl bg-[#161616] border border-[#D4AF37]/35 shadow-[0_0_50px_rgba(212,175,55,0.15)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Search Field */}
        <div className="flex items-center px-4 py-3 border-b border-[#262626]">
          <Search className="w-5 h-5 text-[#D4AF37] mr-3" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Type a command (e.g., 'go reports', 'add stock [item]') or search catalog..."
            className="flex-1 bg-transparent text-white text-base placeholder-zinc-500 focus:outline-none"
            value={searchTerm}
            onKeyDown={handleKeyDown}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <button onClick={onClose} className="p-1 rounded hover:bg-[#222] text-[#8E8E8E] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Dynamic Results Body */}
        <div className="max-h-96 overflow-y-auto p-2 scrollbar-thin space-y-3">
          
          {/* Instant Execute Highlight Bar */}
          {commandMatch && (
            <div 
              onClick={() => {
                commandMatch.action();
                setSearchTerm("");
              }}
              className="bg-amber-950/45 border border-[#D4AF37]/40 rounded-lg p-3 mx-2 flex items-center justify-between cursor-pointer hover:bg-amber-900/30 transition-all font-sans"
            >
              <div className="flex items-center space-x-2">
                <RefreshCw className="w-4 h-4 text-[#D4AF37] animate-spin" />
                <span className="text-white text-xs font-semibold">{commandMatch.label}</span>
              </div>
              <span className="text-[10px] font-mono bg-[#D4AF37] text-black px-1.5 py-0.5 rounded font-bold uppercase select-none">
                Press Enter
              </span>
            </div>
          )}

          {/* Quick Nav commands matching */}
          {matchedNavSuggestions.length > 0 && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#8E8E8E] font-mono px-3 py-1.5 select-none">
                Quick Commands / Navigation ({matchedNavSuggestions.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 px-1">
                {matchedNavSuggestions.map((cmd) => (
                  <div
                    key={cmd.label}
                    onClick={cmd.action}
                    className="flex items-center space-x-2.5 p-2.5 rounded-lg hover:bg-[#202020] border border-transparent hover:border-[#D4AF37]/15 transition-all cursor-pointer font-sans text-xs text-white"
                  >
                    {cmd.icon}
                    <div className="flex-1 font-medium group-hover:text-[#D4AF37]">{cmd.label}</div>
                    <kbd className="text-[9px] font-mono text-zinc-500 bg-zinc-900 px-1 py-0.5 rounded border border-zinc-800">
                      {cmd.commandText}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Catalog products match section */}
          {searchTerm.trim() !== "" ? (
            <div>
              {isLoading ? (
                <div className="py-8 text-center text-[#D4AF37] text-xs font-mono animate-pulse">
                  Searching Spica Inventory Database...
                </div>
              ) : results.length === 0 ? (
                <div className="py-8 text-center text-zinc-650 text-xs font-mono">
                  No lighting products found matching "{searchTerm}"
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[#8E8E8E] font-mono px-3 py-1.5 select-none">
                    Matching Lighting Fixtures ({results.length})
                  </div>
                  {results.map((product) => (
                    <div
                      key={product.id}
                      className="group flex items-center justify-between p-3 rounded-lg hover:bg-[#202020] border border-transparent hover:border-[#D4AF37]/25 transition-all cursor-pointer"
                      onClick={() => {
                        onNavigateToProduct(product.id);
                        onClose();
                      }}
                    >
                      <div className="flex items-center space-x-3">
                        {product.image_url ? (
                          <img
                            referrerPolicy="no-referrer"
                            src={product.image_url}
                            alt={product.product_name}
                            className="w-10 h-10 object-cover rounded bg-neutral-950 border border-neutral-800"
                          />
                        ) : (
                          <div className="w-10 h-10 flex items-center justify-center rounded bg-zinc-900 border border-zinc-800 text-[#D4AF37]">
                            <Package className="w-5 h-5" />
                          </div>
                        )}
                        <div>
                          <div className="text-white font-medium group-hover:text-[#D4AF37] transition-colors text-xs">
                            {product.product_name}
                          </div>
                          <div className="text-[11px] text-[#8E8E8E] font-mono">
                            SKU: {product.sku} • {product.brand} • {product.category}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2" onClick={(e) => e.stopPropagation()}>
                        <span className="text-[10px] px-2 py-0.5 rounded font-mono bg-zinc-800 text-zinc-300 font-bold mr-2 select-none">
                          Qty: {product.quantity}
                        </span>
                        
                        <button
                          title="Add Stock"
                          onClick={() => {
                            onAddStock(product);
                            onClose();
                          }}
                          className="p-1.5 rounded bg-zinc-900 text-emerald-400 hover:bg-emerald-500 hover:text-black border border-emerald-500/20 transition-all text-xs"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        
                        <button
                          title="Remove Stock"
                          onClick={() => {
                            onRemoveStock(product);
                            onClose();
                          }}
                          className="p-1.5 rounded bg-zinc-900 text-red-500 hover:bg-red-500 hover:text-white border border-red-500/20 transition-all text-xs animate-none"
                        >
                          <Minus className="w-3 h-3" />
                        </button>

                        <button
                          title="Correct Audit Stock"
                          onClick={() => {
                            onAdjustStock(product);
                            onClose();
                          }}
                          className="p-1.5 rounded bg-zinc-900 text-amber-400 hover:bg-amber-400 hover:text-black border border-amber-400/20 transition-all text-xs"
                        >
                          <RefreshCw className="w-3 h-3" />
                        </button>

                        <button
                          title="Open Detail Profile"
                          onClick={() => {
                            onNavigateToProduct(product.id);
                            onClose();
                          }}
                          className="p-1.5 rounded bg-zinc-900 text-white hover:bg-neutral-800 border border-neutral-700 transition-all text-xs"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="py-8 text-center text-[#8E8E8E] text-[11px] font-mono flex flex-col items-center justify-center space-y-1.5 select-none">
              <HelpCircle className="w-6 h-6 text-zinc-700" />
              <p>Type commands to execute instant operations. Examples:</p>
              <div className="text-zinc-500 mt-1 space-y-0.5">
                <div>• <code className="text-[#D4AF37] font-mono">open product [name]</code> to open details</div>
                <div>• <code className="text-[#D4AF37] font-mono">add stock [name]</code> to update quantities</div>
                <div>• <code className="text-[#D4AF37] font-mono">remove stock [name]</code> to dispatch quantities</div>
                <div>• <code className="text-[#D4AF37] font-mono">search [name]</code> to find items</div>
              </div>
            </div>
          )}
        </div>
        
        {/* Footer info Bar */}
        <div className="flex justify-between items-center bg-[#0d0d0d] px-4 py-2.5 border-t border-[#262626] text-[10px] text-[#8E8E8E] font-mono select-none">
          <span>Search by Product, SKU, Category, or Brand. Enter to run matches.</span>
          <span className="flex items-center gap-1.5">
            <kbd className="px-1.5 py-0.5 bg-neutral-900 rounded border border-neutral-800 text-white">ESC</kbd> Close
          </span>
        </div>
      </div>
    </div>
  );
}
