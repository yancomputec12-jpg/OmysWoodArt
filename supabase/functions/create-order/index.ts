// Edge Function: create-order
// Crea el pedido validando precios, pinturas y envío en el servidor, con límite por teléfono.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  computeShipping, corsHeaders, errorMessage, json, round2,
  loadDeliverySettings, loadMunicipality, loadOrderLines,
} from "../_shared/shipping.ts";

const PHONE_REGEX = /^(?:\+?1[-.\s]?)?(?:\(?787\)?|\(?939\)?)[-.\s]?\d{3}[-.\s]?\d{4}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const body = await req.json().catch(() => ({}));
    // Acepta customer_name/customer_phone (lo que envía el carrito) o name/phone
    const name = String(body.customer_name ?? body.name ?? "").trim().slice(0, 120);
    const phone = String(body.customer_phone ?? body.phone ?? "").trim();
    const notes = String(body.notes ?? "").trim().slice(0, 1000);
    const municipalityId = body.municipality_id;

    if (!name || !phone || !municipalityId) {
      return json({ error: "Faltan campos requeridos" }, 400);
    }
    if (!PHONE_REGEX.test(phone)) {
      return json({ error: "Formato de teléfono inválido" }, 400);
    }

    // Límite: máximo 5 pedidos por hora por teléfono
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count, error: countError } = await supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("customer_phone", phone)
      .gte("created_at", oneHourAgo);
    if (countError) throw countError;
    if ((count ?? 0) >= 5) {
      return json({ error: "Límite de pedidos por hora excedido" }, 429);
    }

    const municipality = await loadMunicipality(supabase, municipalityId);
    if (!municipality) return json({ error: "Municipio no encontrado o inactivo" }, 404);

    // Precios, pinturas y medidas reales desde la BD (se ignoran los del cliente)
    const order = await loadOrderLines(supabase, body.items);
    if ("error" in order) return json({ error: order.error }, 400);

    const settings = await loadDeliverySettings(supabase);
    const { deliveryPrice } = computeShipping({
      basePrice: municipality.base_price,
      weightKg: order.weightKg,
      volumeCm3: order.volumeCm3,
      orderAmount: order.subtotal,
      settings,
    });
    const total = round2(order.subtotal + deliveryPrice);

    const { data: created, error: orderError } = await supabase
      .from("orders")
      .insert({
        customer_name: name,
        customer_phone: phone,
        notes,
        municipality_id: municipality.id,
        subtotal: order.subtotal,
        shipping_cost: deliveryPrice,
        total,
        status: "pendiente",
        admin_notes: "",
      })
      .select("id")
      .single();
    if (orderError) throw orderError;

    const { error: itemsError } = await supabase
      .from("order_items")
      .insert(order.lines.map((line) => ({ ...line, order_id: created.id })));

    if (itemsError) {
      // Evita dejar un pedido sin productos
      await supabase.from("orders").delete().eq("id", created.id);
      throw itemsError;
    }

    return json({
      ok: true,
      order_id: created.id,
      subtotal: order.subtotal,
      shipping_cost: deliveryPrice,
      total,
    });
  } catch (error) {
    return json({ error: errorMessage(error) }, 500);
  }
});
