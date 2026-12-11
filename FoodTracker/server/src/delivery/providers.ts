import { randomUUID } from "node:crypto";
import type { PantryItem, ShoppingItem } from "../types.js";

export interface OrderLine {
  ingredientId: string;
  packs: number;
  packSize: number;
  unit: string;
}

export interface Order {
  id: string;
  providerId: string;
  status: "warenkorb" | "bestellt" | "geliefert";
  lines: OrderLine[];
  /** Link, unter dem Nutzer:innen den Warenkorb beim Anbieter prüfen und bezahlen. */
  checkoutUrl: string | null;
  createdAt: string;
}

/**
 * Schnittstelle für Lieferdienste. Echte Anbieter (z. B. REWE, Knuspr, Picnic, Flink in
 * Deutschland, BILLA/gurkerl.at in Österreich, Migros/Coop in der Schweiz)
 * bieten keine offenen Bestell-APIs; eine Anbindung braucht einen Partnervertrag.
 * Jeder Anbieter wird als eigene Implementierung dieses Interfaces ergänzt.
 */
export interface DeliveryProvider {
  id: string;
  name: string;
  description: string;
  createCart(lines: OrderLine[]): Promise<Order>;
  getOrder(orderId: string): Promise<Order | undefined>;
}

/** Demo-Anbieter: simuliert Warenkorb, Bestellung und Lieferung im Speicher. */
export class DemoProvider implements DeliveryProvider {
  id = "demo";
  name = "Demo-Lieferdienst";
  description = "Simuliert Bestellung und Lieferung – zum Ausprobieren ohne echten Anbieter.";
  private orders = new Map<string, Order>();

  async createCart(lines: OrderLine[]): Promise<Order> {
    const order: Order = {
      id: randomUUID(),
      providerId: this.id,
      status: "bestellt",
      lines,
      checkoutUrl: null,
      createdAt: new Date().toISOString(),
    };
    this.orders.set(order.id, order);
    return order;
  }

  async getOrder(orderId: string): Promise<Order | undefined> {
    const order = this.orders.get(orderId);
    // Die Demo liefert sofort beim ersten Statusabruf.
    if (order?.status === "bestellt") order.status = "geliefert";
    return order;
  }
}

/**
 * Lieferdienste, die der Server anbietet. Einen echten gibt es noch nicht, und „Liefern lassen“ erscheint in der App nur
 * mit einem Anbieter (Benjamins Antwort 5 vom 10.12.2026, Backlog V0.1 Teil 3) – deshalb ohne Einstellung keiner. Den
 * Demo-Anbieter, der Bestellung und Lieferung nur simuliert, gibt es zum Testen mit DELIVERY_DEMO=1.
 */
export function deliveryProvidersFromEnv(env: NodeJS.ProcessEnv = process.env): DeliveryProvider[] {
  return env.DELIVERY_DEMO?.trim() === "1" ? [new DemoProvider()] : [];
}

export function linesFromShoppingList(items: ShoppingItem[]): OrderLine[] {
  return items
    .filter((i) => i.packs > 0)
    .map((i) => ({ ingredientId: i.ingredientId, packs: i.packs, packSize: i.packSize, unit: i.unit }));
}

/** Gelieferte Ware landet automatisch im Vorrat – so wird der Einkauf mitgetrackt. */
export function pantryFromOrder(order: Order): PantryItem[] {
  return order.lines.map((l) => ({ ingredientId: l.ingredientId, amount: l.packs * l.packSize }));
}
