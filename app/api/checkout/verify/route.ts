import {NextResponse} from "next/server";
import crypto from "crypto";
import {supabaseAdmin} from "@/lib/supabaseAdmin";
export const runtime="nodejs";
export async function POST(req:Request){
 try{
  const body=await req.json();const {razorpay_order_id,razorpay_payment_id,razorpay_signature,orderId}=body;
  if(!razorpay_order_id||!razorpay_payment_id||!razorpay_signature||!orderId) return NextResponse.json({ok:false,error:"Missing payment fields"},{status:400});
  const secret=process.env.RAZORPAY_KEY_SECRET;
  if(!secret) return NextResponse.json({ok:false,error:"Payment verification is not configured"},{status:503});
  const expected=crypto.createHmac("sha256",secret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest("hex");
  const a=Buffer.from(expected),b=Buffer.from(razorpay_signature);
  if(a.length!==b.length||!crypto.timingSafeEqual(a,b)) return NextResponse.json({ok:false,error:"Invalid payment signature"},{status:400});
  const db=supabaseAdmin();
  const {data,error}=await db.from("orders").update({status:"paid",razorpay_payment_id}).eq("id",orderId).eq("razorpay_order_id",razorpay_order_id).select("id").maybeSingle();
  if(error) throw error;
  if(!data) return NextResponse.json({ok:false,error:"Order not found for this payment"},{status:404});
  return NextResponse.json({ok:true});
 }catch(e:any){return NextResponse.json({ok:false,error:e.message||"Verification failed"},{status:500})}
}