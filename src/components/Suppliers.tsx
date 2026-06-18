import React, { useState, useMemo } from "react";
import { collection, doc, setDoc, deleteDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { Supplier, Product, UserProfile } from "../types";
import { 
  Truck, 
  Plus, 
  Phone, 
  Mail, 
  MapPin, 
  Layers, 
  Calendar, 
  Edit, 
  Trash2, 
  X, 
  CheckCircle2, 
  AlertCircle,
  ShieldCheck,
  FileText
} from "lucide-react";

interface SuppliersProps {
  user: UserProfile | null;
  suppliers: Supplier[];
  products: Product[];
  onRefresh: () => void;
  // Let parent select tab and pass supplier filter to the products ledger
  onViewSuppliedProducts: (supplierId: string) => void;
}

export default function Suppliers({
  user,
  suppliers,
  products,
  onRefresh,
  onViewSuppliedProducts
}: SuppliersProps) {
  const isAdmin = user?.role === "admin";

  // Form overlay state
  const [formOpen, setFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  
  // Field values
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  // States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [deletingSupplier, setDeletingSupplier] = useState<Supplier | null>(null);

  // Compute linking counts per supplier
  const supplierMaps = useMemo(() => {
    return suppliers.map((sup) => {
      const linkedProducts = products.filter((p) => p.supplier_id === sup.id);
      return {
        ...sup,
        linkedItemsCount: linkedProducts.length
      };
    });
  }, [suppliers, products]);

  // Open overlay for creation
  const handleOpenCreate = () => {
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setNotes("");
    setEditingSupplier(null);
    setErrorMessage("");
    setFormOpen(true);
  };

  // Open overlay for edit
  const handleOpenEdit = (sup: Supplier) => {
    setName(sup.supplier_name);
    setPhone(sup.phone || "");
    setEmail(sup.email || "");
    setAddress(sup.address || "");
    setNotes(sup.notes || "");
    setEditingSupplier(sup);
    setErrorMessage("");
    setFormOpen(true);
  };

  // Create / Update Supplier partner
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMessage("Company Supplier Name is required.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const supplierDocId = editingSupplier ? editingSupplier.id : `sup_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const supRef = doc(db, "suppliers", supplierDocId);

      const payload: Omit<Supplier, "id"> = {
        supplier_name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        notes: notes.trim(),
        created_at: editingSupplier ? editingSupplier.created_at : new Date().toISOString()
      };

      if (editingSupplier && editingSupplier.last_delivery_at) {
        payload.last_delivery_at = editingSupplier.last_delivery_at;
      }

      const fullSupRecord: Supplier = { id: supplierDocId, ...payload };

      if (editingSupplier) {
        await updateDoc(supRef, payload as any);
      } else {
        await setDoc(supRef, fullSupRecord);
      }

      setFormOpen(false);
      onRefresh();
    } catch (err: any) {
      console.error("Supplier commit issue:", err);
      setErrorMessage("Failed to save supplier partner details.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Supplier partner
  const handleDeleteConfirm = async () => {
    if (!deletingSupplier) return;
    try {
      await deleteDoc(doc(db, "suppliers", deletingSupplier.id));
      setDeletingSupplier(null);
      onRefresh();
    } catch (err) {
      console.error("Supplier delete failure:", err);
      setErrorMessage("Failed to delete supplier document from server.");
    }
  };

  // Strictly block Staff users from accessing the core screen
  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto py-16 text-center select-none font-sans">
        <div className="bg-[#121212] border border-red-500/20 rounded-xl p-8 shadow-md">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4 stroke-[1.5]" />
          <h3 className="text-base font-bold text-white uppercase tracking-wider mb-2">Access Restricted</h3>
          <p className="text-xs text-[#8E8E8E] leading-relaxed">
            Distributor records, commercial profiles, and contact registries can only be managed by Spica Billing and Warehouse Admins.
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
            <Truck className="w-5.5 h-5.5 text-[#D4AF37]" /> Connected Distributors Directory
          </h1>
          <p className="text-xs text-[#8E8E8E] font-mono mt-0.5">
            Maintain accounts and fulfillment history for lighting suppliers.
          </p>
        </div>
        
        <button
          onClick={handleOpenCreate}
          className="px-3.5 py-1.5 bg-[#D4AF37] hover:bg-yellow-500 text-xs font-semibold hover:text-black text-black rounded-lg transition-all flex items-center space-x-1"
        >
          <Plus className="w-4 h-4" />
          <span>Register Supplier</span>
        </button>
      </div>

      {errorMessage && (
        <div className="bg-red-950/45 border border-red-500/50 rounded-xl p-4 flex items-start gap-3 text-sm text-red-200">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Grid List of Suppliers cards */}
      {supplierMaps.length === 0 ? (
        <div className="py-24 text-center text-zinc-500 font-mono text-xs border border-dashed border-zinc-800 rounded-xl bg-[#121212]">
          No distributors catalogued so far. Click "Register Supplier" to add partners.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 select-none">
          {supplierMaps.map((sup) => (
            <div 
              key={sup.id}
              className="bg-[#121212] border border-zinc-907 rounded-xl p-6 flex flex-col justify-between shadow hover:border-[#D4AF37]/35 transition-all group"
            >
              <div className="space-y-4">
                {/* Card header name */}
                <div className="flex justify-between items-start">
                  <div className="p-3 bg-gradient-to-tr from-zinc-950 to-zinc-900 rounded-lg text-[#D4AF37] border border-[#D4AF37]/20 group-hover:border-[#D4AF37]/40 transition-all">
                    <Truck className="w-5 h-5" />
                  </div>
                  
                  {/* Actions buttons */}
                  <div className="flex space-x-1">
                    <button
                      onClick={() => handleOpenEdit(sup)}
                      className="p-1 px-2 hover:bg-zinc-800 text-[#8E8E8E] hover:text-[#D4AF37] text-[10px] rounded border border-transparent hover:border-zinc-800 transition-all"
                      title="Edit Supplier specs"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeletingSupplier(sup)}
                      className="p-1 px-2 hover:bg-red-950/30 text-[#8E8E8E] hover:text-red-500 text-[10px] rounded border border-transparent hover:border-zinc-800 transition-all"
                      title="Remove Supplier"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-bold text-white tracking-tight leading-normal group-hover:text-[#D4AF37] transition-all">
                    {sup.supplier_name}
                  </h3>
                  {sup.notes && (
                    <p className="text-[11px] text-[#8E8E8E] font-sans mt-2 italic leading-relaxed border-l border-zinc-800 pl-2">
                       "{sup.notes}"
                    </p>
                  )}
                </div>

                {/* Specs contact rows */}
                <div className="space-y-2.5 pt-3 border-t border-zinc-900 text-xs">
                  <div className="flex items-center space-x-2 text-zinc-300">
                    <Phone className="w-3.5 h-3.5 text-zinc-500" />
                    <span>{sup.phone || "No phone registered"}</span>
                  </div>
                  <div className="flex items-center space-x-2 text-zinc-300">
                    <Mail className="w-3.5 h-3.5 text-zinc-500" />
                    <span className="truncate">{sup.email || "No email logs"}</span>
                  </div>
                  <div className="flex items-center space-x-2 text-zinc-300">
                    <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                    <span className="truncate">{sup.address || "No address details"}</span>
                  </div>
                </div>

                {/* Delivery and Products count tracker badges */}
                <div className="grid grid-cols-2 gap-2 pt-3">
                  <div 
                    onClick={() => onViewSuppliedProducts(sup.id)}
                    className="p-2.5 bg-zinc-950 rounded border border-zinc-910 hover:border-[#D4AF37]/20 transition-all text-center cursor-pointer"
                  >
                    <div className="text-[10px] uppercase font-mono tracking-wider font-bold text-[#8E8E8E] flex items-center justify-center gap-1">
                      <Layers className="w-3 h-3 text-[#D4AF37]" /> Supplied
                    </div>
                    <span className="text-[#D4AF37] font-mono text-sm font-bold mt-1 inline-block">{sup.linkedItemsCount} SKUs</span>
                  </div>

                  <div className="p-2.5 bg-zinc-950 rounded border border-zinc-910 text-center">
                    <div className="text-[10px] uppercase font-mono tracking-wider font-bold text-[#8E8E8E] flex items-center justify-center gap-1">
                      <Calendar className="w-3 h-3 text-zinc-500" /> Deliveries
                    </div>
                    <span className="text-zinc-200 font-mono text-[10px] mt-1.5 block font-semibold">
                      {sup.last_delivery_at ? new Date(sup.last_delivery_at).toLocaleDateString() : "No deliveries"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pop up form for Creating or Editing Supplier details */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#161616] border border-[#D4AF37]/35 rounded-xl text-white p-6 relative shadow-2xl">
            <button onClick={() => setFormOpen(false)} className="absolute right-4 top-4 text-[#8E8E8E] hover:text-white">
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-sm font-bold uppercase tracking-wider font-mono text-[#D4AF37] mb-5">
              {editingSupplier ? "Edit Registered Partner" : "Register Supplier Partner"}
            </h3>

            <form onSubmit={handleSubmitForm} className="space-y-4 text-xs font-sans">
              <div>
                <label className="block uppercase font-mono text-[#8E8E8E] tracking-wider mb-1.5 font-bold">
                  Company Supplier Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="E.g., Philips Lumileds Dist"
                  className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div>
                <label className="block uppercase font-mono text-[#8E8E8E] tracking-wider mb-1.5 font-bold">
                  Contact Phone Number
                </label>
                <input
                  type="text"
                  placeholder="E.g., +91 94467 89812"
                  className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div>
                <label className="block uppercase font-mono text-[#8E8E8E] tracking-wider mb-1.5 font-bold">
                  E-mail Address
                </label>
                <input
                  type="email"
                  placeholder="E.g., logistics@philips-india.com"
                  className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div>
                <label className="block uppercase font-mono text-[#8E8E8E] tracking-wider mb-1.5 font-bold">
                  Warehouse address
                </label>
                <input
                  type="text"
                  placeholder="Sector 12, Industrial Area, Bangalore"
                  className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>

              <div>
                <label className="block uppercase font-mono text-[#8E8E8E] tracking-wider mb-1.5 font-bold">
                  Partner Notes / Terms
                </label>
                <textarea
                  rows={3}
                  placeholder="Payment cycles, warranty terms, lead time details..."
                  className="w-full bg-[#1C1C1C] border border-zinc-800 rounded px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37] resize-none"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="pt-2 flex justify-end space-x-3 select-none">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 rounded border border-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-[#D4AF37] hover:bg-yellow-500 text-black font-bold rounded flex items-center gap-1"
                >
                  {isSubmitting && <span className="animate-spin mr-1">⌛</span>}
                  <span>Save Partner File</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deletion confirmation dialog with linking checks */}
      {deletingSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-xl p-6 border border-zinc-800 bg-[#161616] text-white">
            <h3 className="text-sm font-bold uppercase tracking-wider text-red-500 flex items-center gap-2 mb-3">
              <Trash2 className="w-5 h-5 animate-bounce" /> Warning: Purging Partnership Document
            </h3>

            {/* If products are linked: STRICT BLOCK on deletions to preserve relational DB state integrity */}
            {supplierMaps.find((s) => s.id === deletingSupplier.id)?.linkedItemsCount || 0 > 0 ? (
              <div className="space-y-4">
                <div className="bg-red-950/30 border border-red-500/30 p-3 rounded-lg text-[11px] text-red-200">
                  <p className="font-semibold text-wrap leading-normal">
                    Deletion Blocked: {supplierMaps.find((s) => s.id === deletingSupplier.id)?.linkedItemsCount} catalogued products are linked active to this supplier.
                  </p>
                  <p className="mt-2 text-[10px] text-zinc-400">
                    To delete this partner, you must assign another supplier to those active product documents first. This protects database integrity and prevents null pointer exceptions.
                  </p>
                </div>
                <button
                  onClick={() => setDeletingSupplier(null)}
                  className="w-full text-center py-2 bg-zinc-900 border border-zinc-800 rounded font-semibold text-xs text-[#D4AF37]"
                >
                  Understood
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-[#8E8E8E] leading-relaxed">
                  Are you sure you want to terminate the contract file for <strong className="text-white font-sans">"{deletingSupplier.supplier_name}"</strong>? This is permanent.
                </p>
                <div className="flex justify-end gap-3 text-xs">
                  <button
                    onClick={() => setDeletingSupplier(null)}
                    className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 rounded border border-zinc-800 font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteConfirm}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded font-bold transition-all shadow-[0_0_15px_rgba(220,38,38,0.2)]"
                  >
                    Delete Partner
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
