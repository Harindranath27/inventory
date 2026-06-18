import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  doc, 
  setDoc, 
  deleteDoc,
  serverTimestamp
} from "firebase/firestore";
import { db, auth, OperationType, handleFirestoreError } from "../firebase";
import { Product, UserProfile, ProjectQuotation, QuotationArea, QuotationItem, QuotationHistoryEntry, QuotationStatus } from "../types";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { 
  FileText, 
  Plus, 
  Search, 
  Trash2, 
  Edit2, 
  Clock, 
  Check, 
  X, 
  ChevronRight, 
  ChevronDown, 
  Download, 
  Printer, 
  ArrowLeft, 
  Layers, 
  SlidersHorizontal, 
  Lock, 
  Eye, 
  FileCheck,
  AlertTriangle,
  FolderOpen,
  Info,
  Sliders,
  DollarSign,
  ArrowUp,
  ArrowDown
} from "lucide-react";

// Recursive helper to clean undefined attributes from any javascript object before passing to Firestore
const cleanFirestorePayload = <T,>(obj: T): T => {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) {
    return obj.map(cleanFirestorePayload) as unknown as T;
  }
  if (typeof obj === "object" && obj !== null) {
    const cleaned: any = {};
    for (const key of Object.keys(obj)) {
      const val = (obj as any)[key];
      if (val !== undefined) {
        cleaned[key] = cleanFirestorePayload(val);
      }
    }
    return cleaned as T;
  }
  return obj;
};

interface ProjectQuotationsProps {
  user: UserProfile | null;
  products: Product[];
}

export default function ProjectQuotations({ user, products }: ProjectQuotationsProps) {
  const isAdmin = user?.role === "admin";

  // Firestore quotes states
  const [quotations, setQuotations] = useState<ProjectQuotation[]>([]);
  const [loading, setLoading] = useState(true);

  // Saving, Toast, and PDF generation loader states
  const [isSaving, setIsSaving] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  // Preview Modal overlay controller
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewModalQuote, setPreviewModalQuote] = useState<ProjectQuotation | null>(null);

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [brandFilter, setBrandFilter] = useState("all");

  // Router sub-views: "list" | "create" | "edit" | "preview"
  const [viewState, setViewState] = useState<"list" | "create" | "edit" | "preview">("list");
  
  // Active selected quote (for preview or edit)
  const [selectedQuote, setSelectedQuote] = useState<ProjectQuotation | null>(null);

  // --- CREATE/EDIT WIZARD STATE ---
  const [formQuoteId, setFormQuoteId] = useState("");
  const [formProjectName, setFormProjectName] = useState("");
  const [formCustomerName, setFormCustomerName] = useState("");
  const [formCustomerPhone, setFormCustomerPhone] = useState("");
  const [formCustomerEmail, setFormCustomerEmail] = useState("");
  const [formSiteAddress, setFormSiteAddress] = useState("");
  const [formProjectLocation, setFormProjectLocation] = useState("");
  const [formBrandSelection, setFormBrandSelection] = useState<"Wipro" | "Philips" | "Havells" | "Crompton" | "Other">("Other");
  const [formQuoteDate, setFormQuoteDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split("T")[0];
  });
  const [formValidityPeriod, setFormValidityPeriod] = useState<number>(30); // in days
  const [formNotes, setFormNotes] = useState("");
  const [formStatus, setFormStatus] = useState<QuotationStatus>("Draft");
  
  // Custom Area breakdown mapping
  const [formAreas, setFormAreas] = useState<QuotationArea[]>([
    { id: "area-default-1", name: "Ground Floor", items: [] }
  ]);
  const [activeAreaId, setActiveAreaId] = useState<string>("area-default-1");

  // Product Selection overlay state
  const [productSearchTerm, setProductSearchTerm] = useState("");
  const [showProductSelector, setShowProductSelector] = useState(false);
  const [selectedProductCategory, setSelectedProductCategory] = useState("all");

  // --- LOAD REAL-TIME QUOTATIONS TRAIL ---
  useEffect(() => {
    const quotesColl = collection(db, "project_quotations");
    const q = query(quotesColl, orderBy("created_at", "desc"));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: ProjectQuotation[] = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() } as ProjectQuotation);
      });
      setQuotations(list);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "project_quotations");
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  // --- AUTOMATIC NUMBERING RESOLVER ---
  const resolveNextQuoteNumber = (): string => {
    const currentYear = new Date().getFullYear();
    // Filter quotes matching current year prefix QT-currentYear
    const yearPrefix = `QT-${currentYear}-`;
    const yearQuotes = quotations
      .filter(q => q.quote_number && q.quote_number.startsWith(yearPrefix))
      .map(q => {
        const parts = q.quote_number.split("-");
        const suffix = parts[parts.length - 1];
        const parsed = parseInt(suffix, 10);
        return isNaN(parsed) ? 0 : parsed;
      });

    const maxNum = yearQuotes.length > 0 ? Math.max(...yearQuotes) : 0;
    const nextNum = maxNum + 1;
    // Pad to 3 digits e.g. 001
    const paddedSuffix = String(nextNum).padStart(3, "0");
    return `${yearPrefix}${paddedSuffix}`;
  };

  // --- CALCULATE SUMMARY KPIS ---
  const summaryKpis = useMemo(() => {
    const totalCount = quotations.length;
    const approvedCount = quotations.filter(q => q.status === "Approved").length;
    const pendingCount = quotations.filter(q => q.status === "Draft" || q.status === "Sent").length;
    const rejectedCount = quotations.filter(q => q.status === "Rejected").length;
    
    // Sum sum of total pricing figures of all non-rejected quotations as Pipeline value
    const pipelineSum = quotations
      .filter(q => q.status !== "Rejected")
      .reduce((sum, q) => sum + (q.grand_total || 0), 0);

    return {
      totalCount,
      approvedCount,
      pendingCount,
      rejectedCount,
      pipelineSum
    };
  }, [quotations]);

  // --- FILTERED QUOTES GRID ---
  const filteredQuotations = useMemo(() => {
    return quotations.filter((q) => {
      const searchMatch = 
        q.project_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        q.customer_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        q.quote_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        q.project_location?.toLowerCase().includes(searchTerm.toLowerCase());

      const statusMatch = statusFilter === "all" || q.status === statusFilter;
      const brandMatch = brandFilter === "all" || q.brand_selection === brandFilter;

      return searchMatch && statusMatch && brandMatch;
    });
  }, [quotations, searchTerm, statusFilter, brandFilter]);

  // Unique categories helper for active selector panel
  const productCategories = useMemo(() => {
    const categories = new Set<string>();
    products.forEach(p => {
      if (p.category) categories.add(p.category);
    });
    return Array.from(categories);
  }, [products]);

  // Filtered product selection grid
  const filteredProductsToSelect = useMemo(() => {
    return products.filter(p => {
      const searchMatch = 
        p.product_name.toLowerCase().includes(productSearchTerm.toLowerCase()) ||
        p.sku.toLowerCase().includes(productSearchTerm.toLowerCase()) ||
        p.brand.toLowerCase().includes(productSearchTerm.toLowerCase());

      const catMatch = selectedProductCategory === "all" || p.category === selectedProductCategory;
      return searchMatch && catMatch;
    });
  }, [products, productSearchTerm, selectedProductCategory]);

  // --- AREA ACTION HANDLERS ---
  const handleAddArea = () => {
    const defaultNames = ["Ground Floor", "Hall", "Kitchen", "Bedroom", "Conference Room", "Dining Area", "Balcony", "Office Suite"];
    const areaCount = formAreas.length;
    const suggestedName = defaultNames[areaCount % defaultNames.length] || `Section ${areaCount + 1}`;
    
    const inputName = prompt("Enter Area / Section Name:", suggestedName);
    if (!inputName || !inputName.trim()) return;

    const newId = `area-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
    const newArea: QuotationArea = {
      id: newId,
      name: inputName.trim(),
      items: []
    };

    setFormAreas([...formAreas, newArea]);
    setActiveAreaId(newId);
  };

  const handleRenameArea = (areaId: string, currentName: string) => {
    const inputName = prompt("Rename Area / Section:", currentName);
    if (!inputName || !inputName.trim() || inputName === currentName) return;

    setFormAreas(prev => prev.map(a => a.id === areaId ? { ...a, name: inputName.trim() } : a));
  };

  const handleDeleteArea = (areaId: string) => {
    if (formAreas.length <= 1) {
      alert("Quotation must retain at least one Area / Section partition.");
      return;
    }
    if (!confirm("Are you sure you want to delete this Section and all compiled items inside?")) return;

    const filtered = formAreas.filter(a => a.id !== areaId);
    setFormAreas(filtered);
    // Switch active area index fallback
    if (activeAreaId === areaId) {
      setActiveAreaId(filtered[0]?.id || "");
    }
  };

  const handleReorderArea = (index: number, direction: "up" | "down") => {
    if (direction === "up" && index === 0) return;
    if (direction === "down" && index === formAreas.length - 1) return;

    const newAreas = [...formAreas];
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    
    // Swap sections
    const temp = newAreas[index];
    newAreas[index] = newAreas[targetIdx]!;
    newAreas[targetIdx] = temp!;
    
    setFormAreas(newAreas);
  };

  // --- ITEM SPECIFIC COMPUTED HANDLERS ---
  const handleAddProductToArea = (prod: Product) => {
    setFormAreas(prev => prev.map(area => {
      if (area.id !== activeAreaId) return area;

      // Avoid double stacking identical SKU in the same Area run (increase count instead)
      const existingIdx = area.items.findIndex(item => item.product_id === prod.id);
      if (existingIdx !== -1) {
        return {
          ...area,
          items: area.items.map((item, idx) => {
            if (idx !== existingIdx) return item;
            const nextQty = item.quantity + 1;
            const rate = item.custom_rate !== undefined ? item.custom_rate : item.selling_price;
            const nextTotal = (rate * (1 - item.discount_percent / 100)) * nextQty;
            return {
              ...item,
              quantity: nextQty,
              line_total: Math.round(nextTotal * 100) / 100
            };
          })
        };
      }

      // Add fresh line
      const newItem: QuotationItem = {
        id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        product_id: prod.id,
        product_name: prod.product_name,
        sku: prod.sku,
        brand: prod.brand,
        image_url: prod.image_url,
        category: prod.category,
        quantity: 1,
        purchase_price: prod.purchase_price || 0,
        selling_price: prod.selling_price || 0,
        custom_rate: prod.selling_price, // start default rate to standard selling price
        discount_percent: 0,
        notes: "",
        line_total: prod.selling_price
      };

      return {
        ...area,
        items: [...area.items, newItem]
      };
    }));

    setShowProductSelector(false);
  };

  const handleUpdateItem = (areaId: string, itemId: string, fields: Partial<QuotationItem>) => {
    setFormAreas(prev => prev.map(area => {
      if (area.id !== areaId) return area;

      return {
        ...area,
        items: area.items.map(item => {
          if (item.id !== itemId) return item;

          const merged = { ...item, ...fields };
          
          // Re-calculate Line Total
          const activeRate = merged.custom_rate !== undefined ? merged.custom_rate : merged.selling_price;
          const discountedRate = activeRate * (1 - (merged.discount_percent || 0) / 100);
          merged.line_total = Math.round((discountedRate * (merged.quantity || 1)) * 100) / 100;

          return merged;
        })
      };
    }));
  };

  const handleRemoveItem = (areaId: string, itemId: string) => {
    setFormAreas(prev => prev.map(area => {
      if (area.id !== areaId) return area;
      return {
        ...area,
        items: area.items.filter(item => item.id !== itemId)
      };
    }));
  };

  // --- COMPUTE FORM AGGREGATES ---
  const formCalculations = useMemo(() => {
    let totalPurchase = 0;
    let totalSelling = 0;
    let subtotal = 0;

    formAreas.forEach(area => {
      area.items.forEach(item => {
        totalPurchase += (item.purchase_price || 0) * item.quantity;
        totalSelling += (item.selling_price || 0) * item.quantity;
        subtotal += item.line_total;
      });
    });

    const gstAmount = Math.round((subtotal * 0.18) * 100) / 100; // standard 18% GST Spica enterprise rule
    const grandTotal = Math.round((subtotal + gstAmount) * 100) / 100;

    return {
      totalPurchase,
      totalSelling,
      subtotal,
      gstAmount,
      grandTotal
    };
  }, [formAreas]);

  // --- INITIALIZE CREATOR LAUNCHER ---
  const handleInitCreateView = () => {
    setFormQuoteId("");
    setFormProjectName("");
    setFormCustomerName("");
    setFormCustomerPhone("");
    setFormCustomerEmail("");
    setFormSiteAddress("");
    setFormProjectLocation("");
    setFormBrandSelection("Other");
    setFormNotes("");
    setFormStatus("Draft");
    setFormQuoteDate(new Date().toISOString().split("T")[0]);
    setFormValidityPeriod(30);

    // Seed default areas
    setFormAreas([
      { id: "area-default-1", name: "Ground Floor", items: [] },
      { id: "area-default-2", name: "Hall", items: [] }
    ]);
    setActiveAreaId("area-default-1");

    setViewState("create");
  };

  // --- INITIALIZE EDIT ACTION ---
  const handleInitEditView = (quote: ProjectQuotation) => {
    setFormQuoteId(quote.id);
    setFormProjectName(quote.project_name);
    setFormCustomerName(quote.customer_name);
    setFormCustomerPhone(quote.customer_phone || "");
    setFormCustomerEmail(quote.customer_email || "");
    setFormSiteAddress(quote.site_address || "");
    setFormProjectLocation(quote.project_location || "");
    setFormBrandSelection(quote.brand_selection || "Other");
    setFormQuoteDate(quote.quotation_date || new Date().toISOString().split("T")[0]);
    setFormValidityPeriod(quote.validity_period || 30);
    setFormNotes(quote.notes || "");
    setFormStatus(quote.status);
    setFormAreas(quote.areas || []);
    
    if (quote.areas && quote.areas.length > 0) {
      setActiveAreaId(quote.areas[0]?.id || "");
    }

    setViewState("edit");
  };

  // --- TOAST HELPER ---
  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(prev => prev && prev.message === message ? null : prev);
    }, 5000);
  };

  // --- HTML DYNAMIC TEMPLATE FOR HIGH-FIDELITY PDF ---
  const generateQuotationHTML = (quote: ProjectQuotation): string => {
    const validityDate = new Date(quote.quotation_date);
    validityDate.setDate(validityDate.getDate() + (quote.validity_period || 30));
    const validUntilStr = validityDate.toISOString().split("T")[0];

    let areasHtml = "";
    if (quote.areas && quote.areas.length > 0) {
      quote.areas.forEach(area => {
        if (!area.items || area.items.length === 0) return;
        
        let itemsHtml = "";
        area.items.forEach(item => {
          const rate = item.custom_rate !== undefined ? item.custom_rate : item.selling_price;
          itemsHtml += `
            <tr style="border-bottom: 1px solid #E5E7EB;">
              <td style="padding: 10px 8px; font-size: 11px; font-weight: bold; color: #111111;">
                ${item.product_name}
                <div style="font-size: 9px; color: #6B7280; font-family: monospace; font-weight: normal; margin-top: 2px;">
                  ${item.sku} &bull; BRAND: ${item.brand}
                </div>
                ${item.notes ? `<div style="font-size: 9px; color: #9CA3AF; font-style: italic; margin-top: 2px;">Remark: ${item.notes}</div>` : ""}
              </td>
              <td style="padding: 10px 8px; font-size: 11px; text-align: center; font-weight: bold; font-family: monospace;">${item.quantity}</td>
              <td style="padding: 10px 8px; font-size: 11px; text-align: right; color: #4B5563; font-family: monospace;">INR ${item.selling_price.toLocaleString()}</td>
              <td style="padding: 10px 8px; font-size: 11px; text-align: right; color: #111111; font-family: monospace; font-weight: bold;">INR ${rate.toLocaleString()}</td>
              <td style="padding: 10px 8px; font-size: 11px; text-align: center; color: #4B5563; font-family: monospace;">${item.discount_percent > 0 ? `${item.discount_percent}%` : "—"}</td>
              <td style="padding: 10px 8px; font-size: 11px; text-align: right; color: #111111; font-family: monospace; font-weight: bold;">INR ${item.line_total.toLocaleString()}</td>
            </tr>
          `;
        });

        const areaSum = area.items.reduce((sum, i) => sum + i.line_total, 0);

        areasHtml += `
          <div style="margin-bottom: 20px; page-break-inside: avoid;">
            <div style="background-color: #F3F4F6; border: 1px solid #D1D5DB; padding: 6px 12px; border-radius: 4px; font-weight: bold; font-size: 10px; font-family: monospace; text-transform: uppercase; color: #374151; display: flex; justify-content: space-between; margin-bottom: 10px;">
              <span>SECTION BLOCK: ${area.name}</span>
              <span>TOTAL ITEMS: ${area.items.length}</span>
            </div>
            <table style="width: 100%; border-collapse: collapse; text-align: left; margin-bottom: 8px;">
              <thead>
                <tr style="border-bottom: 2px solid #D1D5DB; color: #4B5563; font-family: monospace; font-size: 9px; text-transform: uppercase;">
                  <th style="padding: 6px 8px;">SKU / ITEM DETAILS</th>
                  <th style="padding: 6px 8px; text-align: center;">QTY</th>
                  <th style="padding: 6px 8px; text-align: right;">STD RATE</th>
                  <th style="padding: 6px 8px; text-align: right;">QUOTE RATE</th>
                  <th style="padding: 6px 8px; text-align: center;">DISC</th>
                  <th style="padding: 6px 8px; text-align: right;">LINE VALUE</th>
                </tr>
              </thead>
              <tbody>
                ${itemsHtml}
              </tbody>
            </table>
            <div style="text-align: right; font-size: 10px; font-family: monospace; text-transform: uppercase; color: #4B5563; padding: 6px 8px; background-color: #F9FAFB; border-top: 1px solid #E5E7EB;">
              Aggregate total for ${area.name}: <span style="font-weight: bold; font-size: 11px; color: #111111; margin-left: 5px;">INR ${areaSum.toLocaleString()}</span>
            </div>
          </div>
        `;
      });
    }

    return `
      <div style="font-family: 'Inter', system-ui, sans-serif; color: #111111; padding: 25px; background-color: #FFFFFF; width: 750px; margin: 0 auto; line-height: 1.4;">
        
        <!-- HEADER -->
        <div style="display: flex; justify-content: space-between; border-bottom: 3px solid #D4AF37; padding-bottom: 20px; margin-bottom: 25px;">
          <div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <div style="width: 28px; height: 28px; background-color: #D4AF37; border-radius: 4px; display: flex; align-items: center; justify-content: center;">
                <div style="width: 14px; height: 14px; background-color: #FFFFFF; transform: rotate(45deg);"></div>
              </div>
              <span style="font-weight: 800; font-size: 20px; letter-spacing: -0.5px;">SPICA <span style="color: #D4AF37;">LIGHTING</span></span>
            </div>
            <div style="font-size: 10px; color: #4B5563; font-family: monospace; margin-top: 12px; line-height: 1.5;">
              <strong style="color: #111111;">Spica Lighting Solutions Pvt. Ltd.</strong><br/>
              Plot 42, Phase-II, Electronic City,<br/>
              Bangalore, Karnataka - 560100<br/>
              contact@spicalighting.com &bull; +91 80 4992 0012
            </div>
          </div>
          
          <div style="text-align: right;">
            <h2 style="font-family: monospace; font-size: 18px; font-weight: bold; color: #D4AF37; margin: 0 0 10px 0; letter-spacing: 1px;">QUOTATION</h2>
            <div style="font-size: 11px; font-family: monospace; color: #4B5563; line-height: 1.5;">
              <div><strong>REF NO:</strong> ${quote.quote_number}</div>
              <div><strong>DATE:</strong> ${quote.quotation_date}</div>
              <div><strong>VALIDITY:</strong> ${quote.validity_period} Days</div>
              <div><strong>VALID UNTIL:</strong> ${validUntilStr}</div>
            </div>
          </div>
        </div>

        <!-- CLIENT & SITE -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 6px; padding: 15px; margin-bottom: 25px;">
          <div>
            <span style="font-size: 9px; font-weight: bold; text-transform: uppercase; color: #6B7280; font-family: monospace;">Quotation For:</span>
            <div style="font-weight: bold; font-size: 13px; color: #111111; margin-top: 2px;">${quote.customer_name}</div>
            ${quote.customer_phone ? `<div style="font-size: 11px; color: #4B5563; font-family: monospace; margin-top: 2px;">${quote.customer_phone}</div>` : ""}
            ${quote.customer_email ? `<div style="font-size: 11px; color: #4B5563; font-family: monospace; text-decoration: underline;">${quote.customer_email}</div>` : ""}
          </div>
          <div>
            <span style="font-size: 9px; font-weight: bold; text-transform: uppercase; color: #6B7280; font-family: monospace;">Project Installation Layout:</span>
            <div style="font-weight: bold; font-size: 13px; color: #D4AF37; margin-top: 2px;">${quote.project_name}</div>
            ${quote.site_address ? `<div style="font-size: 11px; color: #4B5563; margin-top: 2px;">${quote.site_address}</div>` : ""}
            ${quote.project_location ? `<div style="font-size: 10px; color: #6B7280; font-family: monospace; text-transform: uppercase; font-weight: bold; margin-top: 2px;">${quote.project_location}</div>` : ""}
          </div>
        </div>

        <!-- AREA SEGMENTS -->
        <div style="margin-bottom: 25px;">
          ${areasHtml}
        </div>

        <!-- TERMS & TOTALS -->
        <div style="border-top: 1px solid #E5E7EB; padding-top: 15px; display: flex; justify-content: space-between; gap: 20px; page-break-inside: avoid;">
          <div style="max-width: 340px;">
            <span style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #111111; display: block; margin-bottom: 6px;">Commercial terms & conditions:</span>
            <div style="font-size: 9px; color: #4B5563; line-height: 1.5; font-family: monospace;">
              1. Validity: This offer is valid for a strict period of ${quote.validity_period || 30} days.<br/>
              2. Shipping Logistics: Material dispatch is handled directly out of Spica Central Warehousing.<br/>
              3. Taxes: Standard dynamic 18% Central and State Goods Services Tax is included in final total.<br/>
              4. Subject to standard manufacturer warranty coverage limits.
            </div>
          </div>
          
          <div style="width: 250px; background-color: #F9FAFB; padding: 12px; border: 1px solid #E5E7EB; border-radius: 6px; font-family: monospace; font-size: 11px;">
            <div style="display: flex; justify-content: space-between; border-bottom: 1px solid #E5E7EB; padding-bottom: 4px; margin-bottom: 4px; color: #4B5563;">
              <span>Taxable Subtotal:</span>
              <span style="font-weight: bold; color: #111111;">INR ${(quote.subtotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </div>
            <div style="display: flex; justify-content: space-between; border-bottom: 1px solid #E5E7EB; padding-bottom: 4px; margin-bottom: 4px; color: #4B5563;">
              <span>GST (18% rules):</span>
              <span style="font-weight: bold; color: #111111;">INR ${(quote.gst_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-weight: bold; color: #D4AF37; font-size: 12px; padding-top: 4px;">
              <span>GRAND TOTAL:</span>
              <span>INR ${(quote.grand_total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </div>
          </div>
        </div>

        <!-- SIGNATURE BLOCK -->
        <div style="margin-top: 45px; display: flex; justify-content: space-between; align-items: flex-end; page-break-inside: avoid;">
          <div style="font-size: 9px; font-family: monospace; color: #6B7280;">
            <strong style="text-transform: uppercase;">Spica Billing Verification Node</strong><br/>
            Authorized creator: ${quote.created_by_name || "Warehouse Server"}<br/>
            System status: verified authentic
          </div>
          
          <div style="text-align: center; width: 180px;">
            <div style="border-bottom: 1px solid #D1D5DB; height: 35px;"></div>
            <span style="font-size: 9px; text-transform: uppercase; font-family: monospace; color: #4B5563; display: block; margin-top: 6px;">Authorized Signatory</span>
          </div>
        </div>

        <!-- WATERMARK FOOTER -->
        <div style="margin-top: 40px; border-top: 1px dashed #D1D5DB; padding-top: 10px; font-size: 8px; font-family: monospace; color: #9CA3AF; text-align: center;">
          Printed via SPICA LIGHTING OS Terminal v2.0 &bull; Unified Inventory Quotation System
        </div>
        
      </div>
    `;
  };

  // --- DOWNLOAD PDF FUNCTION ---
  const handleDownloadPDF = async (quoteToPrint: ProjectQuotation) => {
    if (!quoteToPrint) return;
    setPdfLoading(true);
    console.log("Compiling high-fidelity PDF...", quoteToPrint);
    showToast("Generating high-fidelity PDF, please wait...", "info");

    try {
      // Find or create printable element
      let element = document.getElementById("spica-quotation-print-container");
      let createdTemp = false;

      if (!element) {
        element = document.createElement("div");
        element.id = "temp-print-container";
        element.style.position = "absolute";
        element.style.left = "-9999px";
        element.style.top = "-9999px";
        element.style.width = "750px";
        element.style.backgroundColor = "#FFFFFF";
        element.style.color = "#111111";
        document.body.appendChild(element);
        element.innerHTML = generateQuotationHTML(quoteToPrint);
        createdTemp = true;
      }

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#FFFFFF",
        logging: false
      });

      if (createdTemp && element.parentNode) {
        element.parentNode.removeChild(element);
      }

      const imgData = canvas.toDataURL("image/jpeg", 0.95);
      const pdf = new jsPDF("p", "mm", "a4");
      const imgWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight, undefined, 'FAST');
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight, undefined, 'FAST');
        heightLeft -= pageHeight;
      }

      const fileName = `Spica_Quotation_${quoteToPrint.quote_number || "Draft"}.pdf`;
      pdf.save(fileName);
      console.log(`Successfully generated and downloaded PDF: ${fileName}`);
      showToast(`PDF ${fileName} downloaded successfully!`, "success");
    } catch (error: any) {
      console.error("PDF generation failed with error:", error);
      showToast(`PDF Generation Failed: ${error?.message || error}`, "error");
    } finally {
      setPdfLoading(false);
    }
  };

  // --- CORE FIRESTORE PERSISTENT SAVE CORE ---
  const saveFormToFirestore = async (forcedStatus?: QuotationStatus): Promise<ProjectQuotation | null> => {
    if (!formProjectName.trim()) {
      showToast("Please specify a validated Project Name.", "error");
      return null;
    }
    if (!formCustomerName.trim()) {
      showToast("Please specify a customer name.", "error");
      return null;
    }

    // Must have elements in sections
    const aggregateItems = formAreas.reduce((sum, a) => sum + a.items.length, 0);
    if (aggregateItems === 0) {
      showToast("Quotation must contain at least 1 lighting item to be registered.", "error");
      return null;
    }

    setIsSaving(true);
    console.log("Saving project quotation to Firestore...");

    const targetStatus = forcedStatus || formStatus;
    const docId = formQuoteId ? formQuoteId : `doc-quote-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
    const isNew = !formQuoteId;

    let quoteNum = "";
    if (isNew) {
      quoteNum = resolveNextQuoteNumber();
    } else {
      const original = quotations.find(q => q.id === formQuoteId);
      quoteNum = original ? original.quote_number : resolveNextQuoteNumber();
    }

    const user_name = user?.name || "Anonymous Client";
    const user_id = user?.id || "unknown";
    const nowISO = new Date().toISOString();

    let savedHistory: QuotationHistoryEntry[] = [];
    if (isNew) {
      savedHistory = [{
        timestamp: nowISO,
        action: "Draft Formulated",
        user_name,
        user_id,
        notes: `Project quotation generated under Spica ID: ${quoteNum}`
      }];
    } else {
      const orig = quotations.find(q => q.id === formQuoteId);
      savedHistory = orig?.history ? [...orig.history] : [];
      
      const statusChanged = orig && orig.status !== targetStatus;
      savedHistory.push({
        timestamp: nowISO,
        action: statusChanged ? `Status Adjusted to ${targetStatus}` : "Quotation Revised",
        user_name,
        user_id,
        notes: `Revised metrics saved. Total Value: INR ${formCalculations.grandTotal.toLocaleString()}`
      });
    }

    const dataPayload: Omit<ProjectQuotation, "id"> = {
      quote_number: quoteNum,
      project_name: formProjectName.trim(),
      customer_name: formCustomerName.trim(),
      customer_phone: formCustomerPhone.trim(),
      customer_email: formCustomerEmail.trim(),
      site_address: formSiteAddress.trim(),
      project_location: formProjectLocation.trim(),
      brand_selection: formBrandSelection,
      quotation_date: formQuoteDate,
      validity_period: formValidityPeriod,
      notes: formNotes.trim(),
      status: targetStatus,
      areas: formAreas,
      total_purchase_price: formCalculations.totalPurchase,
      total_selling_price: formCalculations.totalSelling,
      subtotal: formCalculations.subtotal,
      gst_amount: formCalculations.gstAmount,
      grand_total: formCalculations.grandTotal,
      created_by_id: user_id,
      created_by_name: user_name,
      created_at: isNew ? nowISO : (quotations.find(q => q.id === formQuoteId)?.created_at || nowISO),
      updated_at: nowISO,
      history: savedHistory
    };

    try {
      const docRef = doc(db, "project_quotations", docId);
      const cleanedPayload = cleanFirestorePayload(dataPayload);
      await setDoc(docRef, cleanedPayload);
      
      const finishedRecord: ProjectQuotation = { id: docId, ...cleanedPayload };
      setFormQuoteId(docId);
      setFormStatus(targetStatus);
      
      console.log(`Saved quotation ${quoteNum} to Firestore successfully! ID: ${docId}`);
      showToast(`Quotation ${quoteNum} saved successfully!`, "success");
      setIsSaving(false);
      return finishedRecord;
    } catch (err: any) {
      console.error("Firestore Save Error:", err);
      showToast(`Error saving to Firestore: ${err?.message || err}`, "error");
      setIsSaving(false);
      try {
        handleFirestoreError(err, OperationType.WRITE, `project_quotations/${docId}`);
      } catch (ignored) {}
      return null;
    }
  };

  // --- BUTTON OPERATIONS ROUTERS ---
  const handleSaveQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await saveFormToFirestore();
    if (saved) {
      setSelectedQuote(saved);
      setViewState("preview");
      setPreviewModalQuote(saved);
      setShowPreviewModal(true);
    }
  };

  const handleSaveDraft = async (e: React.MouseEvent) => {
    e.preventDefault();
    await saveFormToFirestore("Draft");
  };

  const handlePreview = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!formProjectName.trim()) {
      showToast("Please specify a certified Project Name.", "error");
      return;
    }
    if (!formCustomerName.trim()) {
      showToast("Please specify a customer name.", "error");
      return;
    }
    const aggregateItems = formAreas.reduce((sum, a) => sum + a.items.length, 0);
    if (aggregateItems === 0) {
      showToast("Quotation must contain at least 1 item for preview.", "error");
      return;
    }

    const mockQuote: ProjectQuotation = {
      id: formQuoteId || "temp",
      quote_number: formQuoteId ? (quotations.find(q => q.id === formQuoteId)?.quote_number || "Draft") : "Draft-Ref",
      project_name: formProjectName.trim(),
      customer_name: formCustomerName.trim(),
      customer_phone: formCustomerPhone.trim(),
      customer_email: formCustomerEmail.trim(),
      site_address: formSiteAddress.trim(),
      project_location: formProjectLocation.trim(),
      brand_selection: formBrandSelection,
      quotation_date: formQuoteDate,
      validity_period: formValidityPeriod,
      notes: formNotes.trim(),
      status: formStatus,
      areas: formAreas,
      total_purchase_price: formCalculations.totalPurchase,
      total_selling_price: formCalculations.totalSelling,
      subtotal: formCalculations.subtotal,
      gst_amount: formCalculations.gstAmount,
      grand_total: formCalculations.grandTotal,
      created_by_id: user?.id || "unknown",
      created_by_name: user?.name || "Anonymous Client",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      history: []
    };

    setPreviewModalQuote(mockQuote);
    setShowPreviewModal(true);
  };

  const handleDownloadPDFClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!formProjectName.trim()) {
      showToast("Please specify a Project Name.", "error");
      return;
    }
    if (!formCustomerName.trim()) {
      showToast("Please specify a customer name.", "error");
      return;
    }
    const aggregateItems = formAreas.reduce((sum, a) => sum + a.items.length, 0);
    if (aggregateItems === 0) {
      showToast("Quotation must contain at least 1 item for PDF generation.", "error");
      return;
    }

    const mockQuote: ProjectQuotation = {
      id: formQuoteId || "temp",
      quote_number: formQuoteId ? (quotations.find(q => q.id === formQuoteId)?.quote_number || "Draft-Ref") : "Draft-Ref",
      project_name: formProjectName.trim(),
      customer_name: formCustomerName.trim(),
      customer_phone: formCustomerPhone.trim(),
      customer_email: formCustomerEmail.trim(),
      site_address: formSiteAddress.trim(),
      project_location: formProjectLocation.trim(),
      brand_selection: formBrandSelection,
      quotation_date: formQuoteDate,
      validity_period: formValidityPeriod,
      notes: formNotes.trim(),
      status: formStatus,
      areas: formAreas,
      total_purchase_price: formCalculations.totalPurchase,
      total_selling_price: formCalculations.totalSelling,
      subtotal: formCalculations.subtotal,
      gst_amount: formCalculations.gstAmount,
      grand_total: formCalculations.grandTotal,
      created_by_id: user?.id || "unknown",
      created_by_name: user?.name || "Anonymous Client",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      history: []
    };

    await handleDownloadPDF(mockQuote);
  };

  const handlePrintPDFClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!formProjectName.trim()) {
      showToast("Please specify a Project Name.", "error");
      return;
    }
    if (!formCustomerName.trim()) {
      showToast("Please specify a customer name.", "error");
      return;
    }
    const aggregateItems = formAreas.reduce((sum, a) => sum + a.items.length, 0);
    if (aggregateItems === 0) {
      showToast("Quotation must contain at least 1 item.", "error");
      return;
    }
    window.print();
  };

  // --- TRANSITIONAL STATUS ADJUSTERS ---
  const handleUpdateStatus = async (quote: ProjectQuotation, nextStatus: QuotationStatus) => {
    const user_name = user?.name || "System Monitor";
    const user_id = user?.id || "unknown";
    const nowISO = new Date().toISOString();

    const revisedHistory = [...(quote.history || [])];
    revisedHistory.push({
      timestamp: nowISO,
      action: `Status Transition from ${quote.status} to ${nextStatus}`,
      user_name,
      user_id,
      notes: `Manual status correction committed via administration tray.`
    });

    const docId = quote.id;
    try {
      const docRef = doc(db, "project_quotations", docId);
      const updatedFields = {
        status: nextStatus,
        updated_at: nowISO,
        history: revisedHistory
      };
      
      const updatedQuote = cleanFirestorePayload({ ...quote, ...updatedFields });
      await setDoc(docRef, updatedQuote);
      
      // Sync local highlights
      setSelectedQuote(updatedQuote);
      setQuotations(prev => prev.map(q => q.id === docId ? updatedQuote : q));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `project_quotations/${docId}`);
    }
  };

  // --- PRINT & SAVE TRIVIAL LOG TRIGGERS ---
  const handleTriggerPrintPDF = () => {
    if (!selectedQuote) return;
    
    // Log dynamic generated history entries in background
    const user_name = user?.name || "Terminal Operator";
    const user_id = user?.id || "unknown";
    const nowISO = new Date().toISOString();
    
    const revisedHistory = [...(selectedQuote.history || [])];
    revisedHistory.push({
      timestamp: nowISO,
      action: "Quotation PDF Compiled",
      user_name,
      user_id,
      notes: "Printed/Saved vector PDF artifact through system browser engine."
    });

    const docId = selectedQuote.id;
    const updatedQuote = cleanFirestorePayload({ ...selectedQuote, history: revisedHistory });

    setDoc(doc(db, "project_quotations", docId), updatedQuote)
      .then(() => {
        setSelectedQuote(updatedQuote);
        setQuotations(prev => prev.map(q => q.id === docId ? updatedQuote : q));
      })
      .catch((e) => console.error("History logging failed", e));

    window.print();
  };

  // --- DELETE QUOTE GATES ---
  const handleDeleteQuote = async (quote: ProjectQuotation) => {
    if (!isAdmin) {
      alert("Restriction: Deletion privileges are strictly limited to System Administrators.");
      return;
    }
    if (!confirm(`Warning: Are you absolutely certain you want to purge Quotation ${quote.quote_number} permanently from records?`)) {
      return;
    }

    try {
      await deleteDoc(doc(db, "project_quotations", quote.id));
      setViewState("list");
      setSelectedQuote(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `project_quotations/${quote.id}`);
    }
  };

  return (
    <div id="spica-quotations-module" className="space-y-6 text-white font-sans pb-12 print:bg-white print:text-black">
      
      {/* 
        =========================================================
        VIEW ROUTER 1: LISTING DASHBOARD
        =========================================================
      */}
      {viewState === "list" && (
        <div className="space-y-6 print:hidden">
          
          {/* Header Action Row */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-[#0D0D0D] p-6 border border-[#D4AF37]/10 rounded-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#D4AF37]/[0.02] rounded-full blur-2xl"></div>
            <div>
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#D4AF37]" />
                <h1 className="text-xl font-bold uppercase tracking-tight">Project Quotations</h1>
              </div>
              <p className="text-xs text-[#8E8E8E] font-mono mt-1">
                Replace custom Word/Excel workflows with consolidated system quoting.
              </p>
            </div>
            
            <button
              id="quick-create-project-btn"
              onClick={handleInitCreateView}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#D4AF37] text-black font-bold uppercase tracking-wider text-xs rounded-lg hover:bg-[#F5F5F5] transition-all cursor-pointer font-mono shadow-lg hover:shadow-[#D4AF37]/10 whitespace-nowrap self-end sm:self-auto"
            >
              <Plus className="w-4 h-4 text-black stroke-[3]" />
              <span>Quick Create Project</span>
            </button>
          </div>

          {/* Metric KPIs Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            
            {/* Total Quotations */}
            <div className="bg-[#161616] border-l-4 border-[#8E8E8E] p-4 rounded-r-lg shadow-lg">
              <span className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono font-bold block mb-1">Total Quotations</span>
              <p className="text-2xl font-bold">{summaryKpis.totalCount}</p>
              <p className="text-[9px] text-[#8E8E8E] font-mono mt-2">Aggregated customer records.</p>
            </div>

            {/* Approved Quotations */}
            <div className="bg-[#161616] border-l-4 border-emerald-500 p-4 rounded-r-lg shadow-lg">
              <span className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono font-bold block mb-1">Approved Deals</span>
              <p className="text-2xl font-bold text-emerald-400">{summaryKpis.approvedCount}</p>
              <p className="text-[9px] text-[#8E8E8E] font-mono mt-2">Ready for invoice dispatch.</p>
            </div>

            {/* Pending Quotations */}
            <div className="bg-[#161616] border-l-4 border-amber-500 p-4 rounded-r-lg shadow-lg">
              <span className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono font-bold block mb-1">Drafts & Sent</span>
              <p className="text-2xl font-bold text-amber-400">{summaryKpis.pendingCount}</p>
              <p className="text-[9px] text-[#8E8E8E] font-mono mt-2">Active pipeline negotiations.</p>
            </div>

            {/* Rejected Quotations */}
            <div className="bg-[#161616] border-l-4 border-red-500 p-4 rounded-r-lg shadow-lg">
              <span className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono font-bold block mb-1">Rejected Offers</span>
              <p className="text-2xl font-bold text-red-400">{summaryKpis.rejectedCount}</p>
              <p className="text-[9px] text-[#8E8E8E] font-mono mt-2">Lost or archived proposals.</p>
            </div>

            {/* Quotation Value Pipeline */}
            <div className="bg-[#161616] border-l-4 border-[#D4AF37] p-4 rounded-r-lg shadow-lg lg:col-span-1 md:col-span-2">
              <span className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono font-bold block mb-1">Pipeline Net Value</span>
              <p className="text-2xl font-bold text-[#D4AF37] font-mono">₹ {summaryKpis.pipelineSum.toLocaleString()}</p>
              <p className="text-[9px] text-[#8E8E8E] font-mono mt-2">Combined booking valuation.</p>
            </div>

          </div>

          {/* Filtering and Query Tools Controls */}
          <div className="bg-[#0D0D0D] p-5 border border-neutral-900 rounded-xl flex flex-col md:flex-row gap-4 items-center">
            
            {/* Search Input */}
            <div className="relative w-full md:flex-1">
              <Search className="w-4 h-4 text-[#8E8E8E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by customer, project name, location or quote ID..."
                className="w-full pl-10 pr-4 py-2.5 bg-[#141414] border border-neutral-800 rounded-lg text-xs text-[#F5F5F5] placeholder-zinc-600 focus:outline-none focus:border-[#D4AF37]/50"
              />
            </div>

            {/* Status Filter Dropdown */}
            <div className="w-full md:w-48 flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E8E8E] whitespace-nowrap">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 bg-[#141414] border border-neutral-800 rounded-lg text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]/50"
              >
                <option value="all">ALL STATUSES</option>
                <option value="Draft">DRAFT</option>
                <option value="Sent">SENT</option>
                <option value="Approved">APPROVED</option>
                <option value="Rejected">REJECTED</option>
                <option value="Expired">EXPIRED</option>
              </select>
            </div>

            {/* Brand Filter Dropdown */}
            <div className="w-full md:w-48 flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E8E8E] whitespace-nowrap">Brand:</span>
              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="w-full px-3 py-2 bg-[#141414] border border-neutral-800 rounded-lg text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]/50"
              >
                <option value="all">ALL BRANDS</option>
                <option value="Wipro">WIPRO</option>
                <option value="Philips">PHILIPS</option>
                <option value="Havells">HAVELLS</option>
                <option value="Crompton">CROMPTON</option>
                <option value="Other">OTHER</option>
              </select>
            </div>

          </div>

          {/* Quotations List Table Grid */}
          <div className="bg-[#111111] border border-zinc-900 rounded-xl overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-zinc-900 flex justify-between items-center bg-[#0D0D0D]">
              <span className="text-[10px] uppercase font-mono tracking-widest font-bold text-[#8E8E8E]">Recent Quotations Database</span>
              <span className="text-[10px] uppercase font-mono text-[#8E8E8E]">Matched: {filteredQuotations.length}</span>
            </div>

            {loading ? (
              <div className="py-24 text-center font-mono text-xs text-[#8E8E8E] space-y-2">
                <div className="w-6 h-6 border-2 border-[#D4AF37]/30 border-t-[#D4AF37] rounded-full animate-spin mx-auto mb-2"></div>
                <span>Scanning quotes schema...</span>
              </div>
            ) : filteredQuotations.length === 0 ? (
              <div className="py-24 text-center text-zinc-650 font-mono text-xs max-w-sm mx-auto space-y-4">
                <FolderOpen className="w-8 h-8 text-neutral-800 mx-auto" strokeWidth={1} />
                <p>No project quotations log found. Launch a New Project wizard to construct your first professional quote breakdown!</p>
                <button
                  onClick={handleInitCreateView}
                  className="px-4 py-2 border border-[#D4AF37]/20 text-[#D4AF37] rounded uppercase font-bold text-[10px] hover:bg-[#D4AF37]/5 font-mono"
                >
                  Create Project Quote
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-black border-b border-neutral-900 text-[#8E8E8E] font-mono tracking-wider text-[9px] uppercase">
                      <th className="p-4">Quote Number</th>
                      <th className="p-4">Project / Site Name</th>
                      <th className="p-4">Customer Name</th>
                      <th className="p-4">Configured Brand</th>
                      <th className="p-4">Form Date</th>
                      <th className="p-4">Terms</th>
                      <th className="p-4 text-right">Grand Total (GST inc.)</th>
                      <th className="p-4 text-center">Status</th>
                      <th className="p-4 text-right">Operations</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-900/40">
                    {filteredQuotations.map((q) => {
                      // Color schemes
                      const statusColors: any = {
                        Draft: "bg-neutral-800/80 text-zinc-300 border-zinc-700/60",
                        Sent: "bg-blue-950/40 text-blue-300 border-blue-500/20",
                        Approved: "bg-emerald-950/40 text-emerald-300 border-emerald-500/20",
                        Rejected: "bg-red-950/40 text-red-300 border-red-500/20",
                        Expired: "bg-amber-950/40 text-amber-300 border-amber-500/20",
                      };

                      return (
                        <tr 
                          key={q.id}
                          className="hover:bg-[#D4AF37]/[0.02] border-b border-zinc-900/50 hover:border-[#D4AF37]/15 transition-all duration-150 group"
                        >
                          {/* Quote Number */}
                          <td className="p-4 font-mono font-bold text-[#D4AF37]">
                            <button 
                              onClick={() => { setSelectedQuote(q); setViewState("preview"); }}
                              className="hover:underline text-left cursor-pointer"
                            >
                              {q.quote_number}
                            </button>
                          </td>

                          {/* Project Name */}
                          <td className="p-4 font-bold text-zinc-150 truncate max-w-xs">
                            <div>{q.project_name}</div>
                            <span className="text-[10px] text-[#8E8E8E] font-mono uppercase block">{q.project_location || "No site specified"}</span>
                          </td>

                          {/* Customer Details */}
                          <td className="p-4 text-zinc-300">
                            <div>{q.customer_name}</div>
                            <span className="text-[10px] text-[#8E8E8E] block">{q.customer_email || "No email"}</span>
                          </td>

                          {/* Brand Selection */}
                          <td className="p-4 font-mono">
                            <span className="px-2 py-0.5 rounded text-[10px] bg-neutral-900 border border-neutral-800 text-neutral-400">
                              {q.brand_selection}
                            </span>
                          </td>

                          {/* Quotation Date */}
                          <td className="p-4 text-[#8E8E8E] font-mono">
                            {q.quotation_date}
                          </td>

                          {/* Validity Period */}
                          <td className="p-4 text-[#8E8E8E] font-mono">
                            {q.validity_period} Days
                          </td>

                          {/* Grand Total */}
                          <td className="p-4 font-bold font-mono text-[#D4AF37] text-right text-sm">
                            ₹ {q.grand_total ? q.grand_total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"}
                          </td>

                          {/* Colored Badges */}
                          <td className="p-4 text-center">
                            <span className={`px-2 py-0.5 rounded text-[9px] font-bold font-mono border uppercase tracking-wider ${statusColors[q.status] || "bg-zinc-800 text-zinc-300"}`}>
                              {q.status}
                            </span>
                          </td>

                          {/* Action Controls */}
                          <td className="p-4 text-right whitespace-nowrap">
                            <div className="flex justify-end gap-2">
                              {/* Open Preview */}
                              <button
                                onClick={() => { setSelectedQuote(q); setViewState("preview"); }}
                                title="Open Live Preview"
                                className="p-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded text-neutral-400 hover:text-white transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              
                              {/* Edit Quotation */}
                              <button
                                onClick={() => handleInitEditView(q)}
                                title="Edit Codebook"
                                className="p-1.5 bg-neutral-900 hover:bg-[#D4AF37]/10 border border-neutral-800 hover:border-[#D4AF37]/20 rounded text-neutral-400 hover:text-[#D4AF37] transition-colors"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              {/* Delete (Admin restrictive) */}
                              {isAdmin && (
                                <button
                                  onClick={() => handleDeleteQuote(q)}
                                  title="Delete Document"
                                  className="p-1.5 bg-neutral-900 hover:bg-red-950/40 border border-neutral-800 hover:border-red-900/30 rounded text-neutral-400 hover:text-red-400 transition-colors"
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
          </div>
        </div>
      )}

      {/* 
        =========================================================
        VIEW ROUTER 2: CREATE / EDIT WIZARD MODULE PANEL
        =========================================================
      */}
      {(viewState === "create" || viewState === "edit") && (
        <form onSubmit={handleSaveQuotation} className="space-y-6 print:hidden">
          
          {/* Header Bar */}
          <div className="flex justify-between items-center bg-[#0D0D0D] p-5 border border-[#D4AF37]/20 rounded-xl">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setViewState("list")}
                className="p-2 hover:bg-neutral-900 rounded-lg text-neutral-400 hover:text-white transition-all flex items-center justify-center border border-neutral-800 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <h1 className="text-base font-bold uppercase tracking-tight">
                  {viewState === "create" ? "Quick Create Project Quotation" : `Assemble Revision File - ${formQuoteId}`}
                </h1>
                <p className="text-[10px] text-[#8E8E8E] font-mono uppercase mt-0.5">
                  {viewState === "create" ? `Next Sequential Code: ${resolveNextQuoteNumber()}` : "Formulate details with live area-wise metrics checks"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              <button
                type="button"
                onClick={() => setViewState("list")}
                className="px-3.5 py-2 border border-neutral-800 hover:bg-neutral-905 rounded-lg text-xs font-semibold uppercase tracking-wider font-mono text-[#8E8E8E] hover:text-[#F5F5F5] transition-all cursor-pointer flex items-center gap-1.5"
                title="Return to index list"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
              
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isSaving}
                className="px-3.5 py-2 bg-neutral-900 border border-neutral-800 hover:border-[#D4AF37]/40 hover:bg-neutral-850 rounded-lg text-xs font-semibold uppercase tracking-wider font-mono text-[#D4AF37] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                title="Save this quote as a Draft status"
              >
                {isSaving ? (
                  <span className="w-3.5 h-3.5 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                Save Draft
              </button>

              <button
                type="button"
                onClick={handlePreview}
                className="px-3.5 py-2 bg-neutral-900 border border-neutral-800 hover:border-[#D4AF37]/40 hover:bg-neutral-850 rounded-lg text-xs font-semibold uppercase tracking-wider font-mono text-[#F5F5F5] transition-all cursor-pointer flex items-center gap-1.5"
                title="Preview layout in a high-fidelity modal"
              >
                <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
                Preview
              </button>

              <button
                type="button"
                onClick={handleDownloadPDFClick}
                disabled={pdfLoading}
                className="px-3.5 py-2 bg-neutral-900 border border-neutral-800 hover:border-[#D4AF37]/40 hover:bg-neutral-850 rounded-lg text-xs font-semibold uppercase tracking-wider font-mono text-[#F5F5F5] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                title="Compile and download a real vector PDF"
              >
                {pdfLoading ? (
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
                )}
                Download PDF
              </button>

              <button
                type="button"
                onClick={handlePrintPDFClick}
                className="px-3.5 py-2 bg-neutral-900 border border-neutral-800 hover:border-[#D4AF37]/40 hover:bg-neutral-850 rounded-lg text-xs font-semibold uppercase tracking-wider font-mono text-[#F5F5F5] transition-all cursor-pointer flex items-center gap-1.5"
                title="Trigger browser print operation"
              >
                <Printer className="w-3.5 h-3.5 text-[#D4AF37]" />
                Print PDF
              </button>

              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 bg-[#D4AF37] hover:bg-[#E5BE45] text-black font-bold uppercase tracking-wider text-xs rounded-lg transition-all cursor-pointer font-mono shadow-md flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                title="Commit and open preview mode"
              >
                {isSaving ? (
                  <span className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <FileCheck className="w-3.5 h-3.5" />
                )}
                Save & Preview
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* BLOCK A: CORE CLIENT / SITE INFORMATION */}
            <div className="bg-[#111111] border border-neutral-900/60 p-5 rounded-xl space-y-4 lg:col-span-1 shadow-xl">
              <div className="border-b border-zinc-900 pb-2 mb-3">
                <span className="text-[10px] uppercase font-mono tracking-widest font-bold text-[#D4AF37]">1. Project & Client Specifications</span>
              </div>

              {/* Project Name */}
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-[#8E8E8E] font-mono font-bold block">Project/Site Name <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  value={formProjectName}
                  onChange={(e) => setFormProjectName(e.target.value)}
                  placeholder="e.g., Harindranath Chandelier Overhaul"
                  className="w-full px-3 py-2 bg-[#141414] border border-neutral-805 rounded-lg text-xs text-white focus:outline-none focus:border-[#D4AF37]/50"
                />
              </div>

              {/* Customer Name */}
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-[#8E8E8E] font-mono font-bold block">Customer Business / Name <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  value={formCustomerName}
                  onChange={(e) => setFormCustomerName(e.target.value)}
                  placeholder="e.g., Harindranath Dev"
                  className="w-full px-3 py-2 bg-[#141414] border border-neutral-805 rounded-lg text-xs text-white focus:outline-none focus:border-[#D4AF37]/50"
                />
              </div>

              {/* Customer Phone & Email Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono block">Customer Phone</label>
                  <input
                    type="text"
                    value={formCustomerPhone}
                    onChange={(e) => setFormCustomerPhone(e.target.value)}
                    placeholder="+91 XXXXX"
                    className="w-full px-3 py-2 bg-[#141414] border border-neutral-805 rounded-lg text-xs text-white focus:outline-none focus:border-[#D4AF37]/50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono block">Customer Email</label>
                  <input
                    type="email"
                    value={formCustomerEmail}
                    onChange={(e) => setFormCustomerEmail(e.target.value)}
                    placeholder="name@email.com"
                    className="w-full px-3 py-2 bg-[#141414] border border-neutral-850 rounded-lg text-xs text-white focus:outline-none focus:border-[#D4AF37]/50 animate-none"
                  />
                </div>
              </div>

              {/* Site Address */}
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-[#8E8E8E] font-mono block">Site Address / Remarks</label>
                <input
                  type="text"
                  value={formSiteAddress}
                  onChange={(e) => setFormSiteAddress(e.target.value)}
                  placeholder="Ground Floor Area, Block A"
                  className="w-full px-3 py-2 bg-[#141414] border border-neutral-805 rounded-lg text-xs text-white focus:outline-none focus:border-[#D4AF37]/50"
                />
              </div>

              {/* Project Location & Brand Choice selection */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono block">Site Location</label>
                  <input
                    type="text"
                    value={formProjectLocation}
                    onChange={(e) => setFormProjectLocation(e.target.value)}
                    placeholder="Bangalore, IND"
                    className="w-full px-3 py-2 bg-[#141414] border border-neutral-810 rounded-lg text-xs text-white focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono block">Brand Selection</label>
                  <select
                    value={formBrandSelection}
                    onChange={(e) => setFormBrandSelection(e.target.value as any)}
                    className="w-full px-3 py-2 bg-[#141414] border border-neutral-805 rounded-lg text-xs text-white focus:outline-none focus:border-[#D4AF37]/50"
                  >
                    <option value="Wipro">Wipro</option>
                    <option value="Philips">Philips</option>
                    <option value="Havells">Havells</option>
                    <option value="Crompton">Crompton</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              {/* Quotation Date & Validity */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono block">Form Date</label>
                  <input
                    type="date"
                    required
                    value={formQuoteDate}
                    onChange={(e) => setFormQuoteDate(e.target.value)}
                    className="w-full px-3 py-2 bg-[#141414] border border-neutral-805 rounded-lg text-xs text-white focus:outline-none focus:border-[#D4AF37]/50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase tracking-wider text-[#8E8E8E] font-mono block">Validity Days</label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={formValidityPeriod}
                    onChange={(e) => setFormValidityPeriod(parseInt(e.target.value, 10) || 30)}
                    className="w-full px-3 py-2 bg-[#141414] border border-neutral-805 rounded-lg text-xs text-white focus:outline-none focus:border-[#D4AF37]/50"
                  />
                </div>
              </div>

              {/* Status Selector */}
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-[#8E8E8E] font-mono font-bold block">Deal Status State</label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as QuotationStatus)}
                  className="w-full px-3 py-2 bg-[#141414] border border-neutral-805 rounded-lg text-xs text-white focus:outline-none focus:border-[#D4AF37]/50"
                >
                  <option value="Draft">Draft</option>
                  <option value="Sent">Sent</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Expired">Expired</option>
                </select>
              </div>

              {/* Notes */}
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-[#8E8E8E] font-mono block">Terms / External Notes</label>
                <textarea
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Supply will only be committed upon dispatch validation."
                  rows={4}
                  className="w-full px-3 py-2 bg-[#141414] border border-neutral-805 rounded-lg text-xs text-white focus:outline-none focus:border-[#D4AF37]/50 resize-none font-sans"
                />
              </div>

            </div>

            {/* BLOCK B: SECTIONS AREA & PRODUCTS LOADOUT */}
            <div className="bg-[#111111] border border-neutral-900/60 p-5 rounded-xl lg:col-span-2 space-y-4 shadow-xl">
              
              {/* Area Navigation Header */}
              <div className="border-b border-zinc-900 pb-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <span className="text-[10px] uppercase font-mono tracking-widest font-bold text-[#D4AF37] block">2. AREA MANAGEMENT & CONFIGURATION</span>
                  <p className="text-[9px] text-[#8E8E8E] font-mono mt-0.5">Partition quotes into neat architectural floor runs</p>
                </div>

                <button
                  type="button"
                  onClick={handleAddArea}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 border border-[#D4AF37]/20 text-[#D4AF37] text-[10px] uppercase font-mono font-bold rounded cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Area Section</span>
                </button>
              </div>

              {/* Area tabs selectors row */}
              <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
                {formAreas.map((area, idx) => {
                  const isActive = activeAreaId === area.id;
                  return (
                    <div 
                      key={area.id}
                      className={`flex items-center gap-1.5 shrink-0 px-3 py-1.5 rounded-lg border text-xs font-mono transition-all ${
                        isActive 
                          ? "bg-[#D4AF37]/10 border-[#D4AF37]/35 text-[#D4AF37] font-bold" 
                          : "bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveAreaId(area.id)}
                        className="cursor-pointer text-left focus:outline-none"
                      >
                        {area.name} <span className="text-[9px] text-[#8E8E8E] font-normal font-mono ml-1">({area.items.length})</span>
                      </button>

                      {/* Controls inside current tab */}
                      <div className="flex items-center gap-1 ml-2 pl-2 border-l border-neutral-800">
                        {/* Up Order */}
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => handleReorderArea(idx, "up")}
                            title="Shift Area Left"
                            className="p-0.5 text-neutral-500 hover:text-white"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                        )}
                        {/* DownOrder */}
                        {idx < formAreas.length - 1 && (
                          <button
                            type="button"
                            onClick={() => handleReorderArea(idx, "down")}
                            title="Shift Area Right"
                            className="p-0.5 text-neutral-500 hover:text-white"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        )}

                        {/* Rename */}
                        <button
                          type="button"
                          onClick={() => handleRenameArea(area.id, area.name)}
                          title="Rename Section"
                          className="p-0.5 hover:text-[#D4AF37]"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>

                        {/* Delete */}
                        <button
                          type="button"
                          onClick={() => handleDeleteArea(area.id)}
                          title="Delete Section"
                          className="p-0.5 hover:text-red-400"
                        >
                          <Trash2 className="w-3 h-3 text-red-500" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Selected Area Content Listing layout */}
              {(() => {
                const activeArea = formAreas.find(a => a.id === activeAreaId);
                if (!activeArea) return <div className="text-center font-mono py-12 text-zinc-650">Choose or configure an active floor block division.</div>;

                return (
                  <div className="space-y-4">
                    <div className="flex justify-between items-center bg-black/30 p-3 border border-neutral-900 rounded-lg">
                      <span className="text-[10px] font-mono text-[#8E8E8E] uppercase">
                        Active area: <span className="font-bold text-white font-sans">{activeArea.name}</span>
                      </span>

                      {/* Product Selector Trigger */}
                      <button
                        type="button"
                        onClick={() => {
                          setProductSearchTerm("");
                          setShowProductSelector(true);
                        }}
                        className="flex items-center gap-1.5 px-3 py-1 bg-[#D4AF37] text-black text-[10px] font-mono font-bold uppercase rounded hover:bg-white transition-colors cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5 text-black" />
                        <span>Search Inventory FindeR</span>
                      </button>
                    </div>

                    {/* Area Items Listing Grid */}
                    {activeArea.items.length === 0 ? (
                      <div className="py-16 text-center border border-dashed border-neutral-850 rounded-xl max-w-md mx-auto space-y-3">
                        <Layers className="w-6 h-6 text-neutral-600 mx-auto" />
                        <p className="text-[11px] text-neutral-500 font-mono">No components mapped to this sector. Click search to load units from inventory catalog!</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeArea.items.map((item) => (
                          <div 
                            key={item.id}
                            className="bg-[#141414] border border-neutral-900 px-4 py-3 rounded-lg flex flex-col md:flex-row gap-4 justify-between items-start md:items-center relative"
                          >
                            <div className="flex gap-3 items-center">
                              {/* Product Image Thumbnail */}
                              {item.image_url ? (
                                <img
                                  src={item.image_url}
                                  alt={item.product_name}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 object-cover rounded border border-neutral-800"
                                />
                              ) : (
                                <div className="w-10 h-10 bg-neutral-900 rounded border border-neutral-800 flex items-center justify-center font-bold text-[#8E8E8E] text-[10px] uppercase shrink-0">
                                  SKU
                                </div>
                              )}
                              <div>
                                <h3 className="text-xs font-bold font-sans text-neutral-200">{item.product_name}</h3>
                                <p className="text-[10px] text-[#8E8E8E] font-mono uppercase">
                                  {item.sku} • {item.brand} • Standard Base: ₹ {item.selling_price.toLocaleString()}
                                </p>
                              </div>
                            </div>

                            {/* Live Parameter Controllers fields */}
                            <div className="grid grid-cols-4 gap-2 w-full md:w-auto items-end">
                              
                              {/* Quantity */}
                              <div className="space-y-1">
                                <span className="text-[8px] uppercase tracking-wider text-[#8E8E8E] font-mono block">Qty</span>
                                <input
                                  type="number"
                                  min="1"
                                  value={item.quantity}
                                  onChange={(e) => handleUpdateItem(activeAreaId, item.id, { quantity: parseInt(e.target.value, 10) || 1 })}
                                  className="w-full px-2 py-1 bg-black border border-neutral-800 rounded font-mono text-center text-xs text-white"
                                />
                              </div>

                              {/* Custom Rate Override */}
                              <div className="space-y-1 col-span-2 sm:col-span-1">
                                <span className="text-[8px] uppercase tracking-wider text-[#8E8E8E] font-mono block">Override Rate</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={item.custom_rate !== undefined ? item.custom_rate : ""}
                                  placeholder={String(item.selling_price)}
                                  onChange={(e) => handleUpdateItem(activeAreaId, item.id, { custom_rate: e.target.value === "" ? undefined : parseFloat(e.target.value) })}
                                  className="w-full px-2 py-1 bg-black border border-neutral-800 rounded font-mono text-center text-xs text-white"
                                />
                              </div>

                              {/* Discount % */}
                              <div className="space-y-1">
                                <span className="text-[8px] uppercase tracking-wider text-[#8E8E8E] font-mono block">Disc %</span>
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  value={item.discount_percent}
                                  onChange={(e) => handleUpdateItem(activeAreaId, item.id, { discount_percent: parseFloat(e.target.value) || 0 })}
                                  className="w-full px-2 py-1 bg-black border border-neutral-800 rounded font-mono text-center text-xs text-white"
                                />
                              </div>

                              {/* Calculated total */}
                              <div className="text-right font-mono font-bold text-xs text-[#D4AF37] self-center">
                                <div>₹ {item.line_total.toLocaleString()}</div>
                                <span className="text-[8px] text-[#8E8E8E] font-normal block">Net Total</span>
                              </div>

                            </div>

                            {/* Notes & Delete controls tray in footer row */}
                            <div className="w-full border-t border-neutral-900/60 pt-2 mt-1 flex justify-between items-center gap-4">
                              <input
                                type="text"
                                value={item.notes || ""}
                                placeholder="Area special notes (e.g. 5-meter drop pendant)..."
                                onChange={(e) => handleUpdateItem(activeAreaId, item.id, { notes: e.target.value })}
                                className="flex-1 bg-transparent border-none text-[10px] text-neutral-400 placeholder-neutral-700 focus:outline-none focus:ring-0"
                              />

                              <button
                                type="button"
                                onClick={() => handleRemoveItem(activeAreaId, item.id)}
                                className="p-1 hover:bg-red-950/20 rounded border border-transparent hover:border-red-900/10 text-neutral-600 hover:text-red-400 transition-all cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                          </div>
                        ))}

                        {/* Combined Area Total summary block */}
                        <div className="bg-black/20 p-3 rounded-lg border border-neutral-900/50 flex justify-between font-mono text-xs text-neutral-400">
                          <span>Area aggregate Total:</span>
                          <span className="font-bold text-white">
                            ₹ {activeArea.items.reduce((sum, item) => sum + item.line_total, 0).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    )}

                  </div>
                );
              })()}

              <div className="h-4 border-b border-neutral-900/60 my-6"></div>

              {/* CALCULATION STATS SUMMARY BREAKDOWN ROW */}
              <div className="bg-[#0A0A0A] border border-neutral-900 p-5 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-6 font-mono text-xs">
                
                <div className="space-y-1 border-r border-neutral-900 pr-4">
                  <span className="text-[9px] uppercase font-bold text-neutral-500">Gross Subtotal:</span>
                  <p className="text-sm font-bold text-white">₹ {formCalculations.subtotal.toLocaleString()}</p>
                  <p className="text-[8px] text-[#8E8E8E]">Before dynamic states GST.</p>
                </div>

                <div className="space-y-1 border-r border-neutral-900 pr-4">
                  <span className="text-[9px] uppercase font-bold text-neutral-500">CGST (9%) + SGST (9%):</span>
                  <p className="text-sm font-bold text-zinc-300">₹ {formCalculations.gstAmount.toLocaleString()}</p>
                  <p className="text-[8px] text-[#8E8E8E]">Estimated 18% tax book value.</p>
                </div>

                <div className="space-y-1">
                  <span className="text-[9px] uppercase font-bold text-[#D4AF37]">Grand Total Aggregate:</span>
                  <p className="text-base font-bold text-[#D4AF37]">₹ {formCalculations.grandTotal.toLocaleString()}</p>
                  <p className="text-[8px] text-[#8E8E8E]">Net dynamic quote computation.</p>
                </div>

              </div>

            </div>

          </div>

          {/* 
            =========================================================
            POPUP TARGET PANEL overlay: PRODUCT INVENTORY SELECTOR
            =========================================================
          */}
          <AnimatePresence>
            {showProductSelector && (
              <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4 print:hidden">
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="bg-[#141414] border border-[#D4AF37]/35 w-full max-w-2xl rounded-xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col"
                >
                  <div className="p-4 border-b border-neutral-900 flex justify-between items-center bg-black/40">
                    <div className="flex items-center gap-2">
                      <FolderOpen className="w-4.5 h-4.5 text-[#D4AF37]" />
                      <span className="text-xs font-mono uppercase font-bold text-white">Select Product from Spica Catalog</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowProductSelector(false)}
                      className="text-neutral-500 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 bg-black/20 border-b border-neutral-900 flex flex-col sm:flex-row gap-3">
                    {/* Search Field */}
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={productSearchTerm}
                        onChange={(e) => setProductSearchTerm(e.target.value)}
                        placeholder="Search product metadata..."
                        className="w-full pl-8 pr-4 py-2 bg-[#121212] border border-neutral-800 rounded font-sans text-xs focus:outline-none"
                      />
                    </div>

                    {/* Category Sorter */}
                    <select
                      value={selectedProductCategory}
                      onChange={(e) => setSelectedProductCategory(e.target.value)}
                      className="px-3 py-2 bg-[#121212] border border-neutral-800 rounded text-xs text-neutral-400 focus:outline-none min-w-[140px]"
                    >
                      <option value="all">ALL CATEGORIES</option>
                      {productCategories.map(cat => (
                        <option key={cat} value={cat}>{cat.toUpperCase()}</option>
                      ))}
                    </select>
                  </div>

                  {/* Products Grid list */}
                  <div className="overflow-y-auto p-4 space-y-2 flex-grow max-h-[50vh] scrollbar-thin">
                    {filteredProductsToSelect.length === 0 ? (
                      <div className="py-12 text-center text-neutral-600 font-mono text-xs">No conforming products matched search.</div>
                    ) : (
                      filteredProductsToSelect.map(prod => (
                        <div
                          key={prod.id}
                          className="p-3 bg-neutral-900 hover:bg-[#D4AF37]/[0.02] border border-neutral-800 hover:border-[#D4AF37]/20 rounded-lg flex items-center justify-between transition-all"
                        >
                          <div className="flex gap-3 items-center">
                            {prod.image_url ? (
                              <img
                                src={prod.image_url}
                                alt={prod.product_name}
                                className="w-10 h-10 object-cover rounded border border-neutral-800 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 bg-black border border-neutral-800 rounded flex items-center justify-center font-bold text-xs text-neutral-500 shrink-0">
                                SKU
                              </div>
                            )}

                            <div>
                              <h4 className="text-xs font-bold text-neutral-100">{prod.product_name}</h4>
                              <p className="text-[10px] text-neutral-500 font-mono uppercase">
                                SKU: {prod.sku} • BRAND: {prod.brand} • CATEGORY: {prod.category}
                              </p>
                              <p className="text-[10px] text-[#D4AF37] font-mono uppercase mt-0.5">
                                RATE: ₹ {prod.selling_price.toLocaleString()} • STOCK: {prod.quantity} units
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleAddProductToArea(prod)}
                            className="px-2.5 py-1.5 bg-[#D4AF37]/10 hover:bg-[#D4AF37] border border-[#D4AF37]/20 hover:border-transparent text-[#D4AF37] hover:text-black text-[9px] uppercase font-mono font-bold rounded transition-colors cursor-pointer"
                          >
                            Add To Area
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

        </form>
      )}

      {/* 
        =========================================================
        VIEW ROUTER 3: HIGH-FIDELITY LIVE PREVIEW & PRINT MODULE
        =========================================================
      */}
      {viewState === "preview" && selectedQuote && (
        <div className="space-y-6">
          
          {/* Action Header row */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-[#0D0D0D] p-5 border border-neutral-900 rounded-xl shadow-xl print:hidden">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setViewState("list")}
                className="p-2 hover:bg-neutral-900 rounded-lg text-neutral-400 hover:text-white transition-all flex items-center justify-center border border-neutral-800 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <h1 className="text-base font-bold uppercase tracking-tight">
                  Quotation Artifact Preview
                </h1>
                <p className="text-[10px] text-[#8E8E8E] font-mono mt-0.5">
                  ID: {selectedQuote.quote_number} • STATUS: <span className="text-[#D4AF37] font-bold">{selectedQuote.status}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {/* Back to Edit */}
              <button
                onClick={() => handleInitEditView(selectedQuote)}
                className="flex items-center gap-1.5 px-4 py-2 border border-neutral-800 hover:bg-neutral-950 rounded-lg text-xs font-semibold uppercase tracking-wider font-mono text-[#F5F5F5] transition-colors cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Revise Document</span>
              </button>

              {/* Download Real PDF */}
              <button
                onClick={() => selectedQuote && handleDownloadPDF(selectedQuote)}
                disabled={pdfLoading}
                className="flex items-center gap-1.5 px-4 py-2 bg-neutral-900 border border-neutral-800 hover:border-[#D4AF37]/45 text-[#F5F5F5] hover:text-[#D4AF37] rounded-lg text-xs font-semibold uppercase tracking-wider font-mono transition-all cursor-pointer disabled:opacity-50"
              >
                {pdfLoading ? (
                  <span className="w-3.5 h-3.5 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Download PDF</span>
              </button>

              {/* Print PDF */}
              <button
                onClick={handleTriggerPrintPDF}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 border border-[#D4AF37]/30 text-[#D4AF37] rounded-lg text-xs font-semibold uppercase tracking-wider font-mono transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print PDF</span>
              </button>

              {/* Convert to Invoice Bridge - Disabled */}
              <div className="relative group">
                <button
                  disabled
                  title="Forward Quote to Finance Invoice Module (Disabled)"
                  className="flex items-center gap-1.5 px-4 py-2 bg-neutral-900/60 border border-neutral-800 text-neutral-600 rounded-lg text-xs font-semibold uppercase tracking-wider font-mono cursor-not-allowed"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Convert To Invoice</span>
                </button>
                <span className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-black border border-neutral-800 text-[9px] uppercase font-mono tracking-wide px-3 py-1.5 rounded-md hidden group-hover:block whitespace-nowrap z-50 text-neutral-400">
                  ⚠️ Core Billing Service Integration v2 Offline
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            
            {/* LEFT AREA: ACTUAL HIGH FORMAT PRINTER CANVAS */}
            <div 
              id="spica-quotation-print-container"
              className="lg:col-span-3 bg-[#111111] border border-neutral-900 p-8 sm:p-12 rounded-xl print:rounded-none print:border-none print:p-0 print:bg-white text-white print:text-black space-y-8 shadow-2xl relative"
            >
              
              {/* BRAND HEADER & COMPANY METRICS */}
              <div className="flex justify-between items-start border-b border-[#D4AF37]/20 print:border-[#D4AF37]/40 pb-6">
                <div>
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 bg-[#D4AF37] rounded flex items-center justify-center shrink-0 print:bg-black">
                      <div className="w-3.5 h-3.5 bg-black rotate-45 print:bg-white"></div>
                    </div>
                    <span className="font-extrabold text-xl tracking-tighter text-white print:text-black leading-none block">
                      SPICA <span className="text-[#D4AF37]">LIGHTING</span>
                    </span>
                  </div>
                  
                  <div className="text-[10px] text-[#8E8E8E] print:text-neutral-500 font-mono mt-3 leading-relaxed">
                    <p className="font-bold uppercase text-neutral-300 print:text-neutral-800">Spica Lighting Solutions Pvt. Ltd.</p>
                    <p>Plot 42, Phase-II, Electronic City,</p>
                    <p>Bangalore, Karnataka - 560100</p>
                    <p>contact@spicalighting.com • +91 80 4992 0012</p>
                  </div>
                </div>

                <div className="text-right">
                  <h2 className="text-lg font-mono font-bold text-[#D4AF37] uppercase tracking-wide">QUOTATION</h2>
                  <div className="text-xs font-mono text-[#8E8E8E] print:text-neutral-600 mt-2 space-y-1">
                    <p><span className="font-bold text-neutral-400 print:text-neutral-800">REF NO:</span> {selectedQuote.quote_number}</p>
                    <p><span className="font-bold text-neutral-400 print:text-neutral-800">DATE:</span> {selectedQuote.quotation_date}</p>
                    <p><span className="font-bold text-neutral-400 print:text-neutral-800">VALIDITY:</span> {selectedQuote.validity_period} Days</p>
                    <p><span className="font-bold text-neutral-400 print:text-neutral-800">VALID UNTIL:</span> {(() => {
                      const d = new Date(selectedQuote.quotation_date);
                      d.setDate(d.getDate() + (selectedQuote.validity_period || 30));
                      return d.toISOString().split("T")[0];
                    })()}</p>
                  </div>
                </div>
              </div>

              {/* CLIENT & PROJECT LOCATION DETAILS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-black/20 p-5 rounded-lg border border-neutral-900 print:bg-neutral-50 print:border-neutral-200">
                
                {/* Customer Info */}
                <div className="space-y-1">
                  <span className="text-[9px] uppercase tracking-wide text-[#8E8E8E] print:text-neutral-500 font-mono font-bold block">Quotation For:</span>
                  <p className="text-sm font-bold text-white print:text-black">{selectedQuote.customer_name}</p>
                  {selectedQuote.customer_phone && <p className="text-xs text-neutral-400 print:text-neutral-600 font-mono">{selectedQuote.customer_phone}</p>}
                  {selectedQuote.customer_email && <p className="text-xs text-neutral-400 print:text-neutral-600 font-mono underline">{selectedQuote.customer_email}</p>}
                </div>

                {/* Project Location Info */}
                <div className="space-y-1 font-sans">
                  <span className="text-[9px] uppercase tracking-wide text-[#8E8E8E] print:text-neutral-500 font-mono font-bold block">Project installation layout:</span>
                  <p className="text-sm font-bold text-[#D4AF37] print:text-neutral-800">{selectedQuote.project_name}</p>
                  {selectedQuote.site_address && <p className="text-xs text-neutral-400 print:text-neutral-600">{selectedQuote.site_address}</p>}
                  {selectedQuote.project_location && <p className="text-xs text-neutral-400 print:text-neutral-500 font-mono text-[10px] uppercase font-bold">{selectedQuote.project_location}</p>}
                </div>

              </div>

              {/* CORE LINE ITEMS LIST BY AREA-SEGMENTS */}
              <div className="space-y-6">
                
                {selectedQuote.areas?.map((area) => {
                  if (!area.items || area.items.length === 0) return null;
                  
                  return (
                    <div key={area.id} className="space-y-2">
                      
                      {/* Area Header */}
                      <div className="bg-neutral-900 border border-neutral-800 px-4 py-1.5 rounded flex justify-between items-center print:bg-neutral-100 print:border-neutral-300">
                        <span className="text-[10px] uppercase font-mono tracking-widest font-extrabold text-[#D4AF37] print:text-black">
                          Section Block: {area.name}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-neutral-400 print:text-neutral-700">
                          Total items: {area.items.length}
                        </span>
                      </div>

                      {/* Items Grid */}
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-neutral-900 print:border-neutral-300 text-[#8E8E8E] print:text-neutral-600 font-mono text-[9px] uppercase tracking-wider">
                            <th className="py-2 px-1">Visual</th>
                            <th className="py-2 px-1">SKU / Item Details</th>
                            <th className="py-2 px-1 text-center">Qty</th>
                            <th className="py-2 px-1 text-right">Standard Rate</th>
                            <th className="py-2 px-1 text-right">Quote Rate</th>
                            <th className="py-2 px-1 text-center font-mono">Disc</th>
                            <th className="py-2 px-1 text-right">Line value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-900/30 print:divide-neutral-200">
                          {area.items.map((item) => (
                            <tr key={item.id} className="align-middle">
                              {/* Product Thumbnail */}
                              <td className="py-2.5 px-1 shrink-0">
                                {item.image_url ? (
                                  <img 
                                    src={item.image_url} 
                                    alt={item.product_name}
                                    referrerPolicy="no-referrer"
                                    className="w-10 h-10 object-cover rounded border border-neutral-800 print:border-neutral-300 shrink-0"
                                  />
                                ) : (
                                  <div className="w-10 h-10 bg-neutral-900 print:bg-neutral-100 border border-neutral-800 print:border-neutral-300 rounded flex items-center justify-center font-bold text-[9px] text-[#8E8E8E]">SKU</div>
                                )}
                              </td>

                              {/* SKU Details */}
                              <td className="py-2.5 px-1 font-sans">
                                <div className="font-semibold text-neutral-200 print:text-neutral-900 text-xs">{item.product_name}</div>
                                <div className="text-[10px] text-[#8E8E8E] print:text-neutral-600 font-mono uppercase">
                                  {item.sku} • BRAND: {item.brand}
                                </div>
                                {item.notes && (
                                  <p className="text-[9px] text-zinc-500 italic font-mono mt-0.5">Remark: {item.notes}</p>
                                )}
                              </td>

                              {/* Quantity */}
                              <td className="py-2.5 px-1 text-center font-mono font-bold text-neutral-300 print:text-black">
                                {item.quantity}
                              </td>

                              {/* Standard Rate */}
                              <td className="py-2.5 px-1 text-right text-[#8E8E8E] print:text-neutral-600 font-mono">
                                ₹ {item.selling_price.toLocaleString()}
                              </td>

                              {/* Custom Quote Overriden Rate */}
                              <td className="py-2.5 px-1 text-right text-neutral-200 print:text-neutral-900 font-mono font-semibold">
                                ₹ {(item.custom_rate !== undefined ? item.custom_rate : item.selling_price).toLocaleString()}
                              </td>

                              {/* Discount */}
                              <td className="py-2.5 px-1 text-center font-mono text-neutral-400 print:text-neutral-700">
                                {item.discount_percent > 0 ? `${item.discount_percent}%` : "—"}
                              </td>

                              {/* Computed line value */}
                              <td className="py-2.5 px-1 text-right font-mono font-bold text-[#D4AF37] print:text-neutral-900">
                                ₹ {item.line_total.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      {/* Area Subtotal block */}
                      <div className="bg-neutral-900/30 border-t border-neutral-900/60 p-2 text-right text-[10px] font-mono uppercase tracking-wider text-[#8E8E8E] print:bg-zinc-50 print:border-neutral-200">
                        <span className="mr-2">Aggregate total for {area.name}:</span>
                        <span className="font-bold text-white print:text-black text-xs font-mono">
                          ₹ {area.items.reduce((sum, item) => sum + item.line_total, 0).toLocaleString()}
                        </span>
                      </div>

                    </div>
                  );
                })}

              </div>

              {/* AGGREGATES & TAXATION SUMMARY BREAKDOWN CHECKS */}
              <div className="pt-6 border-t border-neutral-900 print:border-neutral-300 flex justify-between items-start gap-4">
                <div className="text-[10px] text-[#8E8E8E] print:text-neutral-500 max-w-sm space-y-1">
                  <p className="font-bold uppercase text-neutral-300 print:text-neutral-800">Commercial terms & conditions:</p>
                  <p>1. Validity: This offer is valid for a strict period of {selectedQuote.validity_period || 30} days.</p>
                  <p>2. Shipping Logistics: Material dispatch is handled directly out of Spica Central Warehousing.</p>
                  <p>3. Taxes: Standard dynamic 18% Central and State Goods Services Tax is included in final total.</p>
                  <p>4. Subject to standard manufacturer warranty coverage limits.</p>
                </div>

                <div className="w-64 bg-black/20 p-4 border border-neutral-900 rounded-lg space-y-2 font-mono text-xs text-right print:bg-neutral-50 print:border-neutral-200 print:text-black">
                  <div className="flex justify-between border-b border-neutral-900/40 pb-1 text-[#8E8E8E] print:text-neutral-600">
                    <span>Taxable Subtotal:</span>
                    <span className="text-white print:text-black">₹ {(selectedQuote.subtotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between border-b border-neutral-900/40 pb-1 text-[#8E8E8E] print:text-neutral-600">
                    <span>GST (18% rules):</span>
                    <span className="text-white print:text-black">₹ {(selectedQuote.gst_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between pt-1 font-bold text-sm text-[#D4AF37] print:text-black">
                    <span>FINAL GRAND TOTAL:</span>
                    <span className="text-[13px] text-[#D4AF37] print:text-[#D4AF37]">₹ {(selectedQuote.grand_total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
              </div>

              {/* SIGNATURE SECTOR & FOOTER TRACES */}
              <div className="pt-12 flex justify-between items-end border-t border-dashed border-neutral-900 print:border-neutral-300">
                <div className="text-[9px] font-mono text-[#8E8E8E] print:text-neutral-500">
                  <p className="font-bold uppercase">Spica Billing Verification Node</p>
                  <p className="mt-0.5">Authorized creator: {selectedQuote.created_by_name || "Warehouse Server"}</p>
                  <p>System status: verified authentic</p>
                </div>

                <div className="text-center w-48">
                  <div className="h-12 border-b border-neutral-900 print:border-neutral-300"></div>
                  <span className="mt-1.5 block text-[10px] uppercase tracking-wider font-mono text-[#8E8E8E] print:text-neutral-700">Authorized Signatory</span>
                </div>
              </div>

              {/* Dynamic printable-only footer watermark */}
              <div className="hidden print:block text-center text-[9px] text-neutral-400 font-mono pt-4 border-t border-neutral-250">
                Printed via SPICA LIGHTING OS Terminal v2.0 • Unified Inventory Quotation System
              </div>

            </div>

            {/* RIGHT AREA: QUOTATION LOGGING METRIC TRAIL HISTORY & OPTIONS */}
            <div className="space-y-4 print:hidden">
              
              {/* Status control tray widget */}
              <div className="bg-[#111111] border border-neutral-900 p-5 rounded-xl shadow-lg space-y-3">
                <span className="text-[10px] uppercase font-mono tracking-widest font-bold text-[#D4AF37]">Update Proposal State</span>
                
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleUpdateStatus(selectedQuote, "Draft")}
                    className={`px-3 py-2 rounded text-[10px] uppercase font-mono font-bold border transition-colors cursor-pointer ${
                      selectedQuote.status === "Draft" 
                        ? "bg-zinc-800 border-zinc-500 text-zinc-100" 
                        : "bg-neutral-950 border-neutral-900 hover:border-zinc-700 text-neutral-500 hover:text-white"
                    }`}
                  >
                    Set Draft
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(selectedQuote, "Sent")}
                    className={`px-3 py-2 rounded text-[10px] uppercase font-mono font-bold border transition-colors cursor-pointer ${
                      selectedQuote.status === "Sent" 
                        ? "bg-blue-950/40 border-blue-500 text-blue-300" 
                        : "bg-neutral-950 border-neutral-900 hover:border-blue-700 text-neutral-500 hover:text-blue-300"
                    }`}
                  >
                    Set Sent
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(selectedQuote, "Approved")}
                    className={`px-3 py-2 rounded text-[10px] uppercase font-mono font-bold border transition-colors cursor-pointer ${
                      selectedQuote.status === "Approved" 
                        ? "bg-emerald-950/40 border-emerald-500 text-emerald-300" 
                        : "bg-neutral-950 border-neutral-900 hover:border-emerald-700 text-neutral-500 hover:text-emerald-350"
                    }`}
                  >
                    Set Approved
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(selectedQuote, "Rejected")}
                    className={`px-3 py-2 rounded text-[10px] uppercase font-mono font-bold border transition-colors cursor-pointer ${
                      selectedQuote.status === "Rejected" 
                        ? "bg-red-950/40 border-red-500 text-red-300" 
                        : "bg-neutral-950 border-neutral-900 hover:border-red-700 text-neutral-500 hover:text-red-350"
                    }`}
                  >
                    Set Reject
                  </button>
                </div>
              </div>

              {/* History track logs */}
              <div className="bg-[#111111] border border-neutral-900 p-5 rounded-xl shadow-lg space-y-4">
                <div className="flex justify-between items-center border-b border-neutral-900 pb-2">
                  <span className="text-[10px] uppercase font-mono tracking-widest font-bold text-[#D4AF37]">Quotation History Trail</span>
                  <span className="text-[9px] font-mono text-zinc-500 font-bold bg-[#0D0D0D] px-2 py-0.5 border border-neutral-850 rounded">Audited ({selectedQuote.history?.length || 0})</span>
                </div>

                <div className="space-y-3.5 max-h-[45vh] overflow-y-auto pr-1 scrollbar-thin">
                  {(!selectedQuote.history || selectedQuote.history.length === 0) ? (
                    <div className="py-6 text-center text-neutral-600 font-mono text-[10px]">No tracing entries compiled.</div>
                  ) : (
                    selectedQuote.history.map((h, i) => (
                      <div key={i} className="text-[11px] space-y-1 pl-3 border-l-2 border-[#D4AF37]/35 relative">
                        <span className="absolute left-[-5px] top-1.5 w-2 h-2 bg-[#D4AF37] rounded-full"></span>
                        <div className="flex justify-between font-mono text-[9px] text-[#8E8E8E]">
                          <span>{h.user_name}</span>
                          <span>{h.timestamp ? new Date(h.timestamp).toLocaleTimeString() : "Now"}</span>
                        </div>
                        <p className="font-semibold text-neutral-300 font-mono">{h.action}</p>
                        {h.notes && <p className="text-zinc-500 italic text-[10px]">{h.notes}</p>}
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>

          </div>

        </div>
      )}

      {/* Toast Alert Banner */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className={`fixed bottom-5 right-5 z-55 px-5 py-3.5 rounded-lg border shadow-2xl flex items-center gap-3 max-w-md ${
              toast.type === "success"
                ? "bg-emerald-950/95 text-emerald-300 border-emerald-500/30 shadow-emerald-950/30"
                : toast.type === "error"
                ? "bg-red-950/95 text-red-300 border-red-500/30 shadow-red-950/30"
                : "bg-neutral-900/95 text-[#D4AF37] border-[#D4AF37]/35 shadow-amber-950/20"
            }`}
          >
            {toast.type === "success" && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
            {toast.type === "error" && <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />}
            {toast.type === "info" && <Info className="w-4 h-4 text-[#D4AF37] shrink-0" />}
            <span className="text-xs font-semibold font-sans">{toast.message}</span>
            <button onClick={() => setToast(null)} className="ml-3 hover:text-white text-neutral-500 transition-colors cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating High-Fidelity Preview Modal */}
      <AnimatePresence>
        {showPreviewModal && previewModalQuote && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="bg-[#0D0D0D] border border-neutral-850 w-full max-w-4xl rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
            >
              {/* Modal Header Actions */}
              <div className="flex items-center justify-between border-b border-neutral-850 p-4 shrink-0 bg-neutral-950">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#D4AF37] animate-pulse"></div>
                  <h3 className="text-sm font-bold uppercase font-mono tracking-wider text-[#F5F5F5]">
                    Interactive Document Preview: {previewModalQuote.quote_number || "Draft Status"}
                  </h3>
                </div>
                
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleDownloadPDF(previewModalQuote)}
                    disabled={pdfLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 border border-neutral-800 hover:border-zinc-700 rounded-lg text-[10px] uppercase font-bold font-mono text-[#F5F5F5] cursor-pointer"
                  >
                    {pdfLoading ? (
                      <span className="w-3 h-3 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin"></span>
                    ) : (
                      <Download className="w-3 h-3 text-[#D4AF37]" />
                    )}
                    <span>Download PDF</span>
                  </button>

                  <button
                    onClick={() => {
                      window.print();
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-[#D4AF37] hover:bg-[#E5BE45] text-black rounded-lg text-[10px] uppercase font-bold font-mono cursor-pointer"
                  >
                    <Printer className="w-3 h-3" />
                    <span>Print PDF</span>
                  </button>

                  <button
                    onClick={() => {
                      setShowPreviewModal(false);
                      setPreviewModalQuote(null);
                    }}
                    className="flex items-center justify-center w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer"
                    title="Close preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Document container */}
              <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-[#181818] flex justify-center">
                <div 
                  id="spica-quotation-print-container"
                  className="w-full max-w-[700px] bg-white text-black p-8 sm:p-12 shadow-md rounded border border-neutral-200"
                  dangerouslySetInnerHTML={{ __html: generateQuotationHTML(previewModalQuote) }}
                />
              </div>

              {/* Modal Footer status */}
              <div className="bg-neutral-950 border-t border-neutral-850 px-6 py-3 shrink-0 flex justify-between items-center text-[10px] text-[#8E8E8E] font-mono uppercase">
                <span>Created By: {previewModalQuote.created_by_name || "Spica Assistant"}</span>
                <span>System Validation: Live Layout Passed</span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
