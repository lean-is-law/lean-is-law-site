import {SESSION_ACK,apiId,createCheckoutReceipt,safeSignature,verifyCheckoutSignature} from '../payment-core.mjs';
import {validCustomerEmail,mailReady,sendSignedMessage,deliveryReason} from './email-delivery.mjs';

const HOUR=3600000, DAY=24*HOUR, IST=5.5*HOUR, PRICE=49900, HOLD=12*60000;
const starts=[6,7,10,11,15,16,19,20];
// Only these options are accepted. Never forward free-form health information.
export const followUps={
  'Build muscle':['Which muscles should get the most attention?','Chest and shoulders','Back and arms','Legs and glutes','Core','Whole body'],
  'Lose fat':['Which way of managing meals fits your day?','Adjust family meal portions','Choose from a hostel menu','Plan my own meals','Track food quantities','Work around eating out'],
  'Get stronger':['Which movement do you want to improve first?','Squat','Deadlift or hip hinge','Bench press or push-up','Row or pull-up','Overhead press','All basic movements'],
  'Improve endurance':['What activity do you want to sustain for longer?','Walking or climbing stairs','Running','Cycling','Swimming','Playing a sport','Mixed cardio'],
  'Train consistently':['When can you most reliably fit in a workout?','Before work or classes','During a midday break','After work or classes','Weekends only','My schedule changes weekly'],
  'Improve eating habits':['Which part of your eating routine needs a plan first?','Breakfast on busy mornings','Lunch at work or college','Evening snacks','Late dinners','Weekend meals','Protein across meals']
};
export const questions=[
  ['Over the next 8 weeks, which result matters most to you?',...Object.keys(followUps)],
  followUps['Build muscle'],
  ['How long have you followed a structured workout plan in total?','Never','Under 3 months','3 to 11 months','1 to 2 years','Over 2 years'],
  ['Over the last 4 weeks, how many workouts did you actually finish per week on average?','None','Under 1 per week','1 per week','2 per week','3 per week','4 per week','5 or more per week'],
  ['Which routine best describes the last 4 weeks?','No regular workouts','Walking or cardio','Full-body strength','Upper/lower split','Push/pull/legs','One muscle group per day','Sport or group classes','Mixed or unplanned'],
  ['Even in a busy week, how many days can you set aside for training?','1 day','2 days','3 days','4 days','5 days','6 or more days'],
  ['How long can each workout last, including a warm-up?','Under 20 min','20 to 29 min','30 to 44 min','45 to 59 min','60 to 75 min','Over 75 min'],
  ['Where will you train most often and what can you reliably use?','Home, no equipment','Home, bands only','Home, dumbbells','Home, bench and weights','Basic gym, limited machines','Full gym, racks and machines','Outdoors or sports ground','Mixed locations'],
  ['What is the biggest obstacle your coach should plan around?','Unpredictable schedule','Limited equipment','Unsure about technique','Progress has stalled','Low energy after work','Little control over meals','Difficulty staying consistent','No major obstacle'],
  ['What should you and your coach work out first on the call?','A day-by-day workout split','Exercises for my equipment','Sets, reps and progression','A shorter backup workout','A practical meal routine','How to track my progress']
];
function validAnswers(answers){
  if(!Array.isArray(answers)||answers.length!==questions.length)return false;
  return answers.every((value,i)=>{
    const question=i===1?followUps[answers[0]]:questions[i];
    return question.slice(1).includes(value);
  });
}
// The installed Google script expects five short lines in the order below.
// Keep ten selections in D1 and pair them only for the private coach email.
export function coachBrief(answers){
  if(answers.length===5)return answers.map(a=>a.replace(/\u2013/g,'-'));
  if(answers.length!==10)throw Error('Incomplete coaching answers');
  const [goal,priority,experience,recent,routine,days,duration,place,barrier,agenda]=answers;
  return [
    goal+' | '+priority,
    experience+' | Routine: '+routine,
    'Last 4 weeks: '+recent+' | Planned: '+days+'/week',
    place+' | Session: '+duration,
    agenda+' | Barrier: '+barrier
  ];
}
// A slot closes at exactly the same time on the previous day in India.
export const bookingOpen=(slot,now)=>slot>now+DAY;
export function times(now){
  const first=Math.floor((now+IST)/DAY)*DAY-IST+DAY;
  return Array.from({length:14},(_,day)=>starts.map(h=>first+day*DAY+h*HOUR)).flat()
    .filter(t=>bookingOpen(t,now));
}
const occupied="state IN ('hold','confirmed')";
const run=(db,sql,...args)=>args.length?db.prepare(sql).bind(...args):db.prepare(sql);
const lookup=(db,id)=>run(db,'SELECT * FROM coaching_bookings WHERE order_id=?',id).first();
async function expire(db,now){
  await run(db,"UPDATE coaching_bookings SET state='expired' WHERE state='hold' AND expires<=?",now).run();
}
async function available(db,now){
  const slots=times(now);
  const rows=await run(db,"SELECT slot FROM coaching_bookings WHERE (state='confirmed' OR (state='hold' AND expires>?)) AND slot>=? UNION SELECT slot FROM coaching_blackouts WHERE slot>=?",now,slots[0],slots[0]).all();
  const taken=new Set(rows.results.map(r=>r.slot));
  return slots.filter(s=>!taken.has(s));
}
function paid(p,orderId){
  return p?.order_id===orderId&&apiId(p.id,'payment')&&p.amount===PRICE&&p.currency==='INR'&&
    p.captured===true&&p.status==='captured'&&Number.isSafeInteger(p.amount_refunded)&&p.amount_refunded<PRICE;
}
async function notify(ctx,row){
  const {env,clock,fetcher,cryptoAPI}=ctx;
  if(!row.email||row.notified===row.state||!mailReady(env))return;
  const mode=env.PAYMENT_MODE;
  if(mode==='test'&&row.email!==env.TEST_RECIPIENT_EMAIL?.toLowerCase())return;
  const claimed=await run(env.DB,'UPDATE coaching_bookings SET attempt=? WHERE order_id=? AND state=? AND (attempt IS NULL OR attempt<?) AND (notified IS NULL OR notified<>state)',
    clock(),row.order_id,row.state,clock()-120000).run();
  if(!claimed.meta.changes)return;
  try{
    const answers=row.state==='confirmed'?coachBrief(JSON.parse(row.answers)):[];
    const message={kind:'coaching',mode,order_id:row.order_id,email:row.email,slot:row.slot,state:row.state,answers};
    await sendSignedMessage({message,env,fetcher,cryptoAPI});
    await run(env.DB,'UPDATE coaching_bookings SET notified=? WHERE order_id=? AND state=?',row.state,row.order_id,row.state).run();
  }catch(error){
    // Pending labels never equal a booking state, so the scheduler retries them.
    await run(env.DB,'UPDATE coaching_bookings SET notified=? WHERE order_id=? AND state=? AND (notified IS NULL OR notified<>state)',
      'pending:'+deliveryReason(error),row.order_id,row.state).run();
  }
}
export async function confirm(ctx,orderId,paymentId){
  const {env,clock,provider}=ctx,db=env.DB;
  const row=await lookup(db,orderId);
  if(!row)return null;
  if(row.state==='cancelled'||(row.payment_id&&row.payment_id!==paymentId))return {state:'cancelled'};
  if(!row.payment_id){
    const p=await provider('GET','payments/'+paymentId);
    if(p.id!==paymentId||!paid(p,orderId))return {state:'pending'};
    // A hold cannot extend the booking deadline. Keep late payments for
    // rebooking/refund support. Already confirmed orders never enter this block.
    const now=clock();
    await run(db,`UPDATE coaching_bookings SET payment_id=?, state=CASE
      WHEN EXISTS (SELECT 1 FROM blocked_payments WHERE payment_id=?) THEN 'cancelled'
      WHEN slot<=? OR EXISTS (SELECT 1 FROM coaching_blackouts WHERE slot=?)
        OR EXISTS (SELECT 1 FROM coaching_bookings WHERE slot=? AND receipt<>? AND ${occupied}) THEN 'review'
      ELSE 'confirmed' END
      WHERE order_id=? AND payment_id IS NULL AND state IN ('hold','expired')`,
      paymentId,paymentId,now+DAY,row.slot,row.slot,row.receipt,orderId).run();
  }
  const saved=await lookup(db,orderId);
  if(saved.payment_id!==paymentId)return {state:'pending'};
  await notify(ctx,saved);
  const result=await lookup(db,orderId);
  return {state:result.state,slot:result.slot,delivered:result.notified===result.state};
}
export async function cancel(ctx,paymentId){
  const db=ctx.env.DB;
  await run(db,"UPDATE coaching_bookings SET state='cancelled',attempt=NULL WHERE payment_id=? AND state<>'cancelled'",paymentId).run();
  const row=await run(db,'SELECT * FROM coaching_bookings WHERE payment_id=?',paymentId).first();
  if(row)await notify(ctx,row);
}
export async function coachingRequest(ctx,path,request,io){
  const {env,clock,provider,cryptoAPI}=ctx,db=env.DB;
  const {ok,no,body,allow,challenge,ready}=io;
  const now=clock(),mode=env.PAYMENT_MODE;
  if(path==='/api/coaching/verify'&&request.method==='POST'){
    const data=await body();
    const id=data?.razorpay_order_id,pid=data?.razorpay_payment_id,sig=data?.razorpay_signature;
    if(!apiId(id,'order')||!apiId(pid,'payment')||!safeSignature(sig))return no(400,'invalid_result');
    const stored=await lookup(db,id);
    if(!stored||!await verifyCheckoutSignature(stored.order_id,pid,sig,env.RAZORPAY_KEY_SECRET,cryptoAPI))
      return no(403,'invalid_result');
    return ok(await confirm(ctx,id,pid));
  }
  if(!ready||env.COACHING_ENABLED!=='true'||!mailReady(env))return no(503,'coaching_paused');
  if(path==='/api/coaching/slots'&&request.method==='GET'){
    const slots=await available(db,now),serverNow=clock();
    return ok({mode,amount:PRICE,currency:'INR',duration:60,serverNow,noticeMs:DAY,
      slots:slots.filter(t=>bookingOpen(t,serverNow)),questions,followUps,
      siteKey:env.TURNSTILE_SITE_KEY});
  }
  if(path!=='/api/coaching/orders'||request.method!=='POST')return no(404,'not_found');
  const input=await body(),slot=input?.slot,answers=input?.answers;
  const email=typeof input?.email==='string'?input.email.toLowerCase().trim():'';
  if(input?.consent!==true||input.acknowledgement!==SESSION_ACK)return no(400,'consent_required');
  if(!validCustomerEmail(email)||!times(now).includes(slot)||
    !validAnswers(answers))return no(400,'invalid_booking');
  if(mode==='test'&&email!==env.TEST_RECIPIENT_EMAIL?.toLowerCase())return no(400,'test_inbox');
  if(!await allow())return no(429,'too_many_attempts');
  if(!await challenge(input.turnstileToken))return no(403,'verify_again');
  const receipt=createCheckoutReceipt(cryptoAPI,SESSION_ACK);
  await expire(db,clock());
  const created=clock(),expires=Math.min(created+HOLD,slot-DAY);
  if(!bookingOpen(slot,created))return no(409,'booking_closed');
  // SQLite checks the active-slot unique index in the same write as the reservation.
  const claim=await run(db,`INSERT OR IGNORE INTO coaching_bookings(receipt,slot,created,expires,state,email,answers)
    SELECT ?,?,?,?,'hold',?,? WHERE NOT EXISTS (SELECT 1 FROM coaching_blackouts WHERE slot=?)`,
    receipt,slot,created,expires,email,JSON.stringify(answers),slot).run();
  if(!claim.meta.changes)return no(409,'slot_taken');
  try{
    if(clock()>=expires)throw Error('Expired');
    const order=await provider('POST','orders',{amount:PRICE,currency:'INR',receipt,partial_payment:false,
      notes:{product:'lil-coaching-60'}});
    if(!apiId(order.id,'order')||order.amount!==PRICE||order.receipt!==receipt||order.currency!=='INR')
      throw Error('Order mismatch');
    const linked=await run(db,"UPDATE coaching_bookings SET order_id=? WHERE receipt=? AND state='hold' AND expires>?",order.id,receipt,clock()).run();
    const serverNow=clock();
    if(!linked.meta.changes||serverNow>=expires)throw Error('Expired');
    return ok({order_id:order.id,amount:PRICE,currency:'INR',razorpay_key_id:env.RAZORPAY_KEY_ID,serverNow,expires,slot},201);
  }catch{
    await run(db,"DELETE FROM coaching_bookings WHERE receipt=? AND order_id IS NULL",receipt).run();
    if(!bookingOpen(slot,clock()))return no(409,'booking_closed');
    return no(503,'checkout_failed');
  }
}
export async function maintainCoaching(ctx){
  const {env,clock,provider}=ctx,db=env.DB,now=clock();
  await expire(db,now);
  await run(db,"DELETE FROM coaching_bookings WHERE state='expired' AND created<?",now-7*DAY).run();
  await run(db,"UPDATE coaching_bookings SET answers=NULL WHERE slot<? AND answers IS NOT NULL AND state IN ('confirmed','cancelled') AND notified=state",now-30*DAY).run();
  const due=await run(db,`SELECT * FROM coaching_bookings WHERE
    (state IN ('confirmed','review','cancelled') AND (notified IS NULL OR state<>notified))
    OR (state='expired' AND order_id IS NOT NULL AND created>?)
    ORDER BY COALESCE(checked,0),created LIMIT 6`,now-2*DAY).all();
  for(const row of due.results){
    await run(db,'UPDATE coaching_bookings SET checked=? WHERE receipt=?',now,row.receipt).run();
    try{
      if(row.state!=='expired'){await notify(ctx,row);continue;}
      const list=await provider('GET','orders/'+row.order_id+'/payments');
      const p=list.items.find(item=>paid(item,row.order_id));
      if(p)await confirm(ctx,row.order_id,p.id);
    }catch{/* Try other reservations before retrying this one. */}
  }
}
