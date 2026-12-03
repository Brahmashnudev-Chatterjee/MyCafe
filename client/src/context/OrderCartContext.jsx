import { createContext, useContext, useEffect, useMemo, useState } from "react";

const OrderCartContext = createContext(null);

export function OrderCartProvider({ children }) {
  const [cart, setCart] = useState([]);

  // A table order is deliberately a page-session draft: it must follow the
  // customer between Menu and Cart, but it must never reappear on a refresh,
  // a later visit, or after another customer signs in on the same browser.
  useEffect(() => {
    for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = sessionStorage.key(index);
      if (key?.startsWith("cafe-rasa.table-cart.")) sessionStorage.removeItem(key);
    }
    setCart([]);
  }, []);

  function addItem(itemType, item) {
    setCart((current) => {
      const itemKey = `${itemType}:${item._id}`;
      const found = current.find((entry) => `${entry.itemType}:${entry.refId}` === itemKey);
      if (found) return current.map((entry) => `${entry.itemType}:${entry.refId}` === itemKey ? { ...entry, qty: entry.qty + 1 } : entry);
      return [...current, {
        itemType,
        refId: item._id,
        name: item.name || item.title,
        qty: 1,
        price: Number(item.price) || 0,
        taxRate: Number(item.taxRate) || 0,
        rewardPoints: Number(item.rewardPoints) || 0
      }];
    });
  }

  function setQuantity(itemType, refId, nextQuantity) {
    const quantity = Number.isFinite(Number(nextQuantity)) ? Math.floor(Number(nextQuantity)) : 0;
    setCart((current) => current.flatMap((entry) => {
      if (entry.itemType !== itemType || entry.refId !== refId) return [entry];
      return quantity > 0 ? [{ ...entry, qty: quantity }] : [];
    }));
  }

  function increment(itemType, refId) {
    setCart((current) => current.map((entry) => (
      entry.itemType === itemType && entry.refId === refId ? { ...entry, qty: entry.qty + 1 } : entry
    )));
  }

  function decrement(itemType, refId) {
    setCart((current) => current.flatMap((entry) => {
      if (entry.itemType !== itemType || entry.refId !== refId) return [entry];
      const quantity = Math.max(0, entry.qty - 1);
      return quantity ? [{ ...entry, qty: quantity }] : [];
    }));
  }

  const value = useMemo(() => ({
    cart,
    addItem,
    increment,
    decrement,
    setQuantity,
    clearCart: () => setCart([]),
    quantityFor: (itemType, refId) => cart.find((entry) => entry.itemType === itemType && entry.refId === refId)?.qty || 0,
    itemCount: cart.reduce((count, item) => count + item.qty, 0)
  }), [cart]);

  return <OrderCartContext.Provider value={value}>{children}</OrderCartContext.Provider>;
}

export function useOrderCart() {
  const value = useContext(OrderCartContext);
  if (!value) throw new Error("useOrderCart must be used within OrderCartProvider");
  return value;
}
