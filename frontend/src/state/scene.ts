import { useSyncExternalStore } from "react";
import type { CardSpec } from "../three/bus";

/** The Top-K cards the podium should build. Changes once per search, so React state is fine here. */
let cards: CardSpec[] = [];
const listeners = new Set<() => void>();

export function setSceneCards(next: CardSpec[]) {
  cards = next;
  listeners.forEach((listener) => listener());
}

export function useSceneCards(): CardSpec[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => cards,
  );
}
