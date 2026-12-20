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
  if(value.kind==='coaching')return validSession_(value);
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
    if(msg.kind==='coaching')return sessionMail_(msg,props);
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
      subject:(msg.mode==='test'?'[TEST] ':'')+'Your Personalised Workout Plan & Preference-Based Meal Ideas',
      body:'Your ₹99 Personalised Workout Plan & Preference-Based Meal Ideas PDF is attached.\n\nThe website automatically generates your PDF using predefined rules and your answers. No one reviews your individual PDF before delivery.\n\nPreference-Based Meal Suggestions: The seven days of meal ideas are optional. You can replace, rearrange or skip any meal. They do not prescribe a diet or guarantee nutritional adequacy. We do not calculate individual calorie, protein, macronutrient or medical nutrition requirements. Food choices, budget, availability and cooking facilities guide the suggestions. Check actual ingredients and availability.\n\nRhythm Kumar founded and manages Lean Is Law. He has no formal personal training or nutrition certifications. No independently qualified trainer, dietitian or nutritionist has reviewed the content. This is general education. Results vary.\n\nYou may save or print this PDF for your personal use.\n\nIf you need assistance, email therealaarkay@gmail.com and include your order reference: '+msg.order_id+'\n\nDo not reply with passwords, OTPs, private recovery codes or bank information.',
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

// Add the Calendar advanced service. Run this once to authorise the organiser.
function prepareCoaching(){
  var settings=Calendar.Calendars.get('primary');
  if(settings.conferenceProperties.allowedConferenceSolutionTypes.indexOf('hangoutsMeet')<0)
    throw Error('Google Meet is unavailable for this calendar.');
  if(MailApp.getRemainingDailyQuota()<2)throw Error('Insufficient email quota.');
  // Request the calendar event scope without creating a meeting.
  Calendar.Events.list('primary',{maxResults:1,fields:'kind'});
}
function validSession_(m){
  return ['live','test'].indexOf(m.mode)!==-1 &&
    (m.mode!=='test'||m.email==='therealaarkay@gmail.com') &&
    Object.keys(m).sort().join(',')==='answers,email,kind,mode,order_id,slot,state' &&
    Number.isSafeInteger(m.slot)&&m.slot>0&&m.slot<8640000000000000&&
    ['confirmed','review','cancelled'].indexOf(m.state)!==-1&&
    Array.isArray(m.answers)&&m.answers.length===(m.state==='confirmed'?5:0)&&
    m.answers.every(function(a){return typeof a==='string'&&a.length<80&&!/[\r\n]/.test(a);});
}
function meetLink_(event){
  if(!event||event.status==='cancelled')return '';
  var links=[event.hangoutLink];
  var entries=event.conferenceData&&event.conferenceData.entryPoints||[];
  entries.forEach(function(p){if(p.entryPointType==='video')links.push(p.uri);});
  return links.find(function(url){return typeof url==='string'&&/^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(url);})||'';
}
function meeting_(m,id){
  var event;
  try{
    event=Calendar.Events.insert({
      id:id,summary:(m.mode==='test'?'[TEST] ':'')+'Lean is Law • 1-on-1 coaching',
      description:'Order '+m.order_id,
      start:{dateTime:new Date(m.slot).toISOString()},
      end:{dateTime:new Date(m.slot+3600000).toISOString()},
      conferenceData:{createRequest:{requestId:id,conferenceSolutionKey:{type:'hangoutsMeet'}}}
    },'primary',{conferenceDataVersion:1});
  }catch(_){
    // A retry may find the original event even if the insert response was lost.
    event=Calendar.Events.get('primary',id);
  }
  for(var i=0;i<3&&event&&!meetLink_(event);i++){
    if(event.status==='cancelled')return {error:'meeting_failed'};
    var request=event.conferenceData&&event.conferenceData.createRequest;
    if(request&&request.status&&request.status.statusCode==='failure')return {error:'meeting_failed'};
    Utilities.sleep(700);
    event=Calendar.Events.get('primary',id);
  }
  if(!event)return {error:'calendar_error'};
  var link=meetLink_(event);
  return link?{link:link}:{error:'meeting_pending'};
}
function sessionMail_(m,props){
  var coach='therealaarkay@gmail.com';
  var id=hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,m.mode+m.order_id));
  var key='session_'+id;
  if((m.state!=='cancelled'&&props.getProperty(key+'_cancelled'))||props.getProperty(key+'_'+m.state)==='done')
    return reply_({ok:true,order_id:m.order_id,duplicate:true});
  var when=Utilities.formatDate(new Date(m.slot),'Asia/Kolkata','EEE, d MMM yyyy, h:mm a')+' IST (60 minutes)';
  var title=(m.mode==='test'?'[TEST] ':'')+'Lean is Law | ';
  var text='',extra='';
  if(m.state==='confirmed'){
    var meeting;
    try{meeting=meeting_(m,id);}catch(_){return reply_({ok:false,error:'calendar_error'});}
    if(meeting.error)return reply_({ok:false,error:meeting.error});
    title+='Your 1-on-1 is confirmed';
    text='Join your private coaching session on Google Meet\n'+meeting.link+'\n\nRhythm Kumar will discuss your habits and routine in this 60-minute educational session (₹499). He holds no formal personal training or nutrition certifications. No independently qualified trainer, dietitian or nutritionist has reviewed the content. The session excludes medical treatment, rehabilitation, clinical nutrition therapy and prescribed diets. Results vary.';
    var labels=['Goal','Experience','Training frequency','Training location','Focus'];
    extra='\n\n'+m.answers.map(function(a,i){return labels[i]+' — '+a;}).join('\n');
  }else if(m.state==='review'){
    title+='Your session needs a new time';
    text='We received your payment but could not reserve this hour. Please reply to arrange another time or request a refund. Do not pay again.';
  }else{
    title+='Session cancelled';
    text='Your booking was cancelled after a refund or payment dispute. Please reply if you need help.';
    try{Calendar.Events.remove('primary',id);}
    catch(e){if(!/not found|already.*deleted|gone/i.test(String(e)))throw e;}
  }
  text+='\n\n'+when+'\nOrder '+m.order_id;
  var flag=key+'_'+m.state;
  if(MailApp.getRemainingDailyQuota()<1)return reply_({ok:false,error:'mail_daily_limit'});
  if(!props.getProperty(flag)){
    try{MailApp.sendEmail({to:m.email,subject:title,body:text,name:'Lean is Law',replyTo:coach});}
    catch(_){return reply_({ok:false,error:'buyer_mail'});}
    props.setProperty(flag,'buyer');
  }
  try{MailApp.sendEmail({to:coach,subject:'[Coach] '+title,body:text+'\nCustomer '+m.email+extra,name:'Lean is Law'});}
  catch(_){return reply_({ok:false,error:'coach_mail'});}
  props.setProperty(flag,'done');
  return reply_({ok:true,order_id:m.order_id});
}
