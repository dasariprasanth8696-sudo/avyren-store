import { NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");

  if (!/^[a-f0-9]{64}$/i.test(signature)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }
  const expectedBuffer = Buffer.from(expected, "hex");
  const receivedBuffer = Buffer.from(signature, "hex");
  if (
    expectedBuffer.length !== receivedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
  ) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  try {
    const event = JSON.parse(rawBody);
    const payment = event?.payload?.payment?.entity;
    if (!payment || typeof payment.order_id !== "string") {
      return NextResponse.json({ error: "Invalid payment event." }, { status: 400 });
    }

    if (event.event !== "payment.captured" && event.event !== "payment.failed") {
      return NextResponse.json({ received: true, ignored: true });
    }

    const db = supabaseAdmin();
    const { data: order, error: lookupError } = await db
      .from("orders")
      .select("id,status,amount_paise,currency,razorpay_payment_id")
      .eq("razorpay_order_id", payment.order_id)
      .maybeSingle();

    if (lookupError) throw lookupError;
    if (!order) {
      // Acknowledge unknown orders so Razorpay does not retry forever.
      console.warn("AVYREN webhook received for unknown Razorpay order", payment.order_id);
      return NextResponse.json({ received: true, unmatched: true });
    }

    if (event.event === "payment.captured") {
      if (
        payment.status !== "captured" ||
        payment.amount !== order.amount_paise ||
        payment.currency !== order.currency ||
        typeof payment.id !== "string"
      ) {
        console.error("AVYREN captured webhook did not match order", order.id);
        return NextResponse.json({ error: "Payment does not match order." }, { status: 409 });
      }

      if (order.status === "paid" && order.razorpay_payment_id === payment.id) {
        return NextResponse.json({ received: true, alreadyProcessed: true });
      }
      if (order.status !== "payment_pending") {
        return NextResponse.json({ received: true, ignored: true });
      }

      const { error: updateError } = await db
        .from("orders")
        .update({ status: "paid", razorpay_payment_id: payment.id })
        .eq("id", order.id)
        .eq("status", "payment_pending");
      if (updateError) throw updateError;
    }

    if (event.event === "payment.failed") {
      if (order.status === "payment_pending") {
        const { error: updateError } = await db
          .from("orders")
          .update({ status: "payment_failed" })
          .eq("id", order.id)
          .eq("status", "payment_pending");
        if (updateError) throw updateError;
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("AVYREN webhook processing failed", error);
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
