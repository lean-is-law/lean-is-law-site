/*
 * Lean is Law payment core - stage only; nothing here is connected to live checkout.
 * Exact checkout price is server-side (never trust the CMS price or browser).
 */
export const AMOUNT_PAISE = 9900;
export const CURRENCY = 'INR';
export const PRODUCT_CODE = 'lil-one-plan-v1';

export function apiId(value, kind) {
  if (typeof value !== 'string') return false;
  const prefix=kind==='order'?'order_':'pay_';
  return value.startsWith(prefix) && value.length<=80 &&
    /^[a-zA-Z0-9_]+$/.test(value);
}
export function safeSignature(value) {
  return typeof value==='string' && /^[a-fA-F0-9]{64}$/.test(value);
}
function hex(bytes) {
  return Array.from(bytes, b=>b.toString(16).padStart(2,'0')).join('');
}
export function randomAccessToken(cryptoAPI=globalThis.crypto) {
  const bytes=new Uint8Array(32);
  cryptoAPI.getRandomValues(bytes);
  return hex(bytes);
}
export async function sha256Hex(text, cryptoAPI=globalThis.crypto) {
  const data=new TextEncoder().encode(text);
  return hex(new Uint8Array(await cryptoAPI.subtle.digest('SHA-256',data)));
}
export async function checkoutSignature(orderId,paymentId,secret,cryptoAPI=globalThis.crypto) {
  const key=await cryptoAPI.subtle.importKey(
    'raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(new Uint8Array(await cryptoAPI.subtle.sign(
    'HMAC',key,new TextEncoder().encode(orderId+'|'+paymentId))));
}
export function constantTimeHexMatch(expected,received) {
  if (!safeSignature(expected)||!safeSignature(received)) return false;
  let difference=0;
  for(let i=0;i<64;i++)difference|=expected.charCodeAt(i)^received.toLowerCase().charCodeAt(i);
  return difference===0;
}
export async function verifyCheckoutSignature(orderId,paymentId,signature,secret,cryptoAPI=globalThis.crypto){
  if(!apiId(orderId,'order')||!apiId(paymentId,'payment')||!safeSignature(signature)||
      typeof secret!=='string'||!secret)return false;
  const expected=await checkoutSignature(orderId,paymentId,secret,cryptoAPI);
  return constantTimeHexMatch(expected,signature);
}
export function capturedPaymentMatches(payment,orderId){
  return Boolean(payment && payment.id && apiId(payment.id,'payment') &&
    payment.order_id===orderId && payment.currency===CURRENCY &&
    payment.amount===AMOUNT_PAISE &&
    payment.status==='captured' && payment.captured===true &&
    (payment.amount_refunded===0 || payment.amount_refunded===undefined) &&
    !payment.refund_status);
}
export function isReadyForPaidOrder(model) {
  const p=model&&model.profile;
  return Boolean(p && model.status==='draft' && model.workout?.status==='example' &&
    model.food?.status==='example' && model.details?.suitableForSale===false &&
    p.age>=18 && p.age<65 && p.limitations==='none' &&
    p.allergyStatus==='none' && !p.allergies && !p.avoid &&
    p.equipment!=='other');
}
export function minimalSavedPlan(model) {
  if(!isReadyForPaidOrder(model))throw new Error('Plan is not eligible');
  const p=model.profile;
  // No legacy object, free-form health text, height or weight stored in this draft.
  return {
    status:'draft',
    rulesVersion:model.rulesVersion,
    profile:{
      age:p.age,goal:p.goal,equipment:p.equipment,experience:p.experience,
      days:p.days,minutes:p.minutes,activity:p.activity,diet:p.diet,
      prep:p.prep,budget:p.budget,obstacle:p.obstacle,
      limitations:'none',allergyStatus:'none',allergies:'',avoid:''
    },
    workout:model.workout,
    food:model.food,
    habit:model.habit,
    details:model.details
  };
}
// Preserve the complete random suffix. New receipts identify the accepted
// wording beside the existing server-side order time. No answers go to Razorpay.
export const PDF_ACK='P01', SESSION_ACK='C01';
export function createCheckoutReceipt(cryptoAPI=globalThis.crypto,version=null) {
  if(version!==null&&version!==PDF_ACK&&version!==SESSION_ACK)throw Error('Unknown receipt version');
  return 'lil_'+(version?version+'_':'')+cryptoAPI.randomUUID().replaceAll('-','');
}
