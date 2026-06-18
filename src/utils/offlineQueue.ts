import { doc, runTransaction, serverTimestamp } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { StockMovement, UserProfile } from "../types";

export interface QueuedAction {
  id: string;
  type: "add" | "remove";
  productId: string;
  quantity: number;
  reason: string;
  supplierId?: string;
  timestamp: number;
}

const QUEUE_KEY = "spica_offline_actions_queue";

export function getOfflineQueue(): QueuedAction[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (error) {
    console.error("Failed to read offline queue:", error);
    return [];
  }
}

export function saveOfflineQueue(queue: QueuedAction[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch (error) {
    console.error("Failed to save offline queue:", error);
  }
}

export function enqueueAction(action: Omit<QueuedAction, "id" | "timestamp">): void {
  const queue = getOfflineQueue();
  const fullAction: QueuedAction = {
    ...action,
    id: `offline_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
    timestamp: Date.now(),
  };
  queue.push(fullAction);
  saveOfflineQueue(queue);
}

export function clearOfflineQueue(): void {
  localStorage.removeItem(QUEUE_KEY);
}

export async function processOfflineQueue(
  user: UserProfile,
  onResolve: (action: QueuedAction, status: "success" | "conflict" | "error", message: string) => void
): Promise<void> {
  const queue = getOfflineQueue();
  if (queue.length === 0) return;

  const remaining: QueuedAction[] = [];

  for (const action of queue) {
    try {
      const productRef = doc(db, "products", action.productId);
      
      await runTransaction(db, async (transaction) => {
        const productSnapshot = await transaction.get(productRef);
        if (!productSnapshot.exists()) {
          throw new Error("Product no longer exists");
        }

        const productData = productSnapshot.data();
        const currentQty = productData.quantity || 0;
        let newQty = currentQty;

        if (action.type === "add") {
          newQty += action.quantity;
        } else if (action.type === "remove") {
          newQty -= action.quantity;
          if (newQty < 0) {
            throw new Error(`Conflict: Insufficient stock. Available: ${currentQty}`);
          }
        }

        // Apply product update
        transaction.update(productRef, {
          quantity: newQty,
          last_movement_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

        // Log movement
        const movementId = `mov_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const movementRef = doc(db, "stock_movements", movementId);
        
        const movementDoc: StockMovement = {
          id: movementId,
          product_id: action.productId,
          product_name: productData.product_name,
          sku: productData.sku,
          user_id: user.id,
          user_name: user.name,
          user_role: user.role,
          movement_type: action.type === "add" ? "add" : "remove",
          quantity: action.type === "add" ? action.quantity : -action.quantity,
          previous_quantity: currentQty,
          new_quantity: newQty,
          reason: action.reason || (action.type === "add" ? "Offline Stock Receipt" : "Offline Stock Dispatch"),
          created_at: new Date().toISOString(),
        };

        transaction.set(movementRef, movementDoc);

        // If supplier restock delivery, update supplier field
        if (action.type === "add" && action.supplierId) {
          const supplierRef = doc(db, "suppliers", action.supplierId);
          transaction.update(supplierRef, {
            last_delivery_at: new Date().toISOString(),
          });
        }

        // Check if alerts should be raised
        if (newQty <= (productData.min_threshold || 1) || newQty === 0) {
          const alertId = `notification_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
          const alertRef = doc(db, "notifications", alertId);
          const alertType = newQty === 0 ? "out_of_stock" : "low_stock";
          const alertMsg = newQty === 0 
            ? `Product ${productData.product_name} (${productData.sku}) is now OUT OF STOCK.`
            : `Product ${productData.product_name} (${productData.sku}) has reached low stock threshold (${newQty}/${productData.min_threshold}).`;
          
          transaction.set(alertRef, {
            id: alertId,
            type: alertType,
            product_id: action.productId,
            product_name: productData.product_name,
            message: alertMsg,
            is_read: false,
            created_at: new Date().toISOString(),
          });
        }
      });

      onResolve(action, "success", `Successfully synchronized stock for product ID: ${action.productId}`);
    } catch (error: any) {
      console.error("Failed to sync offline item:", error);
      if (error?.message?.includes("Conflict") || error?.message?.includes("exists")) {
        onResolve(action, "conflict", error.message);
      } else {
        onResolve(action, "error", `Sync failed for product ID: ${action.productId}. Adding back to queue.`);
        remaining.push(action);
      }
    }
  }

  saveOfflineQueue(remaining);
}
