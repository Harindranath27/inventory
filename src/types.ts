export type UserRole = "admin" | "staff";

export interface UserProfile {
  id: string; // Firebase Auth UID
  name: string;
  email: string;
  role: UserRole;
  created_at: string; // ISO String
}

export interface Product {
  id: string;
  product_name: string;
  sku: string; // Unique, required
  category: string; // Required
  brand: string; // Required
  quantity: number; // Required, >= 0
  min_threshold: number; // Required, reorder level, >= 1
  purchase_price: number; // Required, >= 0
  selling_price: number; // Required, >= 0
  supplier_id?: string; // Optional foreign key linked to Suppliers
  image_url?: string; // Optional image storage path or CDN url
  notes?: string; // Optional notes
  last_movement_at?: string; // ISO String
  created_at: string; // ISO String
  updated_at: string; // ISO String
}

export interface Supplier {
  id: string;
  supplier_name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  last_delivery_at?: string; // ISO String, updated on restock
  created_at: string; // ISO String
}

export type MovementType = "add" | "remove" | "correction" | "import";

export interface StockMovement {
  id: string;
  product_id: string;
  product_name: string;
  sku: string;
  user_id: string;
  user_name: string;
  user_role?: UserRole;
  movement_type: MovementType;
  quantity: number; // Positive for adds, negative for removals
  previous_quantity: number;
  new_quantity: number;
  reason: string;
  created_at: string; // ISO String
}

export type NotificationType = "low_stock" | "dead_stock" | "out_of_stock";

export interface Notification {
  id: string;
  user_id?: string; // Optional target user, or empty for broadcast
  type: NotificationType;
  product_id: string;
  product_name: string;
  message: string;
  is_read: boolean;
  created_at: string; // ISO String
}

export interface Settings {
  id: string; // Matches userId
  user_id: string;
  currency: string; // Default: 'INR'
  timezone: string; // Default: 'Asia/Kolkata'
  theme: "dark" | "light"; // Default: 'dark'
}

export interface SystemSettings {
  default_low_stock_threshold: number;
  enable_low_stock_notifications: boolean;
  enable_out_of_stock_notifications: boolean;
  last_updated_by: string;
  updated_at: string;
}

export interface QuotationItem {
  id: string; // Unique inside this area run
  product_id: string;
  product_name: string;
  sku: string;
  brand: string;
  image_url?: string;
  category: string;
  quantity: number;
  purchase_price: number;
  selling_price: number;
  custom_rate?: number; // Custom override unit price
  discount_percent: number; // e.g., 10 for 10%
  notes?: string;
  line_total: number;
}

export interface QuotationArea {
  id: string;
  name: string;
  items: QuotationItem[];
}

export interface QuotationHistoryEntry {
  timestamp: string; // ISO string
  action: string;
  user_name: string;
  user_id: string;
  notes?: string;
}

export type QuotationStatus = "Draft" | "Sent" | "Approved" | "Rejected" | "Expired";

export interface ProjectQuotation {
  id: string;
  quote_number: string; // QT-2026-001, etc.
  project_name: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  site_address: string;
  project_location: string;
  brand_selection: "Wipro" | "Philips" | "Havells" | "Crompton" | "Other";
  quotation_date: string; // YYYY-MM-DD or standard
  validity_period: number; // in days, e.g. 30
  notes?: string;
  status: QuotationStatus;
  areas: QuotationArea[];
  total_purchase_price: number;
  total_selling_price: number;
  subtotal: number; // before GST, with custom rates/discounts applied
  gst_amount: number; // standard dynamic GST
  grand_total: number; // subtotal + gst
  created_by_id: string;
  created_by_name: string;
  created_at: string; // ISO String
  updated_at: string; // ISO String
  history: QuotationHistoryEntry[];
}
