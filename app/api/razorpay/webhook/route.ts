import {NextResponse} from "next/server";
import crypto from "crypto";
import {supabaseAdmin} from "@/lib/supabaseAdmin";
export const runtime="nodejs";
export async function POST(req:Request){
 const raw=await req.text(),sig=req.headers.get("x-razorpay-signature")||"";
 const expected=crypto.createHmac("sha256",process.env.RAZORPAY_WEBHOOK_SECRET||"").update(raw).digest("hex");
 const a=Buffer.from(expected),b=Buffer.from(sig);
 if(!sig||a.length!==b.length||!crypto.timingSafeEqual(a,b)) return NextResponse.json({error:"Invalid webhook signature"},{status:400});
 try{
  const event=JSON.parse(raw),db=supabaseAdmin();
  if(event.event==="payment.captured"){
   const payment=event.payload.payment.entity;
   await db.from("orders").update({status:"paid",razorpay_payment_id:payment.id}).eq("razorpay_order_id",payment.order_id);
  }
  if(event.event==="payment.failed"){
   const payment=event.payload.payment.entity;
   await db.from("orders").update({status:"payment_failed"}).eq("razorpay_order_id",payment.order_id);
  }
  return NextResponse.json({received:true});
 }catch{return NextResponse.json({error:"Webhook processing failed"},{status:500})}
}