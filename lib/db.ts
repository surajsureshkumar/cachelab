// In-memory database — simulates a real DB without needing external infrastructure.
// Live pricing and inventory drift every ~10 seconds to exercise freshness experiments.

export type Product = {
  id: string;
  name: string;
  description: string;
  category: string;
  basePrice: number;
};

export type LiveData = {
  id: string;
  price: number;
  inventory: number;
  lastUpdated: number;
};

export type UserProfile = {
  userId: string;
  displayName: string;
  plan: "free" | "pro" | "enterprise";
  purchaseCount: number;
};

export type AdminStats = {
  totalOrders: number;
  revenue: number;
  lastMutatedAt: number;
};

// ─── Static product catalog ───────────────────────────────────────────────────

export const PRODUCTS: Product[] = [
  { id: "1", name: "Wireless Headphones", description: "Premium noise-cancelling over-ear headphones", category: "Audio", basePrice: 299 },
  { id: "2", name: "Mechanical Keyboard", description: "Tactile switches with per-key RGB backlight", category: "Peripherals", basePrice: 149 },
  { id: "3", name: "USB-C Hub", description: "7-in-1 multiport adapter with 4K HDMI", category: "Accessories", basePrice: 59 },
  { id: "4", name: "Webcam 4K", description: "Ultra-wide 4K video with built-in mic", category: "Video", basePrice: 199 },
  { id: "5", name: "Monitor Arm", description: "Dual-arm desk mount, VESA compatible", category: "Accessories", basePrice: 89 },
  { id: "6", name: "Laptop Stand", description: "Adjustable aluminium laptop riser", category: "Accessories", basePrice: 49 },
];

// ─── Volatile live data (price + inventory) ───────────────────────────────────

const liveStore = new Map<string, LiveData>(
  PRODUCTS.map((p) => [
    p.id,
    {
      id: p.id,
      price: p.basePrice,
      inventory: Math.floor(Math.random() * 50) + 5,
      lastUpdated: Date.now(),
    },
  ])
);

export function getLiveRow(id: string): LiveData | undefined {
  const row = liveStore.get(id);
  if (!row) return undefined;

  // Drift price ±3% and inventory ±2 units every 10 seconds
  if (Date.now() - row.lastUpdated > 10_000) {
    const updated: LiveData = {
      id: row.id,
      price: Math.round(row.price * (0.97 + Math.random() * 0.06) * 100) / 100,
      inventory: Math.max(0, row.inventory + Math.floor(Math.random() * 5) - 2),
      lastUpdated: Date.now(),
    };
    liveStore.set(id, updated);
    return updated;
  }

  return row;
}

export function mutateLiveRow(id: string, patch: Partial<Pick<LiveData, "price" | "inventory">>) {
  const current = liveStore.get(id);
  if (!current) return;
  liveStore.set(id, { ...current, ...patch, lastUpdated: Date.now() });
}

// ─── User profiles (keyed by Clerk userId) ───────────────────────────────────

const userStore = new Map<string, UserProfile>();

export function getOrCreateUserProfile(userId: string, displayName: string): UserProfile {
  if (!userStore.has(userId)) {
    userStore.set(userId, {
      userId,
      displayName,
      plan: "free",
      purchaseCount: Math.floor(Math.random() * 20),
    });
  }
  return userStore.get(userId)!;
}

export function mutateUserProfile(userId: string, patch: Partial<Pick<UserProfile, "plan" | "purchaseCount">>) {
  const current = userStore.get(userId);
  if (!current) return;
  userStore.set(userId, { ...current, ...patch });
}

// ─── Admin stats ──────────────────────────────────────────────────────────────

const adminStats: AdminStats = {
  totalOrders: 1842,
  revenue: 287_450,
  lastMutatedAt: Date.now(),
};

export function getAdminStats(): AdminStats {
  return { ...adminStats };
}

export function mutateAdminStats(patch: Partial<Pick<AdminStats, "totalOrders" | "revenue">>) {
  Object.assign(adminStats, { ...patch, lastMutatedAt: Date.now() });
}
