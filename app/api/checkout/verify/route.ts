import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = body ?? {};

    if (
      typeof razorpay_order_id !== "string" ||
      typeof razorpay_payment_id !== "string" ||
      typeof razorpay_signature !== "string" ||
      typeof orderId !== "string"
    ) {
      return NextResponse.json({ ok: false, error: "Missing payment details." }, { status: 400 });
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return NextResponse.json({ ok: false, error: "Payment verification is not configured." }, { status: 503 });
    }

    const expected = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (!/^[a-f0-9]{64}$/i.test(razorpay_signature)) {
      return NextResponse.json({ ok: false, error: "Invalid payment signature." }, { status: 400 });
    }
    const expectedBuffer = Buffer.from(expected, "hex");
    const receivedBuffer = Buffer.from(razorpay_signature, "hex");
    if (
      expectedBuffer.length !== receivedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      return NextResponse.json({ ok: false, error: "Invalid payment signature." }, { status: 400 });
    }

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    if (
      payment.id !== razorpay_payment_id ||
      payment.order_id !== razorpay_order_id ||
      payment.status !== "captured"
    ) {
      return NextResponse.json({ ok: false, error: "Payment has not been captured." }, { status: 409 });
    }

    const db = supabaseAdmin();
    const { data: order, error: lookupError } = await db
      .from("orders")
      .select("id,status,amount_paise,currency,razorpay_payment_id")
      .eq("id", orderId)
      .eq("razorpay_order_id", razorpay_order_id)
      .maybeSingle();

    if (lookupError) throw lookupError;
    if (!order) {
      return NextResponse.json({ ok: false, error: "Order not found." }, { status: 404 });
    }

    if (payment.amount !== order.amount_paise || payment.currency !== order.currency) {
      return NextResponse.json({ ok: false, error: "Payment amount or currency does not match the order." }, { status: 409 });
    }

    if (order.status === "paid" && order.razorpay_payment_id === razorpay_payment_id) {
      return NextResponse.json({ ok: true, alreadyProcessed: true });
    }
    if (order.status !== "payment_pending") {
      return NextResponse.json({ ok: false, error: "Order is not awaiting payment." }, { status: 409 });
    }

    const { data: updated, error: updateError } = await db
      .from("orders")
      .update({ status: "paid", razorpay_payment_id })
      .eq("id", orderId)
      .eq("razorpay_order_id", razorpay_order_id)
      .eq("status", "payment_pending")
      .select("id")
      .maybeSingle();

    if (updateError) throw updateError;
    if (!updated) {
      const { data: latest, error: latestError } = await db
        .from("orders")
        .select("status,razorpay_payment_id")
        .eq("id", orderId)
        .maybeSingle();
      if (latestError) throw latestError;
      if (latest?.status === "paid" && latest.razorpay_payment_id === razorpay_payment_id) {
        return NextResponse.json({ ok: true, alreadyProcessed: true });
      }
      return NextResponse.json({ ok: false, error: "Order status changed; please contact support." }, { status: 409 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("AVYREN payment verification failed", error);
    return NextResponse.json({ ok: false, error: "Payment verification failed. Please contact support if money was deducted." }, { status: 500 });
  }
}
