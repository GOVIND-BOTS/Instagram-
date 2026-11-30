const express=require("express");
const crypto=require("crypto");
const nodemailer=require("nodemailer");

module.exports=function({pool,bcrypt,setCookie,auth,upload,mediaUpload}){
const router=express.Router();
const hashOtp=value=>crypto.createHmac("sha256",process.env.OTP_SECRET||process.env.JWT_SECRET||"local-only").update(String(value)).digest("hex");
const makeOtp=()=>String(crypto.randomInt(0,1000000)).padStart(6,"0");
const validEmail=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const validPhone=value=>/^\+[1-9]\d{7,14}$/.test(value);
async function deliverOtp(kind,destination,code,purpose){
const label=purpose==="signup"?"verify your Govindreels account":"reset your Govindreels password";
if(kind==="email"){
if(!process.env.SMTP_HOST||!process.env.SMTP_USER||!process.env.SMTP_PASS||!process.env.SMTP_FROM)throw Object.assign(new Error("Email OTP is not configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM in Render."),{status:503});
const transporter=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:String(process.env.SMTP_SECURE||"false")==="true",auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}});
await transporter.sendMail({from:process.env.SMTP_FROM,to:destination,subject:"Your Govindreels verification code",text:"Your code to "+label+" is "+code+". It expires in 10 minutes. Do not share this code."});
return;
}
if(!process.env.TWILIO_ACCOUNT_SID||!process.env.TWILIO_AUTH_TOKEN||!process.env.TWILIO_PHONE_NUMBER)throw Object.assign(new Error("SMS OTP is not configured. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_PHONE_NUMBER in Render."),{status:503});
const endpoint="https://api.twilio.com/2010-04-01/Accounts/"+process.env.TWILIO_ACCOUNT_SID+"/Messages.json";
const body=new URLSearchParams({To:destination,From:process.env.TWILIO_PHONE_NUMBER,Body:"Your Govindreels code to "+label+" is "+code+". It expires in 10 minutes."});
const response=await fetch(endpoint,{method:"POST",headers:{Authorization:"Basic "+Buffer.from(process.env.TWILIO_ACCOUNT_SID+":"+process.env.TWILIO_AUTH_TOKEN).toString("base64"),"Content-Type":"application/x-www-form-urlencoded"},body});
if(!response.ok){const detail=await response.text();throw Object.assign(new Error("SMS delivery failed. Check Twilio settings and verified destination."),{status:502,detail});}
}
async function issueOtp(kind,destination,purpose,extra){
const recent=await pool.query("SELECT 1 FROM auth_otps WHERE destination=$1 AND purpose=$2 AND created_at>NOW()-INTERVAL '45 seconds' LIMIT 1",[destination,purpose]);
if(recent.rowCount)throw Object.assign(new Error("Please wait 45 seconds before requesting another code."),{status:429});
const code=makeOtp();
await pool.query("DELETE FROM auth_otps WHERE destination=$1 AND purpose=$2",[destination,purpose]);
await pool.query("INSERT INTO auth_otps(destination,contact_type,purpose,otp_hash,expires_at,attempts,payload) VALUES($1,$2,$3,$4,NOW()+INTERVAL '10 minutes',0,$5)",[destination,kind,purpose,hashOtp(code),extra||{}]);
try{await deliverOtp(kind,destination,code,purpose);}catch(e){await pool.query("DELETE FROM auth_otps WHERE destination=$1 AND purpose=$2",[destination,purpose]);throw e;}
}
async function consumeOtp(destination,purpose,code){
const r=await pool.query("SELECT * FROM auth_otps WHERE destination=$1 AND purpose=$2 AND expires_at>NOW() ORDER BY created_at DESC LIMIT 1",[destination,purpose]);
const row=r.rows[0];
if(!row)throw Object.assign(new Error("OTP expired or not found. Request a new code."),{status:400});
if(row.attempts>=5){await pool.query("DELETE FROM auth_otps WHERE id=$1",[row.id]);throw Object.assign(new Error("Too many incorrect attempts. Request a new code."),{status:429});}
if(hashOtp(code)!==row.otp_hash){await pool.query("UPDATE auth_otps SET attempts=attempts+1 WHERE id=$1",[row.id]);throw Object.assign(new Error("Incorrect OTP."),{status:400});}
await pool.query("DELETE FROM auth_otps WHERE id=$1",[row.id]);
return row;
}
router.post("/register",async(req,res,next)=>{try{
const username=String(req.body.username||"").trim().toLowerCase(),name=String(req.body.name||"").trim(),password=String(req.body.password||""),kind=String(req.body.contact_type||""),destination=String(kind==="email"?req.body.email:req.body.phone||"").trim().toLowerCase();
if(!/^[a-z0-9_.]{3,30}$/.test(username))return res.status(400).json({error:"Username must be 3–30 letters, numbers, dots or underscores."});
if(name.length<2||name.length>80)return res.status(400).json({error:"Enter your name."});
if(password.length<8)return res.status(400).json({error:"Password must be at least 8 characters."});
if(!["email","phone"].includes(kind))return res.status(400).json({error:"Choose email or phone verification."});
if(kind==="email"&&!validEmail(destination))return res.status(400).json({error:"Enter a valid email address."});
if(kind==="phone"&&!validPhone(destination))return res.status(400).json({error:"Enter phone in international format, for example +919876543210."});
const exists=await pool.query("SELECT 1 FROM users WHERE username=$1 OR ($2='email' AND lower(email)=lower($3)) OR ($2='phone' AND phone=$3)",[username,kind,destination]);
if(exists.rowCount)return res.status(409).json({error:"Username or contact is already registered."});
const hash=await bcrypt.hash(password,12);
const payload={username,name,password_hash:hash};
await issueOtp(kind,destination,"signup",payload);
res.status(200).json({otp_sent:true,contact_type:kind,destination:kind==="email"?destination:destination.replace(/\d(?=\d{4})/g,"•"),message:"Verification code sent."});
}catch(e){next(e);}});
router.post("/verify",async(req,res,next)=>{try{
const destination=String(req.body.destination||"").trim().toLowerCase(),code=String(req.body.otp||"").trim();
const row=await consumeOtp(destination,"signup",code),p=row.payload||{};
const r=await pool.query("INSERT INTO users(username,name,password_hash,email,phone,contact_verified) VALUES($1,$2,$3,$4,$5,TRUE) RETURNING id,username,name,bio,avatar_url,email,phone,contact_verified",[p.username,p.name,p.password_hash,row.contact_type==="email"?destination:null,row.contact_type==="phone"?destination:null]);
setCookie(res,r.rows[0]);res.status(201).json({user:r.rows[0]});
}catch(e){if(e.code==="23505")return res.status(409).json({error:"Username or contact is already registered."});next(e);}});
router.post("/resend",async(req,res,next)=>{try{
const destination=String(req.body.destination||"").trim().toLowerCase(),purpose=String(req.body.purpose||"signup");
const r=await pool.query("SELECT contact_type,payload FROM auth_otps WHERE destination=$1 AND purpose=$2 AND created_at>NOW()-INTERVAL '45 seconds' ORDER BY created_at DESC LIMIT 1",[destination,purpose]);
if(r.rowCount)return res.status(429).json({error:"Please wait before requesting another code."});
const prev=await pool.query("SELECT contact_type,payload FROM auth_otps WHERE destination=$1 AND purpose=$2 ORDER BY created_at DESC LIMIT 1",[destination,purpose]);
if(!prev.rowCount)return res.status(400).json({error:"Start the verification process again."});
await issueOtp(prev.rows[0].contact_type,destination,purpose,prev.rows[0].payload);
res.json({ok:true,message:"A new code has been sent."});
}catch(e){next(e);}});
router.post("/forgot",async(req,res,next)=>{try{
const identity=String(req.body.identity||"").trim().toLowerCase();
const r=await pool.query("SELECT id,email,phone FROM users WHERE username=$1 OR lower(email)=lower($1) OR phone=$1 LIMIT 1",[identity]);
if(!r.rowCount)return res.json({ok:true,message:"If the account exists, a reset code has been sent to its registered contact."});
const u=r.rows[0],kind=u.email?"email":"phone",destination=u.email||u.phone;
if(!destination)return res.status(400).json({error:"This account has no verified recovery contact. Contact support."});
await issueOtp(kind,destination,"reset",{user_id:u.id});
const masked=kind==="email"?destination.replace(/^(.).+(@.+)$/,"$1•••$2"):destination.replace(/\d(?=\d{4})/g,"•");
res.json({ok:true,contact_type:kind,masked_destination:masked,message:"If the account exists, a reset code has been sent to its registered contact."});
}catch(e){next(e);}});
router.post("/reset",async(req,res,next)=>{try{
const identity=String(req.body.identity||"").trim().toLowerCase(),code=String(req.body.otp||"").trim(),password=String(req.body.password||"");
if(password.length<8)return res.status(400).json({error:"New password must be at least 8 characters."});
const account=await pool.query("SELECT id,email,phone FROM users WHERE username=$1 OR lower(email)=lower($1) OR phone=$1 LIMIT 1",[identity]);
if(!account.rowCount)return res.status(400).json({error:"Invalid or expired reset code."});
const destination=account.rows[0].email||account.rows[0].phone;
const row=await consumeOtp(destination,"reset",code),p=row.payload||{};
if(!p.user_id||Number(p.user_id)!==Number(account.rows[0].id))return res.status(400).json({error:"Reset session expired. Start again."});
const hash=await bcrypt.hash(password,12);
await pool.query("UPDATE users SET password_hash=$1 WHERE id=$2",[hash,p.user_id]);
res.json({ok:true,message:"Password updated. Log in with your new password."});
}catch(e){next(e);}});
router.put("/profile",auth,async(req,res,next)=>{try{
const name=String(req.body.name||"").trim(),bio=String(req.body.bio||"").trim().slice(0,180);
if(name.length<2||name.length>80)return res.status(400).json({error:"Name must contain 2–80 characters."});
const r=await pool.query("UPDATE users SET name=$1,bio=$2 WHERE id=$3 RETURNING id,username,name,bio,avatar_url,email,phone",[name,bio,req.user.id]);
res.json({user:r.rows[0]});
}catch(e){next(e);}});
router.post("/avatar",auth,upload.single("avatar"),async(req,res,next)=>{try{
if(!req.file||!req.file.mimetype.startsWith("image/"))return res.status(400).json({error:"Choose a profile photo."});
const media=await mediaUpload(req.file);
const r=await pool.query("UPDATE users SET avatar_url=$1 WHERE id=$2 RETURNING id,username,name,bio,avatar_url",[media.url,req.user.id]);
res.json({user:r.rows[0]});
}catch(e){next(e);}});
return router;
};