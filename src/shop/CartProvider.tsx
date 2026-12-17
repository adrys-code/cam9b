import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from '@/auth/AuthProvider';

import { addToCart, listCart, removeFromCart, setCartQuantity, type CartItem, type CartLine } from './api';

type CartState = {
  /** The signed-in user's cart (null while loading or signed out). */
  lines: CartLine[] | null;
  /** Units in the cart (the header badge). */
  count: number;
  totalCents: number;
  drawerOpen: boolean;
  /** "✓ Polar CAM 9B afegit al carret" right after adding, shown on top of the drawer. */
  added: string | null;
  openDrawer: () => void;
  closeDrawer: () => void;
  /**
   * Adds and opens the drawer with the «added» note; `{ drawer: false }` only adds (the Botiga's
   * pages show «La teva comanda» themselves). Throws on failure.
   */
  add: (item: CartItem, addedNote: string, opts?: { drawer?: boolean }) => Promise<void>;
  setQuantity: (item: CartItem, quantity: number) => Promise<void>;
  remove: (item: CartItem) => Promise<void>;
  reload: () => Promise<void>;
};

const CartContext = createContext<CartState | null>(null);

const NOOP_CART: CartState = {
  lines: null,
  count: 0,
  totalCents: 0,
  drawerOpen: false,
  added: null,
  openDrawer: () => undefined,
  closeDrawer: () => undefined,
  add: async () => undefined,
  setQuantity: async () => undefined,
  remove: async () => undefined,
  reload: async () => undefined,
};

/** The cart (only for signed-in users: visitors cannot buy) and the side drawer's state. */
export function CartProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user?.id ?? null;
  const [loaded, setLoaded] = useState<{ userId: string; lines: CartLine[] } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [added, setAdded] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!userId) return;
    try {
      const lines = await listCart();
      setLoaded({ userId, lines });
    } catch {
      // Keep what we had: the badge is a convenience.
    }
  }, [userId]);

  // First load for each signed-in user (later changes go through reload()).
  useEffect(() => {
    if (!userId) return;
    let active = true;
    listCart().then(
      (lines) => active && setLoaded({ userId, lines }),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [userId]);

  const lines = userId && loaded?.userId === userId ? loaded.lines : null;

  const value = useMemo<CartState>(() => {
    const count = (lines ?? []).reduce((s, l) => s + l.quantity, 0);
    const totalCents = (lines ?? []).reduce((s, l) => s + (l.product?.active ? l.product.priceCents * l.quantity : 0), 0);
    return {
      lines,
      count,
      totalCents,
      drawerOpen: drawerOpen && !!userId,
      added,
      openDrawer: () => {
        setAdded(null);
        setDrawerOpen(true);
      },
      closeDrawer: () => setDrawerOpen(false),
      add: async (item, note, opts) => {
        await addToCart(item);
        await reload();
        if (opts?.drawer === false) return;
        setAdded(note);
        setDrawerOpen(true);
      },
      setQuantity: async (item, quantity) => {
        await setCartQuantity(item, quantity);
        await reload();
      },
      remove: async (item) => {
        await removeFromCart(item);
        await reload();
      },
      reload,
    };
  }, [lines, drawerOpen, added, userId, reload]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

/** The cart; outside a CartProvider (tests, isolated screens) an empty one that does nothing. */
export function useCart(): CartState {
  return useContext(CartContext) ?? NOOP_CART;
}
