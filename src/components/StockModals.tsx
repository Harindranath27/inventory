import React, { useState, useEffect } from "react";
import { collection, getDocs, doc, runTransaction } from "firebase/firestore";
import { db } from "../firebase";
import { Product, Supplier, UserProfile, StockMovement, Notification } from "../types";
import { AlertCircle, PlusCircle, MinusCircle, X, ShieldAlert, RefreshCw } from "lucide-react";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  user: UserProfile | null;
  onSuccess: () => void;
}

export function AddStockModal({ isOpen, onClose, product, user, onSuccess }: ModalProps) {
  const [quantity, setQuantity] = useState<number>(1);
  const [reason, setReason] = useState<string>("New Delivery");
  const [customReason, setCustomReason] = useState<string>("");
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>("");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const reasons = [
    "New Delivery",
    "Supplier Restock",
    "Correction",
    "Return from Customer",
    "Other",
  ];

  // Fetch suppliers list on open
  useEffect(() => {
    if (isOpen) {
      const fetchSuppliers = async () => {
        try {
          const snap = await getDocs(collection(db, "suppliers"));
          const sups = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Supplier);
          setSuppliers(sups);
          if (product?.supplier_id) {
            setSelectedSupplierId(product.supplier_id);
          }
        } catch (err) {
          console.error("Failed to load suppliers:", err);
        }
      };
      fetchSuppliers();
      setQuantity(1);
      setReason("New Delivery");
      setCustomReason("");
      setErrorMessage("");
    }
  }, [isOpen, product]);

  if (!isOpen || !product || !user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quantity < 1) {
      setErrorMessage("Quantity must be at least 1 unit.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    const finalReason = reason === "Other" ? customReason || "Other adjustment" : reason;

    try {
      const productRef = doc(db, "products", product.id);
      
      await runTransaction(db, async (transaction) => {
        const prodSnap = await transaction.get(productRef);
        if (!prodSnap.exists()) {
          throw new Error("Product no longer exists in DB");
        }

        const prodData = prodSnap.data() as Product;
        const currentQty = prodData.quantity || 0;
        const nextQty = currentQty + quantity;

        // 1. Update product quantity and tracking stamps
        transaction.update(productRef, {
          quantity: nextQty,
          last_movement_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

        // 2. Create StockMovement Entry
        const movementId = `mov_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const movementRef = doc(db, "stock_movements", movementId);
        const movementDoc: StockMovement = {
          id: movementId,
          product_id: product.id,
          product_name: product.product_name,
          sku: product.sku,
          user_id: user.id,
          user_name: user.name,
          user_role: user.role,
          movement_type: "add",
          quantity: quantity,
          previous_quantity: currentQty,
          new_quantity: nextQty,
          reason: finalReason,
          created_at: new Date().toISOString(),
        };
        transaction.set(movementRef, movementDoc);

        // 3. Update Supplier delivery timestamp
        if (selectedSupplierId) {
          const supplierRef = doc(db, "suppliers", selectedSupplierId);
          transaction.update(supplierRef, {
            last_delivery_at: new Date().toISOString(),
          });
        }
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Add stock error:", err);
      setErrorMessage(err?.message || "An unexpected error occurred during restock.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden bg-[#161616] border border-[#D4AF37]/30 rounded-xl shadow-2xl p-6 text-white relative">
        <button onClick={onClose} className="absolute right-4 top-4 hover:text-[#D4AF37] text-[#8E8E8E]">
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-4">
          <PlusCircle className="w-6 h-6 text-[#D4AF37]" />
          <h3 className="text-lg font-bold text-white font-sans">Receive Stock Delivery</h3>
        </div>

        <div className="bg-[#1C1C1C] rounded-lg p-3.5 mb-5 border border-zinc-900">
          <p className="text-[#8E8E8E] text-[10px] uppercase font-mono tracking-wider">Target Item</p>
          <h4 className="text-[#D4AF37] text-sm font-semibold">{product.product_name}</h4>
          <span className="text-[11px] font-mono text-[#8E8E8E]">SKU: {product.sku} • Current Stock: {product.quantity}</span>
        </div>

        {errorMessage && (
          <div className="mb-4 bg-red-950/40 border border-red-500/50 rounded-lg p-3 flex items-start space-x-2 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs uppercase font-mono tracking-wider text-[#8E8E8E] mb-1.5">
              Refill Quantity (units) *
            </label>
            <input
              type="number"
              min="1"
              required
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 0))}
            />
          </div>

          <div>
            <label className="block text-xs uppercase font-mono tracking-wider text-[#8E8E8E] mb-1.5">
              Reason for addition *
            </label>
            <select
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              {reasons.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {reason === "Other" && (
            <div>
              <label className="block text-xs uppercase font-mono tracking-wider text-[#8E8E8E] mb-1.5">
                Specify Reason *
              </label>
              <input
                type="text"
                required
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
                placeholder="E.g. Return of showroom demo lamp"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
              />
            </div>
          )}

          <div>
            <label className="block text-xs uppercase font-mono tracking-wider text-[#8E8E8E] mb-1.5">
              Linking Supplier (Optional Tracking)
            </label>
            <select
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
              value={selectedSupplierId}
              onChange={(e) => setSelectedSupplierId(e.target.value)}
            >
              <option value="">-- No Supplier Selected --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.supplier_name}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-[#8E8E8E] font-mono mt-1">Updates delivery stats for the contact partner.</p>
          </div>

          <div className="pt-2 flex justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 rounded text-xs px-4"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 bg-[#D4AF37] hover:bg-yellow-500 text-black font-semibold rounded text-xs transition-colors flex items-center space-x-1"
            >
              {isSubmitting ? (
                <span className="animate-spin mr-1">⌛</span>
              ) : null}
              <span>Apply Restock</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RemoveStockModal({ isOpen, onClose, product, user, onSuccess }: ModalProps) {
  const [quantity, setQuantity] = useState<number>(1);
  const [reason, setReason] = useState<string>("Sold");
  const [customReason, setCustomReason] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const reasons = [
    "Sold",
    "Damaged",
    "Sample Usage",
    "Returned to Supplier",
    "Loss / Theft",
    "Other",
  ];

  // Refresh parameters
  useEffect(() => {
    if (isOpen) {
      setQuantity(1);
      setReason("Sold");
      setCustomReason("");
      setErrorMessage("");
    }
  }, [isOpen]);

  if (!isOpen || !product || !user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quantity < 1) {
      setErrorMessage("Quantity must be at least 1 unit.");
      return;
    }
    if (quantity > product.quantity) {
      setErrorMessage(`Cannot remove ${quantity} units. Only ${product.quantity} units are present in current stock.`);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    const finalReason = reason === "Other" ? customReason || "Other removal" : reason;

    try {
      const productRef = doc(db, "products", product.id);
      
      await runTransaction(db, async (transaction) => {
        const prodSnap = await transaction.get(productRef);
        if (!prodSnap.exists()) {
          throw new Error("Product no longer exists in DB");
        }

        const prodData = prodSnap.data() as Product;
        const currentQty = prodData.quantity || 0;
        
        if (quantity > currentQty) {
          throw new Error(`Conflict: current database count is ${currentQty}, which is lower than requested dispatch.`);
        }

        const nextQty = currentQty - quantity;

        // 1. Update Product quantity
        transaction.update(productRef, {
          quantity: nextQty,
          last_movement_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

        // 2. Log StockMovement
        const movementId = `mov_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const movementRef = doc(db, "stock_movements", movementId);
        const movementDoc: StockMovement = {
          id: movementId,
          product_id: product.id,
          product_name: product.product_name,
          sku: product.sku,
          user_id: user.id,
          user_name: user.name,
          user_role: user.role,
          movement_type: "remove",
          quantity: -quantity, // Represent dispatch as subtraction
          previous_quantity: currentQty,
          new_quantity: nextQty,
          reason: finalReason,
          created_at: new Date().toISOString(),
        };
        transaction.set(movementRef, movementDoc);

        // 3. Trigger Alert Notifications
        if (nextQty === 0 || nextQty <= (prodData.min_threshold || 1)) {
          const alertId = `notification_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
          const alertRef = doc(db, "notifications", alertId);
          const alertType = nextQty === 0 ? "out_of_stock" : "low_stock";
          const alertMsg = nextQty === 0
            ? `ALERT: ${product.product_name} (${product.sku}) is now OUT OF STOCK.`
            : `WARNING: ${product.product_name} (${product.sku}) is below reorder threshold (${nextQty}/${product.min_threshold} units).`;

          const alertDoc: Notification = {
            id: alertId,
            type: alertType,
            product_id: product.id,
            product_name: product.product_name,
            message: alertMsg,
            is_read: false,
            created_at: new Date().toISOString(),
          };
          transaction.set(alertRef, alertDoc);
        }
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Remove stock error:", err);
      setErrorMessage(err?.message || "An unexpected error occurred during dispatch.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden bg-[#161616] border border-red-500/30 rounded-xl shadow-2xl p-6 text-white relative">
        <button onClick={onClose} className="absolute right-4 top-4 hover:text-[#D4AF37] text-[#8E8E8E]">
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-4">
          <MinusCircle className="w-6 h-6 text-red-500" />
          <h3 className="text-lg font-bold text-white font-sans">Dispatch / Reduce Stock</h3>
        </div>

        <div className="bg-[#1C1C1C] rounded-lg p-3.5 mb-5 border border-zinc-900">
          <p className="text-[#8E8E8E] text-[10px] uppercase font-mono tracking-wider">Source Item</p>
          <h4 className="text-red-400 text-sm font-semibold">{product.product_name}</h4>
          <span className="text-[11px] font-mono text-[#8E8E8E]">SKU: {product.sku} • Available Stock: {product.quantity}</span>
        </div>

        {errorMessage && (
          <div className="mb-4 bg-red-950/40 border border-red-500/50 rounded-lg p-3 flex items-start space-x-2 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {product.quantity === 0 && (
          <div className="mb-4 bg-amber-950/30 border border-amber-500/35 rounded-lg p-3 flex items-start space-x-2 text-xs text-amber-200">
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>This product is currently OUT OF STOCK. Dispensing is locked until stock is loaded.</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs uppercase font-mono tracking-wider text-[#8E8E8E] mb-1.5">
              Dispatch Quantity (units) *
            </label>
            <input
              type="number"
              min="1"
              max={product.quantity}
              disabled={product.quantity === 0}
              required
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500 disabled:opacity-50"
              value={quantity}
              onChange={(e) => setQuantity(Math.min(product.quantity, Math.max(1, parseInt(e.target.value) || 0)))}
            />
          </div>

          <div>
            <label className="block text-xs uppercase font-mono tracking-wider text-[#8E8E8E] mb-1.5">
              Reason for Reduction *
            </label>
            <select
              disabled={product.quantity === 0}
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500 disabled:opacity-50"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              {reasons.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {reason === "Other" && (
            <div>
              <label className="block text-xs uppercase font-mono tracking-wider text-[#8E8E8E] mb-1.5">
                Specify Reason *
              </label>
              <input
                disabled={product.quantity === 0}
                type="text"
                required
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500 disabled:opacity-50"
                placeholder="E.g. Broken diffuse glass"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
              />
            </div>
          )}

          <div className="pt-2 flex justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 rounded text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || product.quantity === 0}
              className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-semibold rounded text-xs transition-colors flex items-center space-x-1 disabled:opacity-40"
            >
              {isSubmitting ? (
                <span className="animate-spin mr-1">⌛</span>
              ) : null}
              <span>Apply Dispatch</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdjustStockModal({ isOpen, onClose, product, user, onSuccess }: ModalProps) {
  const [targetQuantity, setTargetQuantity] = useState<number>(0);
  const [reason, setReason] = useState<string>("Annual Audit Correction");
  const [customReason, setCustomReason] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const reasons = [
    "Annual Audit Correction",
    "Shrinkage Identification",
    "Damaged Goods Write-off",
    "Filing/Clerical Correction",
    "Stock Transfer Re-balance",
    "Other Correction",
  ];

  useEffect(() => {
    if (isOpen && product) {
      setTargetQuantity(product.quantity);
      setReason("Annual Audit Correction");
      setCustomReason("");
      setErrorMessage("");
    }
  }, [isOpen, product]);

  if (!isOpen || !product || !user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (targetQuantity < 0) {
      setErrorMessage("Target stock quantity cannot be negative.");
      return;
    }

    const difference = targetQuantity - product.quantity;
    if (difference === 0) {
      setErrorMessage("The target quantity matches current stock. Please specify a different quantity or Cancel.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    const finalReason = reason === "Other Correction" ? customReason || "Direct adjustment audit" : reason;

    try {
      const productRef = doc(db, "products", product.id);
      
      await runTransaction(db, async (transaction) => {
        const prodSnap = await transaction.get(productRef);
        if (!prodSnap.exists()) {
          throw new Error("Product no longer exists in DB");
        }

        const prodData = prodSnap.data() as Product;
        const currentQty = prodData.quantity || 0;
        const nextQty = targetQuantity;

        if (nextQty < 0) {
          throw new Error("Calculated net stock cannot be negative.");
        }

        // 1. Update Product quantity
        transaction.update(productRef, {
          quantity: nextQty,
          last_movement_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

        // 2. Log StockMovement
        const movementId = `mov_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const movementRef = doc(db, "stock_movements", movementId);
        const movementDoc: StockMovement = {
          id: movementId,
          product_id: product.id,
          product_name: product.product_name,
          sku: product.sku,
          user_id: user.id,
          user_name: user.name,
          user_role: user.role,
          movement_type: "correction",
          quantity: difference, 
          previous_quantity: currentQty,
          new_quantity: nextQty,
          reason: `[ADJUSTMENT] ${finalReason}`,
          created_at: new Date().toISOString(),
        };
        transaction.set(movementRef, movementDoc);

        // 3. Trigger Alert Notifications if low / out
        if (nextQty === 0 || nextQty <= (prodData.min_threshold || 1)) {
          const alertId = `notification_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
          const alertRef = doc(db, "notifications", alertId);
          const alertType = nextQty === 0 ? "out_of_stock" : "low_stock";
          const alertMsg = nextQty === 0
            ? `ALERT: ${product.product_name} (${product.sku}) is now OUT OF STOCK (Adjusted).`
            : `WARNING: ${product.product_name} (${product.sku}) adjusted below reorder threshold (${nextQty}/${product.min_threshold} units).`;

          const alertDoc: Notification = {
            id: alertId,
            type: alertType,
            product_id: product.id,
            product_name: product.product_name,
            message: alertMsg,
            is_read: false,
            created_at: new Date().toISOString(),
          };
          transaction.set(alertRef, alertDoc);
        }
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Adjust stock error:", err);
      setErrorMessage(err?.message || "An unexpected error occurred during direct adjustment.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden bg-[#161616] border border-amber-500/30 rounded-xl shadow-2xl p-6 text-white relative">
        <button onClick={onClose} className="absolute right-4 top-4 hover:text-[#D4AF37] text-[#8E8E8E]">
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-4">
          <RefreshCw className="w-6 h-6 text-[#D4AF37]" />
          <h3 className="text-lg font-bold text-white font-sans font-sans">Full Stock Audit Correction</h3>
        </div>

        <div className="bg-[#1C1C1C] rounded-lg p-3.5 mb-5 border border-zinc-900">
          <p className="text-[#8E8E8E] text-[10px] uppercase font-mono tracking-wider">Audit Target</p>
          <h4 className="text-amber-400 text-sm font-semibold">{product.product_name}</h4>
          <span className="text-[11px] font-mono text-[#8E8E8E]">SKU: {product.sku} • Current Active Stock: {product.quantity}</span>
        </div>

        {errorMessage && (
          <div className="mb-4 bg-red-950/40 border border-red-500/50 rounded-lg p-3 flex items-start space-x-2 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs uppercase font-mono tracking-wider text-[#8E8E8E] mb-1.5">
              Set Exact New Physical Quantity *
            </label>
            <input
              type="number"
              min="0"
              required
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
              value={targetQuantity}
              onChange={(e) => setTargetQuantity(Math.max(0, parseInt(e.target.value) || 0))}
            />
            <p className="text-[10px] text-zinc-500 font-mono mt-1">
              Current count: {product.quantity}. Difference of {targetQuantity - product.quantity >= 0 ? `+${targetQuantity - product.quantity}` : targetQuantity - product.quantity} will be logged.
            </p>
          </div>

          <div>
            <label className="block text-xs uppercase font-mono tracking-wider text-[#8E8E8E] mb-1.5">
              Adjustment Cause/Reason *
            </label>
            <select
              className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              {reasons.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {reason === "Other Correction" && (
            <div>
              <label className="block text-xs uppercase font-mono tracking-wider text-[#8E8E8E] mb-1.5">
                Specify Reason *
              </label>
              <input
                type="text"
                required
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
                placeholder="E.g. Discrepancy from warehouse B transit shift"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
              />
            </div>
          )}

          <div className="pt-2 flex justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 rounded text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold rounded text-xs transition-colors flex items-center space-x-1"
            >
              {isSubmitting ? (
                <span className="animate-spin mr-1">⌛</span>
              ) : null}
              <span>Apply Adjustment</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
