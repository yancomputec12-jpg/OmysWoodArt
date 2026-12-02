// Lógica compartida de envío y utilidades para las Edge Functions.
// La usan calculate-shipping y create-order para que el precio mostrado
// al cliente sea exactamente el mismo que se cobra en el pedido.
// deno-lint-ignore-file no-explicit-any

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) return String((error as any).message);
  return String(error);
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function toNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export type DeliverySettings = {
  weightSurchargePerKg: number;
  sizeSurchargePerCm3: number;
  minDelivery: number;
  freeDeliveryOver: number;
};

export async function loadDeliverySettings(supabase: any): Promise<DeliverySettings> {
  const { data } = await supabase
    .from("delivery_settings")
    .select("key, value")
    .eq("active", true);

  const map: Record<string, number> = {};
  for (const s of data || []) map[s.key] = toNumber(parseFloat(s.value));

  return {
    weightSurchargePerKg: map["weight_surcharge_per_kg"] || 0,
    sizeSurchargePerCm3: map["size_surcharge_per_cm3"] || 0,
    minDelivery: map["min_delivery"] || 0,
    freeDeliveryOver: map["free_delivery_over"] || 0,
  };
}

export async function loadMunicipality(supabase: any, id: unknown) {
  const { data, error } = await supabase
    .from("municipalities")
    .select("id, name, base_price")
    .eq("id", id)
    .eq("active", true)
    .maybeSingle();
  if (error || !data) return null;
  return { ...data, base_price: toNumber(data.base_price) };
}

export function computeShipping(params: {
  basePrice: number;
  weightKg: number;
  volumeCm3: number;
  orderAmount: number;
  settings: DeliverySettings;
}) {
  const { basePrice, weightKg, volumeCm3, orderAmount, settings } = params;
  const weightSurcharge = weightKg * settings.weightSurchargePerKg;
  const sizeSurcharge = volumeCm3 * settings.sizeSurchargePerCm3;
  const freeDelivery = settings.freeDeliveryOver > 0 && orderAmount >= settings.freeDeliveryOver;

  let deliveryPrice = basePrice + weightSurcharge + sizeSurcharge;
  if (freeDelivery) {
    deliveryPrice = 0;
  } else if (deliveryPrice < settings.minDelivery) {
    deliveryPrice = settings.minDelivery;
  }

  return {
    weightSurcharge: round2(weightSurcharge),
    sizeSurcharge: round2(sizeSurcharge),
    deliveryPrice: round2(Math.max(0, deliveryPrice)),
    freeDelivery,
  };
}

const isId = (v: string) => /^\d+$/.test(v);

// Carga los productos y pinturas reales de la BD a partir de [{product_id, paint_id?, qty}]
// y devuelve líneas con precio (producto + extra de pintura), nombres y medidas del servidor.
// Se ignora cualquier precio que mande el cliente.
export async function loadOrderLines(supabase: any, items: unknown) {
  if (!Array.isArray(items) || items.length === 0) {
    return { error: "El pedido no tiene productos" } as const;
  }

  // Agrupa por producto + pintura
  const groups = new Map<string, { productId: string; paintId: string | null; qty: number }>();
  for (const item of items as any[]) {
    const productId = String(item?.product_id ?? "");
    const rawPaint = item?.paint_id;
    const paintId = rawPaint === null || rawPaint === undefined || rawPaint === "" ? null : String(rawPaint);
    if (!isId(productId) || (paintId !== null && !isId(paintId))) {
      return { error: "Producto o pintura inválida en el pedido" } as const;
    }
    const qty = Math.min(99, Math.max(1, Math.floor(Number(item?.qty) || 1)));
    const key = `${productId}:${paintId ?? ""}`;
    const group = groups.get(key) || { productId, paintId, qty: 0 };
    group.qty = Math.min(99, group.qty + qty);
    groups.set(key, group);
  }

  const productIds = [...new Set([...groups.values()].map((g) => g.productId))];
  const { data: products, error } = await supabase
    .from("products")
    .select("id, name, price, weight_kg, length_cm, width_cm, height_cm, product_paints ( paint_id )")
    .in("id", productIds)
    .eq("active", true);

  if (error) throw error;
  if (!products || products.length !== productIds.length) {
    return { error: "Algunos productos no existen o están inactivos" } as const;
  }

  const paintIds = [...new Set([...groups.values()].map((g) => g.paintId).filter(Boolean))] as string[];
  const paintMap = new Map<string, any>();
  if (paintIds.length) {
    const { data: paints, error: paintError } = await supabase
      .from("paints")
      .select("id, name, extra_price")
      .in("id", paintIds)
      .eq("active", true);
    if (paintError) throw paintError;
    for (const p of paints || []) paintMap.set(String(p.id), p);
  }

  const productMap = new Map<string, any>(products.map((p: any) => [String(p.id), p]));

  let subtotal = 0;
  let weightKg = 0;
  let volumeCm3 = 0;
  const lines = [];

  for (const { productId, paintId, qty } of groups.values()) {
    const p = productMap.get(productId);
    let paint: any = null;

    if (paintId) {
      paint = paintMap.get(paintId);
      // Si el producto tiene pinturas asignadas, solo se permiten esas
      const assigned = (p.product_paints || []).map((pp: any) => String(pp.paint_id));
      if (!paint || (assigned.length > 0 && !assigned.includes(paintId))) {
        return { error: `La pintura elegida no está disponible para ${p.name}` } as const;
      }
    }

    const unitPrice = round2(toNumber(p.price) + (paint ? toNumber(paint.extra_price) : 0));
    subtotal += unitPrice * qty;
    weightKg += toNumber(p.weight_kg, 1) * qty;
    volumeCm3 += toNumber(p.length_cm, 30) * toNumber(p.width_cm, 20) * toNumber(p.height_cm, 10) * qty;
    lines.push({
      product_id: p.id,
      product_name: p.name || "",
      paint_id: paint ? paint.id : null,
      paint_name: paint ? paint.name : "",
      unit_price: unitPrice,
      qty,
    });
  }

  return { lines, subtotal: round2(subtotal), weightKg, volumeCm3 } as const;
}
