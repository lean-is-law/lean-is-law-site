/**
 * Lean is Law Gmail PDF delivery bridge.
 * Paste this into script.google.com under the same Google account as
 * therealaarkay@gmail.com. Deploy as Web App:
 *   Execute as: Me
 *   Who has access: Anyone (Worker-to-Worker POST only; signed payload required).
 * Add Script Property EMAIL_BRIDGE_SECRET with the same random secret
 * stored ONLY as the Cloudflare production Worker secret.
 * NEVER put secret values in this source file or GitHub.
 */
function reply_(body) {
  return ContentService.createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
}
function constantTimeEqual_(a,b) {
  if(typeof a!=='string'||typeof b!=='string')return false;
  var diff=a.length^b.length;
  for(var i=0;i<Math.max(a.length,b.length);i++)
    diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);
  return diff===0;
}
function hex_(bytes) {
  return bytes.map(function(x){return ('0'+(x&255).toString(16)).slice(-2);}).join('');
}
function validate_(value) {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  if(typeof value.order_id!=='string'||!/^order_[A-Za-z0-9]{12,}$/.test(value.order_id))return false;
  if(typeof value.email!=='string'||value.email.length>254||
     !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email))return false;
  var fields=['order_id','email','filename','pdf_base64','mode','generation'];
  if(Object.keys(value).some(function(k){return fields.indexOf(k)===-1;}))return false;
  if((value.mode===undefined)!==(value.generation===undefined))return false;
  // Accept the original signed live format during the deployment transition.
  if(value.mode!==undefined && value.mode!=='live' && value.mode!=='test')return false;
  if(value.generation!==undefined && (!Number.isSafeInteger(value.generation)||value.generation<0))return false;
  if(value.filename!=='lean-is-law-purchased-plan.pdf')return false;
  if(typeof value.pdf_base64!=='string'||value.pdf_base64.length<150||
     value.pdf_base64.length>5500000||
     !/^[A-Za-z0-9+/]+={0,2}$/.test(value.pdf_base64))return false;
  return true;
}
function doPost(e) {
  if(!e||!e.postData||!e.postData.contents||
     e.postData.contents.length>5700000)return reply_({ok:false,error:'invalid_request'});
  var body;
  try{body=JSON.parse(e.postData.contents);}catch(_){
    return reply_({ok:false,error:'bad_json'});
  }
  var msg=body&&body.message;
  var secret=PropertiesService.getScriptProperties().getProperty('EMAIL_BRIDGE_SECRET');
  if(!secret||secret.length<32||!validate_(msg)||
     !body||typeof body.signature!=='string'||
     !/^[a-f0-9]{64}$/.test(body.signature))return reply_({ok:false,error:'unauthorized'});
  var expected=hex_(Utilities.computeHmacSha256Signature(JSON.stringify(msg),secret));
  if(!constantTimeEqual_(expected,body.signature))return reply_({ok:false,error:'unauthorized'});
  var lock=LockService.getScriptLock();
  try{
    lock.waitLock(25000);
    var props=PropertiesService.getScriptProperties();
    var key=(msg.mode==='test'?'test_sent_':'sent_')+msg.order_id+(msg.generation?'_'+msg.generation:'');
    if(props.getProperty(key))return reply_({ok:true,order_id:msg.order_id,duplicate:true});
    if(MailApp.getRemainingDailyQuota()<1)
      return reply_({ok:false,error:'mail_daily_limit'});
    var bytes=Utilities.base64Decode(msg.pdf_base64);
    if(bytes.length<100||bytes.length>4000000||
       (bytes[0]&255)!==37||(bytes[1]&255)!==80||
       (bytes[2]&255)!==68||(bytes[3]&255)!==70)
      return reply_({ok:false,error:'invalid_pdf'});
    var blob=Utilities.newBlob(bytes,'application/pdf',msg.filename);
    MailApp.sendEmail({
      to:msg.email,
      subject:(msg.mode==='test'?'[TEST] ':'')+'Your Lean is Law personalised PDF plan',
      body:'Your ₹99 Lean is Law personalised plan is attached. You may save or print this PDF for your personal use.\n\nIf you need assistance, email therealaarkay@gmail.com and include your order reference: '+msg.order_id+'\n\nDo not reply with passwords, OTPs, private recovery codes or bank information.',
      name:'Lean is Law',
      replyTo:'therealaarkay@gmail.com',
      attachments:[blob]
    });
    // Order-level duplicate protection for accepted retries. We retain only
    // an order ID and delivery timestamp in Script Properties, not PDF/email.
    props.setProperty(key,String(Date.now()));
    return reply_({ok:true,order_id:msg.order_id});
  }catch(_){
    return reply_({ok:false,error:'mail_send_unavailable'});
  }finally{
    try{lock.releaseLock();}catch(_){}
  }
}
function doGet() {
  return reply_({ok:true,service:'Lean is Law email delivery',acceptsPayments:false});
}
