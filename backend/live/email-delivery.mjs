'use strict';
/* Cloudflare Workers -> owner's Gmail via a signed Google Apps Script web app.
 * No email is sent unless the purchased plan was previously saved to D1
 * and the email delivery gate, script URL and private secret are configured.
 */
import PdfWriter from '../../dist/plan-pdf.js';

export function validCustomerEmail(value){
  return typeof value==='string' && value.length>=5 && value.length<=254 &&
    /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(value) &&
    !value.includes('..');
}
const urlValid=value=>{
  if(typeof value!=='string')return false;
  try {
    const u=new URL(value);
    return u.protocol==='https:' && u.origin==='https://script.google.com' && !u.username && !u.password &&
      /^\/macros\/s\/[A-Za-z0-9_-]{12,}\/exec$/.test(u.pathname) &&
      !u.search&&!u.hash;
  }catch{return false;}
};
export function mailGates(env){
  return {
    ...(env.PAYMENT_MODE==='test'?{}:{EMAIL_DELIVERY_READY:env.EMAIL_DELIVERY_READY==='true'}),
    EMAIL_WEBAPP_URL:urlValid(env.EMAIL_WEBAPP_URL),
    EMAIL_BRIDGE_SECRET:typeof env.EMAIL_BRIDGE_SECRET==='string'&&env.EMAIL_BRIDGE_SECRET.length>=32
  };
}
export function mailReady(env){return Object.values(mailGates(env)).every(Boolean);}
function encodedPdf(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<100||
      bytes.length>4_000_000||
      bytes[0]!==37||bytes[1]!==80||bytes[2]!==68||bytes[3]!==70)
    throw Error('PDF unavailable');
  const parts=[];
  for(let i=0;i<bytes.length;i+=8192)
    parts.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
  return btoa(parts.join(''));
}
async function shaSignature(payload,secret,cryptoAPI){
  const key=await cryptoAPI.subtle.importKey(
    'raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const raw=new Uint8Array(await cryptoAPI.subtle.sign(
    'HMAC',key,new TextEncoder().encode(JSON.stringify(payload))));
  return [...raw].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export async function deliverPurchasedPdf({env,fetcher=fetch,cryptoAPI=globalThis.crypto,orderId,email,generation=0,plan}){
  if(!mailReady(env))throw Error('Email delivery not configured');
  if(typeof orderId!=='string'||!/^order_[A-Za-z0-9]{12,}$/.test(orderId))
    throw Error('Invalid order');
  if(!validCustomerEmail(email))
    throw Error('Invalid recipient');
  const test=env.PAYMENT_MODE==='test';
  // Recheck the current test inbox for queued mail and support resends too.
  if(test&&email.toLowerCase()!==env.TEST_RECIPIENT_EMAIL?.trim().toLowerCase())
    throw Error('Test delivery paused');
  if(test?plan?.testOrder!==orderId:(plan?.details?.suitableForSale!==true||plan.testOrder))
    throw Error('Cannot email unapproved content');
  if(!PdfWriter||typeof PdfWriter.exportDocument!=='function')
    throw Error('PDF generator missing');
  const message={
    order_id:orderId,
    mode:test?'test':'live',generation,
    email:email.toLowerCase(),
    filename:'lean-is-law-purchased-plan.pdf',
    pdf_base64:encodedPdf(PdfWriter.exportDocument(plan))
  };
  return sendSignedMessage({message,env,fetcher,cryptoAPI});
}
// Only these fixed labels may be recorded. Never retain a Google response,
// redirect URL, recipient, signed message or exception text.
const reasons=new Set(['unauthorized','bad_json','invalid_request','mail_daily_limit',
  'mail_send_unavailable','calendar_error','meeting_pending','meeting_failed','buyer_mail','coach_mail']);
class DeliveryFailure extends Error {
  constructor(reason){
    super(reason==='provider_http'?'Mail provider failed':'Mail provider did not confirm delivery');
    this.reason=reason;
  }
}
export function deliveryReason(error){
  return error instanceof DeliveryFailure?error.reason:'connection';
}
export async function sendSignedMessage({message,env,fetcher,cryptoAPI}){
  const orderId=message.order_id;
  const signature=await shaSignature(message,env.EMAIL_BRIDGE_SECRET,cryptoAPI);
  let resp=await fetcher(env.EMAIL_WEBAPP_URL,{
    method:'POST',
    redirect:'manual',
    headers:{'Content-Type':message.kind==='coaching'?'application/json; charset=utf-8':'application/json'},
    body:JSON.stringify({message,signature})
  });
  // Apps Script returns its result through a one-time ContentService URL.
  // Only fetch the acknowledgement. Never repeat the signed POST on redirect.
  if(resp.status===302||resp.status===303){
    let target;
    try{target=new URL(resp.headers.get('location'));}
    catch{throw Error('Missing mail confirmation URL');}
    if(target.protocol!=='https:'||target.origin!=='https://script.googleusercontent.com'||target.username||target.password)
      throw Error('Unexpected mail confirmation URL');
    resp=await fetcher(target.href,{method:'GET',redirect:'manual'});
  }
  if(!resp.ok)throw new DeliveryFailure('provider_http');
  let json;
  try{json=await resp.json();}catch{throw new DeliveryFailure('invalid_reply');}
  if(json?.ok!==true || json?.order_id!==orderId)
    throw new DeliveryFailure(reasons.has(json?.error)?json.error:'unconfirmed');
  return json;
}
