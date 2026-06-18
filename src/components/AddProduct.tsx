import React, { useState, useEffect } from "react";
import { collection, query, where, getDocs, doc, setDoc, updateDoc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { Product, Supplier, UserProfile, StockMovement } from "../types";
import { ArrowLeft, Save, AlertTriangle, ShieldCheck, Upload, Trash2, CheckCircle2, RefreshCw } from "lucide-react";

interface AddProductProps {
  editingProductId: string | null; // Null if creating anew
  user: UserProfile | null;
  onBack: () => void;
  onSuccess: () => void;
  suppliers: Supplier[];
}

export default function AddProduct({
  editingProductId,
  user,
  onBack,
  onSuccess,
  suppliers,
}: AddProductProps) {
  const isEditMode = !!editingProductId;

  // Form Fields
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("");
  const [customCategory, setCustomCategory] = useState("");
  const [showCustomCategory, setShowCustomCategory] = useState(false);
  const [brand, setBrand] = useState("");
  const [quantity, setQuantity] = useState<number>(0);
  const [minThreshold, setMinThreshold] = useState<number>(5);
  const [purchasePrice, setPurchasePrice] = useState<number>(0);
  const [sellingPrice, setSellingPrice] = useState<number>(0);
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [notes, setNotes] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);

  // States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [skuStatus, setSkuStatus] = useState<"idle" | "validating" | "available" | "unavailable">("idle");
  const [skuWarning, setSkuWarning] = useState("");
  const [priceWarning, setPriceWarning] = useState("");

  // Categories list collected dynamically or static backup
  const categoriesList = [
    "Pendant Lights",
    "Chandeliers",
    "Sconces / Wall Mounted",
    "Track Spotlights",
    "Ceiling Recessed Stars",
    "Outdoor Bollards",
    "Table Lamps",
    "Linear Profiles"
  ];

  // If editing, preload data from Firestore
  useEffect(() => {
    if (isEditMode && editingProductId) {
      const fetchPreLoad = async () => {
        try {
          const docSnap = await getDoc(doc(db, "products", editingProductId));
          if (docSnap.exists()) {
            const data = docSnap.data() as Product;
            setName(data.product_name);
            setSku(data.sku);
            setBrand(data.brand);
            setQuantity(data.quantity);
            setMinThreshold(data.min_threshold);
            setPurchasePrice(data.purchase_price);
            setSellingPrice(data.selling_price);
            setSelectedSupplierId(data.supplier_id || "");
            setNotes(data.notes || "");
            setImageUrl(data.image_url || "");
            
            // Check category matching static dropdowns
            if (categoriesList.includes(data.category)) {
              setCategory(data.category);
              setShowCustomCategory(false);
            } else {
              setCategory("other");
              setCustomCategory(data.category);
              setShowCustomCategory(true);
            }
          }
        } catch (err) {
          console.error("Prep load error:", err);
          setErrorMessage("Failed to load existing product record for editing.");
        }
      };
      fetchPreLoad();
    } else {
      // Clear fields for new item creation
      setName("");
      setSku("");
      setCategory("Pendant Lights");
      setCustomCategory("");
      setShowCustomCategory(false);
      setBrand("");
      setQuantity(0);
      setMinThreshold(5);
      setPurchasePrice(0);
      setSellingPrice(0);
      setSelectedSupplierId("");
      setNotes("");
      setImageUrl("");
      setSkuStatus("idle");
      setSkuWarning("");
      setPriceWarning("");
    }
  }, [editingProductId, isEditMode]);

  // Real-time local pricing warnings
  useEffect(() => {
    if (sellingPrice > 0 && purchasePrice > sellingPrice) {
      setPriceWarning("Pricing issue: Selling price is below buy-in cost. Double check margin targets.");
    } else {
      setPriceWarning("");
    }
  }, [purchasePrice, sellingPrice]);

  // SKU Uniqueness checking on blur event
  const checkSkuUniqueness = async () => {
    if (!sku.trim()) return;
    setSkuStatus("validating");
    setSkuWarning("");
    try {
      const q = query(collection(db, "products"), where("sku", "==", sku.trim()));
      const snap = await getDocs(q);
      
      const isUnique = snap.empty || (isEditMode && snap.docs[0].id === editingProductId);
      
      if (isUnique) {
        setSkuStatus("available");
      } else {
        setSkuStatus("unavailable");
        setSkuWarning(`SKU "${sku}" is already assigned to a registered product.`);
      }
    } catch (err) {
      console.error("SKU testing error:", err);
      setSkuStatus("idle");
    }
  };

  // Convert uploaded image file into lightweight base64 URI
  const handleImageUpload = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setErrorMessage("Only image files are permitted.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageUrl(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleImageUpload(e.dataTransfer.files[0]);
    }
  };

  const finalCategory = category === "other" ? customCategory : category;

  // Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!name.trim()) {
      setErrorMessage("Product Name is a required field.");
      return;
    }
    if (!sku.trim()) {
      setErrorMessage("Product SKU identifier is required.");
      return;
    }
    if (skuStatus === "unavailable") {
      setErrorMessage("Cannot save product. SKU is currently occupied.");
      return;
    }
    if (!finalCategory.trim()) {
      setErrorMessage("Category selection required.");
      return;
    }
    if (!brand.trim()) {
      setErrorMessage("Manufacturer Brand is required.");
      return;
    }

    setIsSubmitting(true);

    try {
      const productId = isEditMode && editingProductId ? editingProductId : `prod_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const productRef = doc(db, "products", productId);

      const productPayload: Omit<Product, "id"> = {
        product_name: name.trim(),
        sku: sku.trim().toUpperCase(),
        category: finalCategory.trim(),
        brand: brand.trim(),
        quantity: quantity,
        min_threshold: minThreshold,
        purchase_price: purchasePrice,
        selling_price: sellingPrice,
        created_at: isEditMode ? new Date().toISOString() : new Date().toISOString(), // Keep track if required
        updated_at: new Date().toISOString(),
      };

      if (selectedSupplierId) {
        productPayload.supplier_id = selectedSupplierId;
      }
      if (notes.trim()) {
        productPayload.notes = notes.trim();
      }
      if (imageUrl) {
        productPayload.image_url = imageUrl;
      }

      const rawProduct: Product = { id: productId, ...productPayload };

      if (isEditMode) {
        await updateDoc(productRef, productPayload as any);
      } else {
        await setDoc(productRef, rawProduct);

        // Created successfully: Make an automated log entry for Initial stock load delta
        const movementId = `mov_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const movementDoc: StockMovement = {
          id: movementId,
          product_id: productId,
          product_name: name.trim(),
          sku: sku.trim().toUpperCase(),
          user_id: user?.id || "unknown",
          user_name: user?.name || "Inventory OS",
          user_role: user?.role,
          movement_type: "import",
          quantity: quantity,
          previous_quantity: 0,
          new_quantity: quantity,
          reason: "Initial Stock Load",
          created_at: new Date().toISOString(),
        };
        await setDoc(doc(db, "stock_movements", movementId), movementDoc);
      }

      onSuccess();
      onBack();
    } catch (err: any) {
      console.error("Form submit error:", err);
      setErrorMessage(err?.message || "Failed to commit product specification to the database.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 text-white font-sans pb-16">
      {/* Header action panel */}
      <div className="flex justify-between items-center bg-[#131414] p-4 rounded-xl border border-zinc-900 shadow select-none">
        <button
          onClick={onBack}
          className="px-3.5 py-1.5 bg-zinc-900 border border-zinc-800 text-xs font-semibold hover:bg-zinc-800 rounded-lg text-neutral-300 hover:text-white transition-all flex items-center space-x-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Product Ledger</span>
        </button>

        <h2 className="text-sm font-bold uppercase tracking-wider text-[#D4AF37] font-sans">
          {isEditMode ? "Modify Fixture Specifications" : "Catalog New Lighting Fixture"}
        </h2>
      </div>

      {errorMessage && (
        <div className="bg-red-950/40 border border-red-500/50 rounded-xl p-4 flex items-start space-x-3 text-sm text-red-200">
          <AlertTriangle className="w-5 h-5 text-red-500 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Specifications attributes column (Span 2) */}
        <div className="lg:col-span-2 space-y-6 bg-[#121212] border border-zinc-900 rounded-xl p-6 shadow-lg">
          <div className="border-b border-zinc-800 pb-3 mb-6 select-none flex justify-between items-center">
            <span className="text-xs font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Core Specifications</span>
            <span className="text-[10px] text-red-500 font-bold">* Indicates forced field values</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Name */}
            <div className="md:col-span-2">
              <label className="block text-[11px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-2 font-bold">
                Product Name / Model Designation *
              </label>
              <input
                type="text"
                required
                placeholder="E.g., Spica Golden Helix Pendant"
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            {/* SKU and Brand */}
            <div>
              <label className="block text-[11px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-2 font-bold">
                Stock Keeping Unit (SKU) *
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  placeholder="E.g., SPICA-GL-HLX-09"
                  className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37] uppercase font-mono"
                  value={sku}
                  onBlur={checkSkuUniqueness}
                  onChange={(e) => {
                    setSku(e.target.value);
                    setSkuStatus("idle");
                    setSkuWarning("");
                  }}
                />
                
                {/* SKU Status decorator indicators */}
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  {skuStatus === "validating" && <RefreshCw className="w-3.5 h-3.5 text-zinc-500 animate-spin" />}
                  {skuStatus === "available" && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  {skuStatus === "unavailable" && <AlertTriangle className="w-3.5 h-3.5 text-red-400 animate-bounce" />}
                </div>
              </div>
              
              {skuWarning && (
                <p className="text-[10px] text-red-400 font-mono mt-1 font-bold">{skuWarning}</p>
              )}
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-2 font-bold">
                Manufacturer / Brand Designation *
              </label>
              <input
                type="text"
                required
                placeholder="E.g., Spica Architectural, Philips"
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </div>

            {/* Category selection */}
            <div>
              <label className="block text-[11px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-2 font-bold">
                Category Placement *
              </label>
              <select
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs text-zinc-300 focus:outline-none focus:border-[#D4AF37]"
                value={showCustomCategory ? "other" : category}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "other") {
                    setCategory("other");
                    setShowCustomCategory(true);
                  } else {
                    setCategory(val);
                    setShowCustomCategory(false);
                    setCustomCategory("");
                  }
                }}
              >
                {categoriesList.map((catOpt) => (
                  <option key={catOpt} value={catOpt}>{catOpt}</option>
                ))}
                <option value="other">-- Write Custom Category --</option>
              </select>
            </div>

            {/* Custom Category Input box */}
            {showCustomCategory && (
              <div>
                <label className="block text-[11px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-2 font-bold">
                  Specify Custom Category *
                </label>
                <input
                  type="text"
                  required
                  placeholder="E.g., Vintage Edison Gears"
                  className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                />
              </div>
            )}

            {/* Link Supplier Selection */}
            <div className={showCustomCategory ? "" : "md:col-span-1"}>
              <label className="block text-[11px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-2 font-bold">
                Product Supplier Distributor
              </label>
              <select
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs text-zinc-300 focus:outline-none focus:border-[#D4AF37]"
                value={selectedSupplierId}
                onChange={(e) => setSelectedSupplierId(e.target.value)}
              >
                <option value="">-- No Supplier Linked --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.supplier_name}</option>
                ))}
              </select>
            </div>

            {/* Inital Quantity & Threshold */}
            <div>
              <label className="block text-[11px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-2 font-bold">
                Initial On-Hand Stock (units) *
              </label>
              <input
                type="number"
                min="0"
                disabled={isEditMode} // Cannot alter structural stock count from the edit attributes form
                required
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37] disabled:opacity-40"
                value={quantity}
                onChange={(e) => setQuantity(Math.max(0, parseInt(e.target.value) || 0))}
              />
              {isEditMode && <p className="text-[10px] text-[#8E8E8E] font-mono mt-1">Use "Receive/Dispatch Modal" for quantity adjustments.</p>}
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-2 font-bold">
                Minimum Stock Low-Level Warning Threshold *
              </label>
              <input
                type="number"
                min="1"
                required
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                value={minThreshold}
                onChange={(e) => setMinThreshold(Math.max(1, parseInt(e.target.value) || 0))}
              />
            </div>

            {/* Buy and Selling prices */}
            <div>
              <label className="block text-[11px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-2 font-bold">
                Wholesale Purchase Cost (INR) *
              </label>
              <input
                type="number"
                min="0"
                required
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(Math.max(0, parseFloat(e.target.value) || 0))}
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-2 font-bold">
                Retail Selling Price (INR) *
              </label>
              <input
                type="number"
                min="0"
                required
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(Math.max(0, parseFloat(e.target.value) || 0))}
              />
            </div>
            
            {priceWarning && (
              <div className="md:col-span-2 bg-amber-950/20 border border-amber-500/20 text-[#D4AF37] p-3 rounded-lg flex items-start gap-2 text-[11px] mt-1">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{priceWarning}</span>
              </div>
            )}

            {/* Notes Descriptor */}
            <div className="md:col-span-2">
              <label className="block text-[11px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-2 font-bold">
                General Notes / Electic Specifications (Wattage, Lumen Flux, Diffuser specs)
              </label>
              <textarea
                rows={4}
                placeholder="Write lumen parameters, mounting bracket sizing, architectural layout advice..."
                className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37] font-sans resize-none"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Media / Image panel column right (Span 1) */}
        <div className="space-y-6">
          <div className="bg-[#121212] border border-[#222222] rounded-xl p-6 shadow-lg flex flex-col justify-between">
            <div>
              <div className="border-b border-zinc-800 pb-3 mb-5 select-none">
                <span className="text-xs font-bold uppercase tracking-wider font-mono text-[#8E8E8E]">Fixture Illustration</span>
              </div>

              {/* Drag Drop visual Box */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-4 text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[160px] ${
                  isDragOver
                    ? "border-[#D4AF37] bg-[#D4AF37]/5"
                    : imageUrl
                    ? "border-zinc-850 bg-zinc-950"
                    : "border-zinc-800 hover:border-zinc-700 bg-zinc-950/40"
                }`}
                onClick={() => document.getElementById("hidden-img-picker")?.click()}
              >
                <input
                  id="hidden-img-picker"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleImageUpload(e.target.files[0])}
                />

                {imageUrl ? (
                  <div className="relative group w-full">
                    <img
                      referrerPolicy="no-referrer"
                      src={imageUrl}
                      alt="Fixture Illustration"
                      className="w-full max-h-48 object-cover rounded-lg border border-zinc-800"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setImageUrl("");
                      }}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-red-600 hover:bg-red-500 text-white shadow-md hover:scale-105 transition-all text-xs"
                      title="Dump Illustration"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 text-zinc-500 py-4 select-none">
                    <Upload className="w-8 h-8 text-zinc-650 mx-auto stroke-[1.5]" />
                    <p className="text-[11px] font-sans leading-normal">
                      Drag image file here, or <span className="text-[#D4AF37] font-semibold underline">browse folders</span>
                    </p>
                    <p className="text-[9px] font-mono text-zinc-600">Supports PNG, JPG, WEBP formats</p>
                  </div>
                )}
              </div>

              {/* Image Input address alternative */}
              <div className="mt-4">
                <label className="block text-[10px] uppercase tracking-wider font-mono text-[#8E8E8E] mb-1.5">
                  Direct Image URI (Optional)
                </label>
                <input
                  type="url"
                  placeholder="Paste external CDN address link..."
                  className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-2.5 py-1.5 text-[11px] text-white focus:outline-none focus:border-[#D4AF37] font-mono"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                />
              </div>
            </div>

            {/* Form actions save */}
            <div className="pt-6 border-t border-zinc-910 mt-6 space-y-2 select-none">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 bg-[#D4AF37] hover:bg-yellow-500 text-black font-bold text-xs rounded-lg transition-all flex items-center justify-center space-x-1.5 shadow-[0_0_20px_rgba(212,175,55,0.15)]"
              >
                {isSubmitting ? (
                  <span className="animate-spin mr-1">⌛</span>
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{isEditMode ? "Commit Alterations" : "Log Master Record"}</span>
              </button>

              <button
                type="button"
                onClick={onBack}
                disabled={isSubmitting}
                className="w-full py-2 bg-zinc-900 border border-zinc-800 hover:bg-zinc-850 rounded-lg text-xs font-semibold text-[#8E8E8E]"
              >
                Abort
              </button>
            </div>
          </div>
          
          <div className="p-4 bg-[#141414] rounded-xl border border-zinc-910 text-[10px] text-zinc-500 font-mono flex items-center gap-1.5 select-none justify-center">
            <ShieldCheck className="w-4 h-4 text-[#D4AF37]" /> Checked in compliance with Spica standards.
          </div>
        </div>

      </form>
    </div>
  );
}
