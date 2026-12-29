import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { products } from "@/lib/products";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (process.env.CHECKOUT_ENABLED !== "true") {
    return NextResponse.json(
      { error: "Checkout is disabled while AVYREN completes store setup." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const items = body?.items;
    if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
      return NextResponse.json({ error: "Invalid cart." }, { status: 400 });
    }

    let amountRupees = 0;
    const cleanItems = [];

    for (const item of items) {
      const product = products.find((p) => p.id === item?.id);
      if (
        !product ||
        !["S", "M", "L", "XL"].includes(item?.size) ||
        !product.colors.includes(item?.color) ||
        !Number.isInteger(item?.qty) ||
        item.qty < 1 ||
        item.qty > 5
      ) {
        return NextResponse.json({ error: "Invalid item or quantity." }, { status: 400 });
      }

      amountRupees += product.price * item.qty;
      cleanItems.push({
        product_id: product.id,
        name: product.name,
        price: product.price,
        size: item.size,
        color: item.color,
        quantity: item.qty
      });
    }

    const amountPaise = amountRupees * 100;
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      return NextResponse.json({ error: "Invalid order amount." }, { status: 400 });
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return NextResponse.json({ error: "Payment service is not configured." }, { status: 503 });
    }

    const db = supabaseAdmin();
    const { data: order, error: insertError } = await db
      .from("orders")
      .insert({
        status: "payment_pending",
        amount_paise: amountPaise,
        currency: "INR",
        items: cleanItems
      })
      .select("id")
      .single();

    if (insertError || !order) {
      console.error("AVYREN order insert failed", insertError);
      return NextResponse.json({ error: "Could not create your order." }, { status: 500 });
    }

    try {
      const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
      const rpOrder = await razorpay.orders.create({
        amount: amountPaise,
        currency: "INR",
        receipt: order.id
      });

      const { error: updateError } = await db
        .from("orders")
        .update({ razorpay_order_id: rpOrder.id })
        .eq("id", order.id)
        .eq("status", "payment_pending");

      if (updateError) throw updateError;

      return NextResponse.json({
        key: keyId,
        amount: rpOrder.amount,
        currency: rpOrder.currency,
        name: "AVYREN",
        description: "DROP 001",
        order_id: rpOrder.id,
        orderId: order.id,
        prefill: {},
        theme: { color: "#171714" }
      });
    } catch (error) {
      console.error("AVYREN Razorpay order creation failed", error);
      await db
        .from("orders")
        .update({ status: "payment_failed" })
        .eq("id", order.id)
        .eq("status", "payment_pending");
      return NextResponse.json({ error: "Could not start payment. Please try again." }, { status: 502 });
    }
  } catch (error) {
    console.error("AVYREN checkout create failed", error);
    return NextResponse.json({ error: "Could not create checkout." }, { status: 500 });
  }
}
