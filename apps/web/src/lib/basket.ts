'use client';

import { useCallback, useEffect, useState } from 'react';

export interface BasketLine {
  productId: string;
  quantity: number;
}

export interface Basket {
  date: string;
  slotId: string;
  lines: BasketLine[];
}

const EMPTY: Basket = { date: '', slotId: '', lines: [] };

function eventName(key: string): string {
  return `basket:${key}`;
}

function parse(raw: string | null): Basket {
  if (!raw) {
    return EMPTY;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<Basket>;
    return {
      date: parsed.date ?? '',
      slotId: parsed.slotId ?? '',
      lines: Array.isArray(parsed.lines) ? parsed.lines : [],
    };
  } catch {
    return EMPTY;
  }
}

export function useBasket(slug: string) {
  const storageKey = `basket:${slug}`;
  const [basket, setBasket] = useState<Basket>(EMPTY);
  const [loaded, setLoaded] = useState(false);

  const read = useCallback(() => {
    setBasket(parse(window.localStorage.getItem(storageKey)));
  }, [storageKey]);

  useEffect(() => {
    read();
    setLoaded(true);
    const handler = () => read();
    window.addEventListener('storage', handler);
    window.addEventListener(eventName(storageKey), handler);
    return () => {
      window.removeEventListener('storage', handler);
      window.removeEventListener(eventName(storageKey), handler);
    };
  }, [read, storageKey]);

  const persist = (next: Basket) => {
    setBasket(next);
    window.localStorage.setItem(storageKey, JSON.stringify(next));
    window.dispatchEvent(new Event(eventName(storageKey)));
  };

  const current = () => parse(window.localStorage.getItem(storageKey));

  const setDateSlot = (date: string, slotId: string): boolean => {
    const existing = current();
    if (existing.lines.length > 0 && (existing.date !== date || existing.slotId !== slotId)) {
      const confirmed = window.confirm('Změna dne nebo výdejního okna vyprázdní košík. Pokračovat?');
      if (!confirmed) {
        return false;
      }
      persist({ date, slotId, lines: [] });
      return true;
    }
    persist({
      date,
      slotId,
      lines: existing.date === date && existing.slotId === slotId ? existing.lines : [],
    });
    return true;
  };

  const setQuantity = (productId: string, quantity: number) => {
    const existing = current();
    const lines = existing.lines.filter((line) => line.productId !== productId);
    if (quantity > 0) {
      lines.push({ productId, quantity });
    }
    persist({ ...existing, lines });
  };

  const clear = () => {
    persist(EMPTY);
  };

  const count = basket.lines.reduce((sum, line) => sum + line.quantity, 0);

  return { basket, loaded, setDateSlot, setQuantity, clear, count };
}
