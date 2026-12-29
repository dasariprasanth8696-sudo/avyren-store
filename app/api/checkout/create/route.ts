import {NextResponse} from "next/server";
import Razorpay from "razorpay";
import {products} from "@/lib/products";
import {supabaseAdmin} from "@/lib/supabaseAdmin";
export const runtime="nodejs";
export async function POST(req:Request){
 try{
  const {items}=await req.json();
  if(process.env.CHECKOUT_ENABLED !== "true") return NextResponse.json({error:"Checkout is disabled while AVYREN completes store setup."},{status:503});
  if(!Array.isArray(items)||!items.length) return NextResponse.json({error:"Your bag is empty"}, {status:400});
  let amount=0;const clean=[];
  for(const item of items){
   const p=products.find(x=>x.id===item.id);
   if(!p||!["S","M","L","XL"].includes(item.size)||!p.colors.includes(item.color)||!Number.isInteger(item.qty)||item.qty<1||item.qty>5) return NextResponse.json({error:"Invalid item or quantity"}, {status:400});
   amount+=p.price*item.qty;clean.push({product_id:p.id,name:p.name,price:p.price,size:item.size,color:item.color,quantity:item.qty});
  }
  if(!process.env.RAZORPAY_KEY_ID||!process.env.RAZORPAY_KEY_SECRET) return NextResponse.json({error:"Payments are not configured yet. Add Razorpay keys to your private environment variables."},{status:503});
  const db=supabaseAdmin();
  const {data:order,error}=await db.from("orders").insert({status:"payment_pending",amount_paise:amount*100,currency:"INR",items:clean}).select("id").single();
  if(error) throw error;
  const razorpay=new Razorpay({key_id:process.env.RAZORPAY_KEY_ID,key_secret:process.env.RAZORPAY_KEY_SECRET});
  const rp=await razorpay.orders.create({amount:amount*100,currency:"INR",receipt:order.id});
  const {error:updateError}=await db.from("orders").update({razorpay_order_id:rp.id}).eq("id",order.id);
  if(updateError) throw updateError;
  return NextResponse.json({key:process.env.RAZORPAY_KEY_ID,amount:rp.amount,currency:rp.currency,name:"AVYREN",description:"DROP 001",order_id:rp.id,orderId:order.id,prefill:{},theme:{color:"#171714"}});
 }catch(e:any){return NextResponse.json({error:e.message||"Could not create checkout"},{status:500})}
}