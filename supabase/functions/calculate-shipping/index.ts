// Edge Function: calculate-shipping
// Calcula el precio de entrega según municipio, peso, medidas y monto del pedido.
// Acepta dos formas:
//  a) { municipalityId, items: [{product_id, paint_id?, qty}] } -> usa medidas/precios reales (carrito)
//  b) { municipalityId, weightKg, lengthCm, widthCm, heightCm, orderAmount } -> cálculo manual
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  computeShipping, corsHeaders, errorMessage, json,
  loadDeliverySettings, loadMunicipality, loadOrderLines, toNumber,
} from "../_shared/shipping.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    );

    const body = await req.json().catch(() => ({}));
    const { municipalityId, items } = body;

    if (!municipalityId) return json({ error: "Faltan campos requeridos" }, 400);

    let weightKg: number, volumeCm3: number, orderAmount: number;
    if (Array.isArray(items)) {
      const result = await loadOrderLines(supabase, items);
      if ("error" in result) return json({ error: result.error }, 400);
      weightKg = result.weightKg;
      volumeCm3 = result.volumeCm3;
      orderAmount = result.subtotal;
    } else {
      weightKg = toNumber(body.weightKg);
      volumeCm3 = toNumber(body.lengthCm) * toNumber(body.widthCm) * toNumber(body.heightCm);
      orderAmount = toNumber(body.orderAmount);
    }

    const municipality = await loadMunicipality(supabase, municipalityId);
    if (!municipality) return json({ error: "Municipio no encontrado o inactivo" }, 404);

    const settings = await loadDeliverySettings(supabase);
    const shipping = computeShipping({
      basePrice: municipality.base_price, weightKg, volumeCm3, orderAmount, settings,
    });

    return json({
      municipality: municipality.name,
      basePrice: municipality.base_price,
      volumeCm3,
      orderAmount,
      ...shipping,
    });
  } catch (error) {
    return json({ error: errorMessage(error) }, 500);
  }
});
