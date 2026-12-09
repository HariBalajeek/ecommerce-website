import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import type { ShopConfig, ShopProduct } from "@ecommerce/types";
import { shop } from "./client";

export interface CartLine {
  sku: string;
  name: string;
  slug: string;
  variant: string;
  image: string | null;
  price: number;
  quantity: number;
}
interface ShopContext {
  config: ShopConfig | undefined;
  cart: CartLine[];
  wish: ShopProduct[];
  comparison: ShopProduct[];
  recent: ShopProduct[];
  quantity: (sku: string, quantity: number) => void;
  add: (item: CartLine) => void;
  clear: () => void;
  toggleWish: (product: ShopProduct) => void;
  toggleCompare: (product: ShopProduct) => void;
  viewed: (product: ShopProduct) => void;
}
const context = createContext<ShopContext | null>(null);

function useStored<T>(key: string, fallback: T) {
  const [value, update] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(`commerce.shop.v1.${key}`);
      const parsed: unknown = raw ? JSON.parse(raw) : fallback;
      return Array.isArray(parsed) ? (parsed as T) : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(`commerce.shop.v1.${key}`, JSON.stringify(value));
    } catch {
      /* Keep shopping state in memory. */
    }
  }, [key, value]);
  return [value, update] as const;
}

export function useShopConfig() {
  return useQuery({
    queryKey: ["shop-config"],
    queryFn: ({ signal }) => shop<ShopConfig>("/config", { signal }),
    staleTime: 20_000,
    retry: 1,
  });
}
function toggle(items: ShopProduct[], product: ShopProduct, maximum: number) {
  return items.some((item) => item.id === product.id)
    ? items.filter((item) => item.id !== product.id)
    : [product, ...items].slice(0, maximum);
}
export function ShopProvider({ children }: { children: ReactNode }) {
  const config = useShopConfig();
  const [cart, setCart] = useStored<CartLine[]>("cart", []);
  const [wish, setWish] = useStored<ShopProduct[]>("wish", []);
  const [comparison, setComparison] = useStored<ShopProduct[]>("compare", []);
  const [recent, setRecent] = useStored<ShopProduct[]>("recent", []);
  return (
    <context.Provider
      value={{
        config: config.data,
        cart,
        wish,
        comparison,
        recent,
        quantity: (sku, quantity) =>
          setCart((current) =>
            current.flatMap((item) =>
              item.sku !== sku
                ? [item]
                : quantity > 0
                  ? [{ ...item, quantity: Math.min(quantity, 100) }]
                  : [],
            ),
          ),
        add: (item) =>
          setCart((current) =>
            current.some((line) => line.sku === item.sku)
              ? current.map((line) =>
                  line.sku === item.sku
                    ? {
                        ...line,
                        quantity: Math.min(100, line.quantity + item.quantity),
                      }
                    : line,
                )
              : [...current, item].slice(0, 40),
          ),
        clear: () => setCart([]),
        toggleWish: (item) => setWish((current) => toggle(current, item, 50)),
        toggleCompare: (item) =>
          setComparison((current) => toggle(current, item, 4)),
        viewed: (item) =>
          setRecent((current) =>
            current[0]?.id === item.id
              ? current
              : [
                  item,
                  ...current.filter((product) => product.id !== item.id),
                ].slice(0, 8),
          ),
      }}
    >
      {children}
    </context.Provider>
  );
}
export function useShop() {
  const value = useContext(context);
  if (!value) throw new Error("ShopProvider is required.");
  return value;
}
