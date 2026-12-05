/*
 * Shoeb & Fabbiha RSVP API: Cloudflare Worker + private D1 database.
 * Each attendee has a separate record. Never publish admin secrets or
 * attendee submissions to GitHub Pages.
 */
const ORIGIN = "https://shoey555.github.io";
const DEADLINE = "2027-02-20T23:59:59.000Z";
const MAX_PARTY = 15;
const HEADCOUNT_SESSION_DAYS = 30;
const ADMIN_SESSION_DAYS = 30;
function json(data,status=200,origin="") {
  const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff","Vary":"Origin"};
  if(origin===ORIGIN)headers["Access-Control-Allow-Origin"]=ORIGIN;
  return new Response(JSON.stringify(data),{status,headers});
}
function plain(x,max) {
  return typeof x==="string" ? x.trim().replace(/\s+/g," ").slice(0,max+1) : "";
}
function normalizePhone(phone) {
  const digits=phone.replace(/\D/g,"");
  if(digits.length<10 || digits.length>15)return "";
  if(digits.startsWith("00"))return digits.slice(2);
  if(digits.startsWith("0"))return "44"+digits.slice(1);
  return digits;
}
function validation(body) {
  if(!body || typeof body!=="object" || Array.isArray(body))throw Error("Invalid form.");
  if(body.companyWebsite)throw Error("Invalid form.");
  const attendance=body.attendance;
  const side=body.side;
  const contactName=plain(body.contactName,100);
  const phone=plain(body.phone,25);
  const normalizedPhone=normalizePhone(phone);
  const requirements=plain(body.requirements,900);
  if(attendance!=="yes"&&attendance!=="no")throw Error("Please confirm attendance.");
  if(side!=="Bride"&&side!=="Groom")throw Error("Please choose a family side.");
  if(contactName.length<2||contactName.length>100)throw Error("Please enter your full name.");
  if(phone.length>25||!normalizedPhone)throw Error("Please enter a valid contact number.");
  if(requirements.length>900)throw Error("Please shorten special requirements.");
  const names=Array.isArray(body.guestNames)?body.guestNames.map(x=>plain(x,100)):[];
  if(names.length>MAX_PARTY)throw Error("Please contact the hosts about larger family groups.");
  if(attendance==="yes"&&names.length===0)throw Error("Please enter all attending guests.");
  if(attendance==="no"&&names.length!==0)throw Error("Please remove names for a declined RSVP.");
  if(names.some(n=>n.length<2||n.length>100))throw Error("Every attendee needs a full name.");
  if(new Set(names.map(n=>n.toLocaleLowerCase())).size!==names.length)throw Error("Please enter each attendee only once.");
  if(attendance==="yes"&&!names.some(n=>n.toLocaleLowerCase()===contactName.toLocaleLowerCase()))
    throw Error("Please include the person completing this RSVP in the attending guest names.");
  return {attendance,side,contactName,phone,normalizedPhone,
    requirements:attendance==="yes"?requirements:"",names};
}
async function readBody(request) {
  const raw=await request.text();
  if(raw.length>12000)throw Error("The response is too large.");
  try{return JSON.parse(raw);}catch(e){throw Error("Invalid RSVP details.");}
}
function authorised(request,env) {
  const token=env.ADMIN_TOKEN||"";
  return token.length>=32 && request.headers.get("Authorization")==="Bearer "+token;
}
async function receive(request,env,origin) {
  if(new Date().toISOString()>DEADLINE)return json({ok:false,error:"The RSVP deadline has passed. Please contact the hosts."},403,origin);
  if(!env.DB)return json({ok:false,error:"RSVP service is not configured."},503,origin);
  const d=validation(await readBody(request)),id=crypto.randomUUID(),now=new Date().toISOString();
  // The unique (side, normalized phone) constraint blocks duplicate
  // submissions being counted twice. Hosts can correct entries privately.
  const household=env.DB.prepare("INSERT INTO rsvp_households "+
    "(id,side,attendance,contact_name,phone,phone_normalized,party_size,requirements,status,created_at) "+
    "VALUES (?,?,?,?,?,?,?,?,?,?)").bind(id,d.side,d.attendance,d.contactName,d.phone,d.normalizedPhone,
      d.names.length,d.requirements,"pending",now);
  const attendees=d.names.map((name,i)=>env.DB.prepare(
    "INSERT INTO rsvp_guests (id,household_id,full_name,guest_index) VALUES (?,?,?,?)"
  ).bind(crypto.randomUUID(),id,name,i+1));
  try{
    // D1 batch is transactional. The household + *each* name are committed
    // together or not at all, so the count always matches the stored names.
    await env.DB.batch([household,...attendees]);
  }catch(e){
    if(/unique|constraint/i.test(String(e)))return json({ok:false,error:
      "A response already exists for this number and family side. Please contact the hosts to update it."},409,origin);
    throw e;
  }
  return json({ok:true,receipt:id,headcount:d.names.length},201,origin);
}
// A limited, 30-day bearer credential lets the owner's installed iPhone app
// read aggregate counts without retaining the powerful ADMIN_TOKEN. The HMAC
// key changes when ADMIN_TOKEN is rotated, invalidating existing sessions.
function headcountSigningKey(env) {
  if(typeof env.ADMIN_TOKEN!=="string" || env.ADMIN_TOKEN.length<32)
    throw Error("Headcount access is not configured.");
  return crypto.subtle.importKey(
    "raw",new TextEncoder().encode("sf-rsvp-counts-v1:"+env.ADMIN_TOKEN),
    {name:"HMAC",hash:"SHA-256"},false,["sign","verify"]
  );
}
function toB64url(bytes) {
  let binary="";
  for(const value of bytes)binary+=String.fromCharCode(value);
  return btoa(binary).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
}
function fromB64url(str) {
  const value=str.replace(/-/g,"+").replace(/_/g,"/");
  const binary=atob(value+"=".repeat((4-value.length%4)%4));
  return Uint8Array.from(binary,ch=>ch.charCodeAt(0));
}
async function createHeadcountSession(env) {
  const expires=Date.now()+HEADCOUNT_SESSION_DAYS*24*60*60*1000;
  const payload={v:1,scope:"headcount",exp:expires,nonce:crypto.randomUUID()};
  const encoded=toB64url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature=new Uint8Array(await crypto.subtle.sign(
    "HMAC",await headcountSigningKey(env),new TextEncoder().encode(encoded)
  ));
  return {token:encoded+"."+toB64url(signature),expiresAt:new Date(expires).toISOString()};
}
async function authorisedHeadcount(request,env) {
  const auth=request.headers.get("Authorization")||"";
  if(!auth.startsWith("Bearer "))return false;
  const parts=auth.slice(7).split(".");
  if(parts.length!==2 || parts[0].length>512 || parts[1].length!==43 ||
     !/^[a-zA-Z0-9_-]+$/.test(parts[0]) || !/^[a-zA-Z0-9_-]+$/.test(parts[1]))
    return false;
  try {
    const key=await headcountSigningKey(env);
    const verified=await crypto.subtle.verify("HMAC",key,fromB64url(parts[1]),new TextEncoder().encode(parts[0]));
    if(!verified)return false;
    const payload=JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    return payload.v===1 && payload.scope==="headcount" &&
      Number.isFinite(payload.exp) && payload.exp>Date.now() &&
      payload.exp<=Date.now()+HEADCOUNT_SESSION_DAYS*24*60*60*1000;
  } catch(_) {return false;}
}
// A separate scoped admin session permits 30-day sign-in on the owner's own
// device without storing the master ADMIN_TOKEN in browser storage. Sessions
// become invalid when ADMIN_TOKEN rotates, and are never extended by refresh.
function adminSigningKey(env) {
  if(typeof env.ADMIN_TOKEN!=="string" || env.ADMIN_TOKEN.length<32)
    throw Error("Admin access is not configured.");
  return crypto.subtle.importKey(
    "raw",new TextEncoder().encode("sf-rsvp-admin-v1:"+env.ADMIN_TOKEN),
    {name:"HMAC",hash:"SHA-256"},false,["sign","verify"]
  );
}
async function createAdminSession(env) {
  const exp=Date.now()+ADMIN_SESSION_DAYS*24*60*60*1000;
  const payload={v:1,scope:"admin",exp,nonce:crypto.randomUUID()};
  const encoded=toB64url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature=new Uint8Array(await crypto.subtle.sign(
    "HMAC",await adminSigningKey(env),new TextEncoder().encode(encoded)
  ));
  return {token:encoded+"."+toB64url(signature),expiresAt:new Date(exp).toISOString()};
}
async function authorisedAdminSession(request,env) {
  const auth=request.headers.get("Authorization")||"";
  if(!auth.startsWith("Bearer "))return false;
  const parts=auth.slice(7).split(".");
  if(parts.length!==2 || parts[0].length>512 || parts[1].length!==43 ||
     !/^[A-Za-z0-9_-]+$/.test(parts[0]) ||
     !/^[A-Za-z0-9_-]+$/.test(parts[1]))return false;
  try {
    const verified=await crypto.subtle.verify(
      "HMAC",await adminSigningKey(env),fromB64url(parts[1]),
      new TextEncoder().encode(parts[0])
    );
    if(!verified)return false;
    const payload=JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    return payload.v===1 && payload.scope==="admin" &&
      Number.isFinite(payload.exp) && payload.exp>Date.now() &&
      payload.exp<=Date.now()+ADMIN_SESSION_DAYS*24*60*60*1000;
  } catch(_) {return false;}
}
async function authorisedAdmin(request,env) {
  return authorised(request,env) || await authorisedAdminSession(request,env);
}
// Count ONLY submitted database rows. Never expose names, phone numbers,
// family IDs, diet/accessibility notes, or any other personal information.
async function headcount(env,origin) {
  if(!env.DB)return json({ok:false,error:"Database not configured."},503,origin);
  const q=await env.DB.prepare(
    "SELECT side,attendance,status,COUNT(*) AS family_count,SUM(party_size) AS guest_count "+
    "FROM rsvp_households GROUP BY side,attendance,status"
  ).all();
  const totals={Groom:{submitted:0,verified:0,pending:0,declined:0,capacity:200},
    Bride:{submitted:0,verified:0,pending:0,declined:0,capacity:200}};
  for(const x of q.results||[]){
    if(x.status==="rejected"||!totals[x.side])continue;
    const t=totals[x.side];
    if(x.attendance==="no"){t.declined+=Number(x.family_count)||0;continue;}
    const guests=Number(x.guest_count)||0;
    t.submitted+=guests;
    if(x.status==="verified")t.verified+=guests;
    if(x.status==="pending")t.pending+=guests;
  }
  return json({ok:true,totals},200,origin);
}
async function dashboard(env,origin,issueAdminSession=false) {
  if(!env.DB)return json({ok:false,error:"Database not configured."},503,origin);
  const [f,g]=await Promise.all([
    env.DB.prepare("SELECT id,side,attendance,contact_name,phone,party_size,requirements,status,created_at FROM rsvp_households ORDER BY created_at DESC").all(),
    env.DB.prepare("SELECT household_id,full_name,guest_index FROM rsvp_guests ORDER BY guest_index").all()
  ]);
  const byId=new Map();
  for(const x of g.results||[]){
    if(!byId.has(x.household_id))byId.set(x.household_id,[]);
    byId.get(x.household_id).push(x.full_name);
  }
  const records=(f.results||[]).map(h=>({
    id:h.id,side:h.side,attendance:h.attendance,contactName:h.contact_name,phone:h.phone,
    count:h.party_size,guestNames:byId.get(h.id)||[],requirements:h.requirements,
    status:h.status,createdAt:h.created_at
  }));
  const totals={Groom:{submitted:0,verified:0,pending:0,declined:0,capacity:200},
    Bride:{submitted:0,verified:0,pending:0,declined:0,capacity:200}};
  for(const h of records) {
    if(h.status==="rejected")continue;
    const t=totals[h.side];
    if(!t)continue;
    if(h.attendance==="no"){t.declined++;continue;}
    t.submitted+=h.count;
    if(h.status==="verified")t.verified+=h.count;
    if(h.status==="pending")t.pending+=h.count;
  }
  // Only a master-token login may issue or renew a full-access session.
  // Ordinary signed-session refreshes cannot silently extend their expiry.
  const headcountSession=issueAdminSession?await createHeadcountSession(env):undefined;
  const adminSession=issueAdminSession?await createAdminSession(env):undefined;
  return json({ok:true,totals,records,...(headcountSession?{headcountSession}:{}),
    ...(adminSession?{adminSession}:{})},200,origin);
}
async function review(request,env,origin) {
  if(!env.DB)return json({ok:false,error:"Database not configured."},503,origin);
  const b=await readBody(request);
  if(typeof b.id!=="string"||!/^[0-9a-f-]{36}$/i.test(b.id)
    ||!["pending","verified","rejected"].includes(b.status))return json({ok:false,error:"Invalid review."},400,origin);
  const result=await env.DB.prepare("UPDATE rsvp_households SET status=? WHERE id=?").bind(b.status,b.id).run();
  return result.meta&&result.meta.changes?json({ok:true},200,origin):json({ok:false,error:"RSVP not found."},404,origin);
}
// Removing a family is an admin-only, permanent change. Both household and
// individual guest rows are deleted transactionally; counts derive from the
// remaining stored submissions, so they update automatically.
async function removeFamily(request,env,origin) {
  if(!env.DB)return json({ok:false,error:"Database not configured."},503,origin);
  const b=await readBody(request);
  if(!b||typeof b.id!=="string"||!/^[0-9a-f-]{36}$/i.test(b.id)
    ||typeof b.confirmName!=="string"||b.confirmName.length>100)
    return json({ok:false,error:"Invalid family removal request."},400,origin);
  const household=await env.DB.prepare(
    "SELECT contact_name FROM rsvp_households WHERE id=?"
  ).bind(b.id).first();
  if(!household)return json({ok:false,error:"Family RSVP not found."},404,origin);
  if(b.confirmName!==household.contact_name)
    return json({ok:false,error:"Family details have changed. Refresh and retry."},409,origin);
  const deleted=await env.DB.batch([
    env.DB.prepare("DELETE FROM rsvp_guests WHERE household_id=?").bind(b.id),
    env.DB.prepare("DELETE FROM rsvp_households WHERE id=? AND contact_name=?")
      .bind(b.id,household.contact_name)
  ]);
  if(!deleted[1]||!deleted[1].meta||!deleted[1].meta.changes)
    return json({ok:false,error:"Family RSVP not found."},404,origin);
  return json({ok:true,removed:true},200,origin);
}
export default {
  async fetch(request,env) {
    const origin=request.headers.get("Origin")||"";
    if(request.method==="OPTIONS"){
      if(origin!==ORIGIN)return new Response(null,{status:403});
      return new Response(null,{status:204,headers:{
        "Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"GET,POST,OPTIONS",
        "Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Max-Age":"3600",
        "Vary":"Origin"}});
    }
    if(origin!==ORIGIN)return json({ok:false,error:"Origin not permitted."},403);
    const path=new URL(request.url).pathname;
    try{
      if(path==="/api/rsvp"&&request.method==="POST")return await receive(request,env,origin);
      if(path==="/api/admin/rsvps"&&request.method==="GET"){
        const masterTokenLogin=authorised(request,env);
        if(!masterTokenLogin && !await authorisedAdminSession(request,env))
          return json({ok:false,error:"Admin login expired. Please sign in again."},401,origin);
        return await dashboard(env,origin,masterTokenLogin);
      }
      if(path==="/api/headcount"&&request.method==="GET"){
        if(!await authorisedHeadcount(request,env))
          return json({ok:false,error:"Headcount access expired or invalid. Please sign in again."},401,origin);
        return await headcount(env,origin);
      }
      if(path==="/api/admin/review"&&request.method==="POST"){
        if(!await authorisedAdmin(request,env))
          return json({ok:false,error:"Admin login expired. Please sign in again."},401,origin);
        return await review(request,env,origin);
      }
      if(path==="/api/admin/delete"&&request.method==="POST"){
        if(!await authorisedAdmin(request,env))
          return json({ok:false,error:"Admin login expired. Please sign in again."},401,origin);
        return await removeFamily(request,env,origin);
      }
      return json({ok:false,error:"Not found."},404,origin);
    }catch(e){
      if(/invalid|please|too large|shorten|attendee|response|family side/i.test(String(e.message||"")))
        return json({ok:false,error:e.message},400,origin);
      return json({ok:false,error:"Unable to save the RSVP right now. Please try again or contact the hosts."},500,origin);
    }
  }
};