// Supabase Dashboard > Project Settings > API から取得して設定してください。
const SUPABASE_URL = "https://mkalzbautgfuzixdlqlv.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_hUej-76G8W3iGkSXAKUcyA_UDE5tkRz";
const supabaseReady = SUPABASE_URL.startsWith("https://") && !SUPABASE_ANON_KEY.startsWith("YOUR_");
const db = supabaseReady ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const $ = (id) => document.getElementById(id);
let currentUser = null, currentProfile = null, activeLog = null, allLogs = [], allProfiles = [], authMode = "login", timerHandle = null;
const jst = (d = new Date()) => new Date(d.toLocaleString("en-US", {timeZone:"Asia/Tokyo"}));
const pad = n => String(n).padStart(2,"0");
const fmtDuration = ms => { const s=Math.max(0,Math.floor(ms/1000)); return `${pad(Math.floor(s/3600))}:${pad(Math.floor(s%3600/60))}:${pad(s%60)}`; };
const fmtHours = ms => { const m=Math.floor(Math.max(0,ms)/60000); return `${Math.floor(m/60)}時間${m%60}分`; };
const fmtTime = value => value ? new Date(value).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}) : "勤務中";
const localInput = value => { const d=new Date(value); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const jstMonthValue = (d=new Date()) => { const w=jstWallClock(d); return `${w.getUTCFullYear()}-${pad(w.getUTCMonth()+1)}`; };
const toast = msg => { $("toast").textContent=msg; $("toast").classList.add("show"); setTimeout(()=>$("toast").classList.remove("show"),2600); };
const escapeHtml = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function jstWallClock(date) { return new Date(date.getTime() + 9*60*60*1000); }
function dayStart(date) { const wall=jstWallClock(date); wall.setUTCHours(4,0,0,0); if(date.getTime()+9*60*60*1000 < wall.getTime()) wall.setUTCDate(wall.getUTCDate()-1); return new Date(wall.getTime()-9*60*60*1000); }
function periodBounds(type, monthValue) {
  const now=new Date();
  if(type==="week"){ const wall=jstWallClock(dayStart(now)); const day=(wall.getUTCDay()+6)%7; wall.setUTCDate(wall.getUTCDate()-day); wall.setUTCHours(4,0,0,0); const end=new Date(wall); end.setUTCDate(end.getUTCDate()+7); return [new Date(wall.getTime()-9*60*60*1000),new Date(end.getTime()-9*60*60*1000)]; }
  if(type==="month"){ const [y,m]=(monthValue||jstMonthValue(now)).split("-").map(Number); return [new Date(Date.UTC(y,m-1,1,-5)),new Date(Date.UTC(y,m,1,-5))]; }
  return [new Date(0),new Date(8640000000000000)];
}
function splitLog(log, bounds) {
  if(!log.end_at) return [];
  const start=new Date(log.start_at), end=new Date(log.end_at); if(end<=start) return [];
  const pieces=[]; let cursor=new Date(start);
  while(cursor<end){ let boundary=new Date(cursor); boundary.setHours(4,0,0,0); if(boundary<=cursor) boundary.setDate(boundary.getDate()+1); const next=new Date(Math.min(end,boundary)); const bucket=dayStart(cursor); if(next>bounds[0] && cursor<bounds[1]){const a=new Date(Math.max(cursor,bounds[0])),b=new Date(Math.min(next,bounds[1])); if(b>a) pieces.push({day:bucket,ms:b-a});} cursor=next; }
  return pieces;
}
function aggregate(logs, bounds) {
  const byUser=new Map();
  for(const p of allProfiles) byUser.set(p.id,{id:p.id,name:p.display_name||"ユーザー",ms:0,days:new Set(),online:false});
  for(const l of logs){ const u=byUser.get(l.user_id); if(!u) continue; if(!l.end_at){u.online=true;continue;} for(const piece of splitLog(l,bounds)){u.ms+=piece.ms;u.days.add(new Date(piece.day.getTime()+9*60*60*1000).toISOString().slice(0,10));} }
  return [...byUser.values()].map(u=>({...u,days:u.days.size,average:u.days.size?u.ms/u.days.size:0})).sort((a,b)=>b.ms-a.ms);
}
async function notify(action, logId) {
  try { const {data:{session}}=await db.auth.getSession(); if(!session) return; const r=await fetch(`${SUPABASE_URL}/functions/v1/notify-attendance`,{method:"POST",headers:{Authorization:`Bearer ${session.access_token}`,"Content-Type":"application/json",apikey:SUPABASE_ANON_KEY},body:JSON.stringify({action,log_id:logId})}); if(!r.ok) console.warn("Notification failed",await r.text()); }
  catch(e){console.warn("Notification error",e);}
}
async function loadProfile(){const {data,error}=await db.from("profiles").select("*").eq("id",currentUser.id).single();if(error)throw error;currentProfile=data;}
async function loadData(){
  const [logs,profiles]=await Promise.all([db.from("work_logs").select("*").order("start_at",{ascending:false}),db.from("profiles").select("id,display_name").order("display_name")]);
  if(logs.error)throw logs.error;if(profiles.error)throw profiles.error;
  allLogs=logs.data;allProfiles=profiles.data;
  activeLog=allLogs.find(x=>x.user_id===currentUser.id&&!x.end_at)||null;
  renderAttendance();renderDashboard();
}
function renderAttendance(){
  $("side-name").textContent=currentProfile.display_name;$("header-name").textContent=currentProfile.display_name;$("avatar").textContent=(currentProfile.display_name||"U").slice(0,1);$("side-email").textContent=currentUser.email;
  $("today-label").textContent=new Date().toLocaleDateString("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"long",day:"numeric",weekday:"long"});
  $("status-pill").textContent=activeLog?"勤務中":"未ログイン";$("status-pill").className=`pill ${activeLog?"online":"idle"}`;
  $("start-btn").classList.toggle("hidden",!!activeLog);$("end-btn").classList.toggle("hidden",!activeLog);
  $("status-detail").textContent=activeLog?`始業時刻：${fmtTime(activeLog.start_at)}（終業するまで勤務中として扱います）`:"ゲームを開始するときに始業してください。";
  updateTimer();
  const month=$("history-month").value;const list=allLogs.filter(l=>l.user_id===currentUser.id&&(!month||jstMonthValue(new Date(l.start_at))===month));
  $("history-body").innerHTML=list.length?list.map(l=>`<tr><td>${escapeHtml(new Date(l.start_at).toLocaleDateString("ja-JP",{timeZone:"Asia/Tokyo"}))}</td><td>${fmtTime(l.start_at)}</td><td>${fmtTime(l.end_at)}</td><td>${l.break_minutes||0}分</td><td><strong>${l.end_at?fmtHours(new Date(l.end_at)-new Date(l.start_at)):"—"}</strong></td><td><div class="row-actions"><button class="mini-btn" data-edit="${l.id}">編集</button><button class="mini-btn delete" data-delete="${l.id}">削除</button></div></td></tr>`).join(""):`<tr><td colspan="6" class="empty">勤怠記録はありません。</td></tr>`;
  $("history-body").querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>openEdit(b.dataset.edit));
  $("history-body").querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>deleteLog(b.dataset.delete));
}
function updateTimer(){if(timerHandle)clearInterval(timerHandle);const tick=()=>{$("live-timer").textContent=activeLog?fmtDuration(Date.now()-new Date(activeLog.start_at).getTime()):"00:00:00";};tick();if(activeLog)timerHandle=setInterval(tick,1000);}
function renderDashboard(){
  const type=$("period-select").value, month=$("dashboard-month").value;const bounds=periodBounds(type,month);const rows=aggregate(allLogs,bounds);
  const total=rows.reduce((a,b)=>a+b.ms,0), days=rows.reduce((a,b)=>a+b.days,0), online=allLogs.filter(l=>!l.end_at).length;
  $("stat-total").textContent=fmtHours(total);$("stat-online").textContent=online+"人";$("stat-users").textContent=allProfiles.length+"人";$("stat-average").textContent=fmtHours(days?total/days:0);
  $("ranking-period-label").textContent=type==="all"?"累計":type==="week"?"今週":month+" の集計";
  $("ranking-body").innerHTML=rows.map((u,i)=>`<tr><td class="rank">#${i+1}</td><td><strong>${escapeHtml(u.name)}</strong></td><td><strong>${fmtHours(u.ms)}</strong></td><td>${u.days}日</td><td>${fmtHours(u.average)}</td><td class="${u.online?"state-online":"state-offline"}">${u.online?"● 勤務中":"● 未勤務"}</td></tr>`).join("")||`<tr><td colspan="6" class="empty">ユーザーがいません。</td></tr>`;
}
async function refresh(){try{await loadData();}catch(e){toast("データ取得に失敗しました: "+e.message);}}
async function startWork(){
  const {data,error}=await db.from("work_logs").insert({user_id:currentUser.id,start_at:new Date().toISOString()}).select().single();
  if(error){toast(error.message.includes("one_active")?"すでに勤務中です。":"始業に失敗しました: "+error.message);return;}
  activeLog=data;await refresh();await notify("start",data.id);toast("始業を記録しました");
}
async function endWork(minutes){
  if(!activeLog)return;
  const {data,error}=await db.from("work_logs").update({end_at:new Date().toISOString(),break_minutes:minutes}).eq("id",activeLog.id).select().single();
  if(error){toast("終業に失敗しました: "+error.message);return;}
  activeLog=null;await refresh();await notify("end",data.id);toast("終業を記録しました");
}
function openEdit(id){const l=allLogs.find(x=>x.id===id);if(!l)return;$("edit-id").value=id;$("edit-start").value=localInput(l.start_at);$("edit-end").value=l.end_at?localInput(l.end_at):"";$("edit-break").value=l.break_minutes||0;$("edit-dialog").showModal();}
async function saveEdit(){const id=$("edit-id").value,start=new Date($("edit-start").value),end=$("edit-end").value?new Date($("edit-end").value):null,br=Number($("edit-break").value||0);if(!Number.isFinite(start.getTime())||(end&&end<=start)||br<0||!Number.isInteger(br)){toast("入力内容を確認してください");return;}const {error}=await db.from("work_logs").update({start_at:start.toISOString(),end_at:end?end.toISOString():null,break_minutes:br}).eq("id",id);if(error){toast("更新できません: "+error.message);return;}$("edit-dialog").close();await refresh();toast("勤怠を更新しました");}
async function deleteLog(id){if(!confirm("この勤怠記録を完全に削除します。よろしいですか？"))return;const {error}=await db.from("work_logs").delete().eq("id",id);if(error){toast("削除できません: "+error.message);return;}await refresh();toast("記録を削除しました");}
function showApp(){ $("auth-screen").classList.add("hidden");$("app-screen").classList.remove("hidden");}
function showAuth(){ $("app-screen").classList.add("hidden");$("auth-screen").classList.remove("hidden"); }
async function boot(){if(!supabaseReady){$("auth-message").textContent="app.js の SUPABASE_URL と SUPABASE_ANON_KEY を設定してください。";return;}const {data:{session}}=await db.auth.getSession();if(session){currentUser=session.user;try{await loadProfile();showApp();await loadData();}catch(e){toast(e.message);}}}
function setAuthView(mode){
  authMode=mode;
  const isForgot=mode==="forgot", isReset=mode==="reset";
  $("auth-form").classList.toggle("hidden",isReset);
  $("reset-password-form").classList.toggle("hidden",!isReset);
  $("forgot-password-btn").classList.toggle("hidden",isForgot||isReset||mode==="signup");
  $("back-to-login").classList.toggle("hidden",mode==="login"||mode==="signup");
  $("tabs").classList.toggle("hidden",isForgot||isReset);
  $("name-field").classList.toggle("hidden",mode!=="signup");
  $("password-field").classList.toggle("hidden",isForgot);
  $("auth-password").required=!isForgot;
  $("auth-submit").textContent=mode==="signup"?"アカウントを作成":isForgot?"再設定メールを送信":"ログイン";
  $("auth-message").textContent="";
}
document.querySelectorAll("[data-auth-tab]").forEach(b=>b.onclick=()=>setAuthView(b.dataset.authTab));
$("forgot-password-btn").onclick=()=>setAuthView("forgot");
$("back-to-login").onclick=()=>setAuthView("login");

$("auth-form").onsubmit=async e=>{
  e.preventDefault();
  if(!db){$("auth-message").textContent="Supabaseの接続情報が未設定です。";return;}
  const email=$("auth-email").value.trim(),password=$("auth-password").value;
  if(authMode==="forgot"){
    const redirectTo=`${window.location.origin}${window.location.pathname}`;
    const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo});
    $("auth-message").textContent=error?`メールを送信できませんでした: ${error.message}`:"パスワード再設定メールを送信しました。メール内のリンクを開いてください。";
    return;
  }
  if(authMode==="signup"){
    const name=$("auth-name").value.trim();
    if(!name){$("auth-message").textContent="表示名を入力してください。";return;}
    const {data,error}=await db.auth.signUp({email,password,options:{data:{display_name:name}}});
    if(error){$("auth-message").textContent=error.message;return;}
    if(!data.session){$("auth-message").textContent="確認メールを送信しました。メール内のリンクから認証後、ログインしてください。";return;}
    currentUser=data.user;
  }else{
    const {data,error}=await db.auth.signInWithPassword({email,password});
    if(error){$("auth-message").textContent=error.message;return;}
    currentUser=data.user;
  }
  try{await loadProfile();showApp();await loadData();}catch(err){$("auth-message").textContent=err.message;}
};

$("reset-password-form").onsubmit=async e=>{
  e.preventDefault();
  const password=$("new-password").value, confirm=$("confirm-password").value;
  if(password.length<6){$("auth-message").textContent="パスワードは6文字以上にしてください。";return;}
  if(password!==confirm){$("auth-message").textContent="確認用パスワードが一致しません。";return;}
  const {error}=await db.auth.updateUser({password});
  if(error){$("auth-message").textContent=`変更できませんでした: ${error.message}`;return;}
  $("auth-message").textContent="パスワードを変更しました。新しいパスワードでログインできます。";
  $("reset-password-form").classList.add("hidden");
  $("back-to-login").classList.remove("hidden");
  await db.auth.signOut();
  setAuthView("login");
  $("auth-message").textContent="パスワードを変更しました。新しいパスワードでログインしてください。";
};
$("logout-btn").onclick=async()=>{await db.auth.signOut();currentUser=null;showAuth();};
$("start-btn").onclick=startWork;$("end-btn").onclick=()=>$("end-dialog").showModal();$("cancel-end").onclick=()=>$("end-dialog").close();
$("end-form").onsubmit=async e=>{e.preventDefault();const n=Number($("break-minutes").value);if(!Number.isInteger(n)||n<0){toast("休憩時間は0以上の整数で入力してください");return;}$("end-dialog").close();await endWork(n);};
$("cancel-edit").onclick=()=>$("edit-dialog").close();$("edit-form").onsubmit=async e=>{e.preventDefault();await saveEdit();};
$("history-month").value=jstMonthValue();$("history-month").onchange=renderAttendance;
$("period-select").onchange=()=>{$("dashboard-month").classList.toggle("hidden",$("period-select").value!=="month");renderDashboard();};
$("dashboard-month").value=jstMonthValue();$("dashboard-month").onchange=renderDashboard;
document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{document.querySelectorAll("[data-page]").forEach(x=>x.classList.toggle("active",x===b));$("page-attendance").classList.toggle("hidden",b.dataset.page!=="attendance");$("page-dashboard").classList.toggle("hidden",b.dataset.page!=="dashboard");$("page-title").textContent=b.dataset.page==="attendance"?"勤怠管理":"ダッシュボード";if(b.dataset.page==="dashboard")renderDashboard();});
if(supabaseReady){
  db.auth.onAuthStateChange(async(event,session)=>{
    if(event==="PASSWORD_RECOVERY"){showAuth();setAuthView("reset");}
    else if(!session){currentUser=null;showAuth();}
  });
}
boot();
