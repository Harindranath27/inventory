import React, { useState, useRef } from "react";
import { collection, query, where, getDocs, doc, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { Product, Supplier, StockMovement, UserProfile } from "../types";
import { 
  Upload, 
  Trash2, 
  Database,
  CheckCircle2, 
  XSquare, 
  AlertTriangle, 
  Info, 
  ShieldAlert,
  Loader2,
  RefreshCw,
  FileSpreadsheet
} from "lucide-react";

interface ImportProps {
  user: UserProfile | null;
  suppliers: Supplier[];
  onSuccess: () => void;
}

interface ParsedRow {
  index: number;
  data: {
    product_name: string;
    sku: string;
    category: string;
    brand: string;
    quantity: number;
    min_threshold: number;
    purchase_price: number;
    selling_price: number;
    supplier_id: string;
    notes: string;
  };
  errors: string[];
  status: "pending" | "valid" | "invalid";
}

export default function Import({ user, suppliers, onSuccess }: ParsedRow | any) {
  const isAdmin = user?.role === "admin";
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [importSummary, setImportSummary] = useState("");
  const [errorBanner, setErrorBanner] = useState("");
  const [importCompleted, setImportCompleted] = useState(false);

  // Parse CSV text dynamically
  const parseCSV = (text: string): string[][] => {
    const lines = text.split(/\r?\n/);
    return lines
      .map((line) => {
        // Simple regex split with quotes safety
        const matches = line.match(/(?:[^\s",]|\b)+|"(?:[^"]|"")*"/g);
        if (!matches) return [];
        return matches.map((val) => val.replace(/^"|"$/g, "").replace(/""/g, '"').trim());
      })
      .filter((arr) => arr.length > 0 && arr.some((val) => val !== ""));
  };

  // Perform core sanitization validations
  const processCSVContent = async (rawText: string) => {
    setLoading(true);
    setImportCompleted(false);
    setErrorBanner("");
    
    try {
      const csvData = parseCSV(rawText);
      if (csvData.length < 2) {
        setErrorBanner("The uploaded file does not contain a populated database row or a header template.");
        setLoading(false);
        return;
      }

      // Check header coordinates
      const headers = csvData[0].map((h) => h.toLowerCase());
      const nameIdx = headers.indexOf("name");
      const skuIdx = headers.indexOf("sku");
      const catIdx = headers.indexOf("category");
      const brandIdx = headers.indexOf("brand");
      const qtyIdx = headers.indexOf("quantity");
      const thresholdIdx = headers.indexOf("threshold");
      const purchaseIdx = headers.indexOf("purchase_price");
      const sellingIdx = headers.indexOf("selling_price");
      const supIdx = headers.indexOf("supplier_id");
      const notesIdx = headers.indexOf("notes");

      // Validate header minimum parameters (Name & SKU & Brand & Category)
      if (nameIdx === -1 || skuIdx === -1 || catIdx === -1 || brandIdx === -1) {
        setErrorBanner("CSV header mapping issue. Ensure columns: Name, SKU, Category, Brand exist.");
        setLoading(false);
        return;
      }

      const rowsToProcess = csvData.slice(1);
      const tempRows: ParsedRow[] = [];
      const duplicateSKUTrackerInCSV = new Set<string>();

      // Read current Firestore product documents cache to verify duplicates globally
      const productsRef = collection(db, "products");
      const liveSnapshot = await getDocs(productsRef);
      const activeLiveSKUs = new Set(liveSnapshot.docs.map((d) => d.data().sku?.toUpperCase()));

      for (let i = 0; i < rowsToProcess.length; i++) {
        const rawRow = rowsToProcess[i];
        
        // Pad array if line is shorter
        const nameVal = rawRow[nameIdx] || "";
        const skuVal = (rawRow[skuIdx] || "").toUpperCase().trim();
        const catVal = rawRow[catIdx] || "Pendant Lights";
        const brandVal = rawRow[brandIdx] || "";
        const qtyVal = parseInt(rawRow[qtyIdx]) || 0;
        const thresholdVal = parseInt(rawRow[thresholdIdx]) || 5;
        const purchaseVal = parseFloat(rawRow[purchaseIdx]) || 0;
        const sellingVal = parseFloat(rawRow[sellingIdx]) || 0;
        const supVal = rawRow[supIdx] || "";
        const notesVal = rawRow[notesIdx] || "";

        const rowErrors: string[] = [];

        // Rules check
        if (!nameVal) rowErrors.push("Product Name is vacant.");
        if (!skuVal) rowErrors.push("Product SKU key is vacant.");
        if (!brandVal) rowErrors.push("Brand designator is vacant.");
        
        // SKU Duplicate checking inside the uploaded CSV itself
        if (skuVal) {
          if (duplicateSKUTrackerInCSV.has(skuVal)) {
            rowErrors.push(`Duplicate SKU identifier detected multiple times within CSV.`);
          } else {
            duplicateSKUTrackerInCSV.add(skuVal);
          }

          // SKU Duplicate checking against master Cloud Firestore document index
          if (activeLiveSKUs.has(skuVal)) {
            rowErrors.push(`Conflict: SKU already exists inside live Spica Cloud database.`);
          }
        }

        if (isNaN(qtyVal) || qtyVal < 0) rowErrors.push("Physical quantity cannot be negative.");
        if (isNaN(thresholdVal) || thresholdVal < 1) rowErrors.push("Warning threshold must be >= 1.");
        if (isNaN(purchaseVal) || purchaseVal < 0) rowErrors.push("Purchase price cannot be negative.");
        if (isNaN(sellingVal) || sellingVal < 0) rowErrors.push("Selling price cannot be negative.");
        if (sellingVal > 0 && purchaseVal > sellingVal) {
          rowErrors.push("Notice: Retail is marked below unit Cost.");
        }

        tempRows.push({
          index: i + 2, // Line offset for excel reference
          data: {
            product_name: nameVal,
            sku: skuVal,
            category: catVal,
            brand: brandVal,
            quantity: qtyVal,
            min_threshold: thresholdVal,
            purchase_price: purchaseVal,
            selling_price: sellingVal,
            supplier_id: supVal,
            notes: notesVal
          },
          errors: rowErrors,
          status: rowErrors.length === 0 ? "valid" : "invalid"
        });
      }

      setParsedRows(tempRows);
    } catch (err) {
      console.error("Row parsing exception:", err);
      setErrorBanner("Exception while processing CSV contents. Please examine encoding.");
    } finally {
      setLoading(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          processCSVContent(event.target.result as string);
        }
      };
      reader.readAsText(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          processCSVContent(event.target.result as string);
        }
      };
      reader.readAsText(file);
    }
  };

  // Mass save only VALID documents straight to Firestore, with corresponding logs
  const handleUploadValidRowsOnly = async () => {
    const validRows = parsedRows.filter((r) => r.status === "valid");
    if (validRows.length === 0) return;

    setLoading(true);
    try {
      let writtenCount = 0;
      for (const row of validRows) {
        const prodId = `prod_csv_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        
        // Write Product document
        const pRef = doc(db, "products", prodId);
        const payload: Product = {
          id: prodId,
          product_name: row.data.product_name,
          sku: row.data.sku,
          category: row.data.category,
          brand: row.data.brand,
          quantity: row.data.quantity,
          min_threshold: row.data.min_threshold,
          purchase_price: row.data.purchase_price,
          selling_price: row.data.selling_price,
          supplier_id: row.data.supplier_id || null,
          notes: row.data.notes || null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        await setDoc(pRef, payload);

        // Write Movement audit log document
        const movId = `mov_csv_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        const mDoc: StockMovement = {
          id: movId,
          product_id: prodId,
          product_name: row.data.product_name,
          sku: row.data.sku,
          user_id: user?.id || "unknown",
          user_name: user?.name || "Bulk Importer",
          user_role: user?.role,
          movement_type: "import",
          quantity: row.data.quantity,
          previous_quantity: 0,
          new_quantity: row.data.quantity,
          reason: "Bulk CSV Importer Load",
          created_at: new Date().toISOString()
        };
        await setDoc(doc(db, "stock_movements", movId), mDoc);

        writtenCount++;
      }

      setImportSummary(`Successfully catalogued ${writtenCount} lighting fixtures.`);
      setParsedRows([]);
      setImportCompleted(true);
      onSuccess();
    } catch (err: any) {
      console.error("Csv mass save error:", err);
      setErrorBanner("Failed during database injection transaction.");
    } finally {
      setLoading(false);
    }
  };

  const handleDiscard = () => {
    setParsedRows([]);
    setImportSummary("");
    setErrorBanner("");
    setImportCompleted(false);
  };

  // Staff restriction block
  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto py-16 text-center select-none font-sans mt-8">
        <div className="bg-[#121212] border border-red-500/25 rounded-xl p-8 shadow-md">
          <ShieldAlert className="w-12 h-12 text-red-500 mx-auto mb-4 stroke-[1.5]" />
          <h3 className="text-base font-bold text-white uppercase tracking-wider mb-2">Access Blocked</h3>
          <p className="text-xs text-[#8E8E8E] leading-relaxed">
            Bulk CSV database imports, table mapping, and direct mass records uploads represent high-risk operations reserved exclusively for Spica Lighting System Administrators.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-white font-sans pb-12">
      
      {/* Header action panel */}
      <div className="bg-[#131313] p-6 rounded-xl border border-zinc-900 shadow select-none flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold text-white font-sans flex items-center gap-2">
            <Database className="w-5.5 h-5.5 text-[#D4AF37]" /> Bulk CSV Importer Dashboard
          </h1>
          <p className="text-xs text-[#8E8E8E] font-mono mt-0.5">
            Ingest lighting fixtures mass rows securely after comprehensive client validations.
          </p>
        </div>
        
        <a 
          href="data:text/csv;charset=utf-8,name,sku,category,brand,quantity,threshold,purchase_price,selling_price,supplier_id,notes%0D%0ASpica%20Pendant%2CST-PD-01%2CPendant%20Lights%2CSpica%2C50%2C5%2C1200%2C2400%2C%2CHigh%20lux%20fitting" 
          download="Spica_Inventory_Template.csv"
          className="text-[10px] uppercase font-mono font-bold text-[#D4AF37] hover:underline"
        >
          Download standard template.csv
        </a>
      </div>

      {errorBanner && (
        <div className="bg-red-950/45 border border-red-500/50 rounded-xl p-4 flex items-start gap-3 text-sm text-red-200 select-none">
          <AlertTriangle className="w-5 h-5 text-red-500 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}

      {importSummary && (
        <div className="bg-emerald-950/40 border border-emerald-500/35 rounded-xl p-4 flex items-start gap-3 text-sm text-emerald-300 select-none">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{importSummary}</span>
        </div>
      )}

      {/* Primary drag selector block */}
      {parsedRows.length === 0 && !loading && (
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-16 text-center transition-all cursor-pointer select-none ${
            dragActive
              ? "border-[#D4AF37] bg-[#D4AF37]/5"
              : "border-zinc-800 hover:border-zinc-700 bg-[#121212]"
          }`}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={handleFileSelect}
          />
          <Upload className="w-12 h-12 text-zinc-650 mx-auto mb-4 stroke-[1.2]" />
          <h3 className="text-sm font-semibold text-white">Upload Catalog spreadsheet file</h3>
          <p className="text-[11px] text-zinc-500 mt-2 max-w-sm mx-auto leading-normal">
            Drag and drop your spreadsheet file here, or click to browse files. Accepts standard delimited comma format sheets (.csv).
          </p>
        </div>
      )}

      {/* Loading wheel Indicator */}
      {loading && (
        <div className="py-24 text-center bg-[#121212] rounded-xl border border-zinc-910 flex flex-col items-center justify-center space-y-3 select-none">
          <Loader2 className="w-8 h-8 text-[#D4AF37] animate-spin" />
          <p className="text-xs text-[#8E8E8E] font-mono">Resolving records integrity metrics on Spica databases...</p>
        </div>
      )}

      {/* Verification / Sanity Control Panel */}
      {parsedRows.length > 0 && !loading && (
        <div className="space-y-6">
          <div className="bg-[#121212] border border-zinc-900 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 select-none">
            <div className="text-xs font-mono text-[#8E8E8E]">
              Processed: <strong className="text-white">{parsedRows.length} total rows</strong> • 
              Approved: <strong className="text-emerald-400">{parsedRows.filter(r => r.status === "valid").length} valid</strong> • 
              Faulty: <strong className="text-red-400">{parsedRows.filter(r => r.status === "invalid").length} rows blocked</strong>
            </div>

            <div className="flex gap-2 select-none">
              <button
                onClick={handleDiscard}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-805 border border-zinc-805 rounded-lg text-xs font-bold text-[#8E8E8E] transition-all"
              >
                Discard sheet
              </button>

              <button
                onClick={handleUploadValidRowsOnly}
                disabled={parsedRows.filter(r => r.status === "valid").length === 0}
                className="px-4 py-2 bg-[#D4AF37] hover:bg-yellow-500 disabled:opacity-40 text-black font-bold text-xs rounded-lg transition-all flex items-center space-x-1 shadow-[0_0_15px_rgba(212,175,55,0.1)]"
              >
                <CheckCircle2 className="w-4 h-4 text-black" />
                <span>Inject Approved Valid Rows</span>
              </button>
            </div>
          </div>

          {/* Validation report console ledger */}
          <div className="bg-[#121212] border border-zinc-900 rounded-xl overflow-hidden shadow">
            <div className="px-5 py-4 border-b border-zinc-900 bg-[#161616] text-xs font-bold uppercase tracking-wider font-mono text-[#8E8E8E] select-none flex items-center gap-2">
              <FileSpreadsheet className="w-4.5 h-4.5 text-[#D4AF37]" /> Interactive Sanitization Report log
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#1B1B1B] text-zinc-400 font-mono uppercase tracking-wider border-b border-zinc-800 select-none">
                    <th className="p-4 font-semibold text-[10px] text-center">Row</th>
                    <th className="p-4 font-semibold text-[10px]">Fixture Name</th>
                    <th className="p-4 font-semibold text-[10px]">SKU</th>
                    <th className="p-4 font-semibold text-[10px]">Brand</th>
                    <th className="p-4 font-semibold text-[10px] text-center">Quantity</th>
                    <th className="p-4 font-semibold text-[10px] text-right">Cost Price</th>
                    <th className="p-4 font-semibold text-[10px]">Verifications</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-900 font-mono text-xs">
                  {parsedRows.map((row) => {
                    const isValid = row.status === "valid";
                    return (
                      <tr 
                        key={row.index}
                        className={`hover:bg-[#151515] transition-all border-b border-zinc-901 ${isValid ? "bg-emerald-950/5" : "bg-red-950/5"}`}
                      >
                        <td className="p-4 text-center text-[#8E8E8E] font-bold">{row.index}</td>
                        <td className="p-4 font-sans font-semibold text-white">{row.data.product_name || <span className="text-red-500 font-bold">MISSING</span>}</td>
                        <td className="p-4 font-bold text-white">{row.data.sku || <span className="text-red-500 font-bold">MISSING</span>}</td>
                        <td className="p-4 text-zinc-400">{row.data.brand || "—"}</td>
                        <td className="p-4 text-center font-bold text-white">{row.data.quantity}</td>
                        <td className="p-4 text-right text-zinc-350">{row.data.purchase_price}</td>
                        
                        {/* Status logs */}
                        <td className="p-4">
                          {isValid ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950/20 text-emerald-400 border border-emerald-500/20">
                              Passed verification
                            </span>
                          ) : (
                            <div className="space-y-1">
                              {row.errors.map((err, errIdx) => (
                                <div key={errIdx} className="text-red-400 text-[10px] flex items-center space-x-1 leading-normal font-sans font-semibold">
                                  <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                                  <span>{err}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
