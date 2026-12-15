import { firebaseConfigured } from "./firebase-config.js";

const DEFAULTS = [
  ["expense-food","expense","餐飲"],["expense-transport","expense","交通"],["expense-study","expense","學習"],
  ["expense-entertainment","expense","娛樂"],["expense-living","expense","生活"],
  ["income-allowance","income","零用錢"],["income-work","income","打工"],["income-scholarship","income","獎學金"],
].map(([id,type,name])=>({id,type,name,isDefault:true,active:true}));
const COLORS=["#242424","#555555","#777777","#999999","#bdbdbd","#d2d2d2","#404040","#888888"];
const MAX_PHOTO_BASE64=700*1024, MAX_PHOTO_BYTES=537600, MAX_AMOUNT=999999999;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const state={user:null,store:null,mode:"firebase",view:"overview",period:"month",focus:"",rows:[],categories:[],filter:"all",stopRows:null,stopCats:null,detailId:null,draftId:null,pendingPhoto:null,removePhoto:false,hasPhoto:false,toastTimer:null,startToken:0,firebaseClient:null,authUnsubscribe:null};
const fmtMoney=new Intl.NumberFormat("zh-TW",{maximumFractionDigits:0});
const dateFmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit"});
state.focus=todayKey();

function todayKey(){const p=Object.fromEntries(dateFmt.formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;}
function key(y,m,d){return String(y).padStart(4,"0")+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0");}
function parts(k){const [year,month,day]=k.split("-").map(Number);return{year,month,day};}
function addDays(k,n){const p=parts(k),d=new Date(Date.UTC(p.year,p.month-1,p.day+n));return key(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate());}
function addMonths(k,n){const p=parts(k),d=new Date(Date.UTC(p.year,p.month-1+n,1));return key(d.getUTCFullYear(),d.getUTCMonth()+1,1);}
function addYears(k,n){const p=parts(k);return key(p.year+n,1,1);}
function validDate(k){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(k||"");if(!m)return false;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3];}
function bounds(){const p=parts(state.focus);if(state.period==="day")return{start:state.focus,end:state.focus};if(state.period==="year")return{start:key(p.year,1,1),end:key(p.year,12,31)};return{start:key(p.year,p.month,1),end:key(p.year,p.month,new Date(Date.UTC(p.year,p.month,0)).getUTCDate())};}
function periodLabel(k=state.focus){const p=parts(k);return state.period==="day"?p.month+" 月 "+p.day+" 日":state.period==="year"?p.year+" 年":p.year+" 年 "+p.month+" 月";}
function monthLabel(k){const p=parts(k);return p.year+" 年 "+p.month+" 月";}
function fullDate(k){const p=parts(k),d=new Date(Date.UTC(p.year,p.month-1,p.day)),week=["星期日","星期一","星期二","星期三","星期四","星期五","星期六"][d.getUTCDay()];return p.year+" 年 "+p.month+" 月 "+p.day+" 日・"+week;}
function cash(n){return "NT$ "+fmtMoney.format(Math.abs(Number(n)||0));}
function signed(r){return (r.type==="income"?"+ ":"− ")+cash(r.amountTwd);}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function toast(text){const e=$("#toast");e.textContent=text;e.classList.add("is-visible");clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>e.classList.remove("is-visible"),2800);}
function errorText(e){if(!e)return"發生未預期的錯誤，請稍後再試。";if(e.code==="auth/unauthorized-domain")return"網站網址尚未加入 Firebase Authentication 授權網域。";if(e.code==="auth/popup-blocked")return"瀏覽器封鎖登入視窗，請允許彈出視窗後重試。";if(e.code==="auth/popup-closed-by-user")return"登入視窗已關閉。需要時可再次登入。";if(e.code==="permission-denied")return"Firebase 規則拒絕此操作，請確認已部署 firestore.rules。";if(e.code==="unavailable"||!navigator.onLine)return"目前無法連線，請檢查網路後重試。";return e.message||"發生未預期的錯誤，請稍後再試。";}
function categoryLabel(id){return state.categories.find(c=>c.id===id)?.name||"已移除類別";}

function sampleRows(){
  const t=todayKey(), dates=[t,addDays(t,-1),addDays(t,-2),addDays(t,-3),addDays(t,-4),addDays(t,-5),addDays(t,-6),addDays(t,-7)];
  return[
    {id:"demo-food",type:"expense",amountTwd:4300,categoryId:"expense-food",transactionDate:dates[0],description:"餐飲與午餐",createdAt:Date.now()-1000},
    {id:"demo-transit",type:"expense",amountTwd:2150,categoryId:"expense-transport",transactionDate:dates[1],description:"交通與月票",createdAt:Date.now()-2000},
    {id:"demo-study",type:"expense",amountTwd:1840,categoryId:"expense-study",transactionDate:dates[2],description:"課堂參考書",createdAt:Date.now()-3000},
    {id:"demo-life",type:"expense",amountTwd:1230,categoryId:"expense-living",transactionDate:dates[3],description:"日常用品",createdAt:Date.now()-4000},
    {id:"demo-fun",type:"expense",amountTwd:720,categoryId:"expense-entertainment",transactionDate:dates[4],description:"電影票",createdAt:Date.now()-5000},
    {id:"demo-work",type:"income",amountTwd:10000,categoryId:"income-work",transactionDate:dates[5],description:"校園打工薪資",createdAt:Date.now()-6000},
    {id:"demo-pocket",type:"income",amountTwd:6000,categoryId:"income-allowance",transactionDate:dates[6],description:"本月生活費",createdAt:Date.now()-7000},
    {id:"demo-scholarship",type:"income",amountTwd:2000,categoryId:"income-scholarship",transactionDate:dates[7],description:"獎學金",createdAt:Date.now()-8000},
  ];
}
function demoStore(){
  let rows;try{rows=JSON.parse(localStorage.getItem("finote-demo-v1")||"null")||sampleRows();}catch{rows=sampleRows();}
  if(!localStorage.getItem("finote-demo-v1"))localStorage.setItem("finote-demo-v1",JSON.stringify(rows));
  let cats=DEFAULTS.map(c=>({...c}));const photos=new Map();const emit=(fn,data)=>queueMicrotask(()=>fn(data));
  return{
    ensure:async()=>{},
    watchCats:(fn)=>{emit(fn,cats);return()=>{};},
    watchRows:(start,end,fn)=>{emit(fn,rows.filter(r=>r.transactionDate>=start&&r.transactionDate<=end));return()=>{};},
    getRow:async id=>rows.find(r=>r.id===id)||null,getPhoto:async id=>photos.get(id)||null,
    save:async(data,id,photo,remove)=>{const old=id&&rows.find(r=>r.id===id),rid=id||"demo-"+crypto.randomUUID();rows=[{...data,id:rid,createdAt:old?.createdAt||Date.now()},...rows.filter(r=>r.id!==rid)];localStorage.setItem("finote-demo-v1",JSON.stringify(rows));if(photo)photos.set(rid,photo);else if(remove)photos.delete(rid);return rid;},
    remove:async id=>{rows=rows.filter(r=>r.id!==id);photos.delete(id);localStorage.setItem("finote-demo-v1",JSON.stringify(rows));},
    saveCat:async({id,name,type})=>{if(id)cats=cats.map(c=>c.id===id?{...c,name}:c);else cats.push({id:"custom-"+crypto.randomUUID(),name,type,isDefault:false,active:true});return cats;},
    removeCat:async id=>{const c=cats.find(x=>x.id===id);if(c?.isDefault)throw Error("預設類別不可刪除。");if(rows.some(r=>r.categoryId===id))throw Error("此類別仍有紀錄使用，請先改派紀錄。");cats=cats.filter(x=>x.id!==id);}
  };
}

function updatePeriodInputs(){
  const p=parts(state.focus);
  for(const input of [$("#period-value"),$("#records-period-value")]){
    if(state.period==="day"){input.type="date";input.value=state.focus;}
    else if(state.period==="year"){input.type="number";input.min="2000";input.max="2100";input.value=String(p.year);}
    else{input.type="month";input.value=p.year+"-"+String(p.month).padStart(2,"0");}
  }
  $("#period-mode").value=state.period;$("#records-period-mode").value=state.period;
  $$("[data-overview-period]").forEach(b=>b.classList.toggle("is-active",b.dataset.overviewPeriod===state.period));
}
function changePeriod(mode,value){
  state.period=mode;
  if(value){if(mode==="day"&&validDate(value))state.focus=value;else if(mode==="month"&&/^\d{4}-\d{2}$/.test(value))state.focus=value+"-01";else if(mode==="year"&&/^\d{4}$/.test(value))state.focus=value+"-01-01";}
  updatePeriodInputs();subscribeRows();renderAll();
}
function subscribeRows(){
  if(!state.store)return;state.stopRows?.();const b=bounds();
  state.stopRows=state.store.watchRows(b.start,b.end,rows=>{state.rows=rows;renderAll();},e=>toast(errorText(e)));
}
function startApp(user,mode,store){
  state.stopRows?.();state.stopCats?.();state.user=user;state.mode=mode;state.store=store;state.rows=[];state.categories=[];
  const token=++state.startToken;
  $("#login-screen").hidden=true;$("#app-presentation").hidden=true;$("#app-shell").hidden=true;$("#demo-banner").hidden=mode!=="demo";
  const name=user.displayName||"Finote 使用者",modeLabel=mode==="demo"?"示範資料 · 僅此裝置":"Google 帳號 · 個人帳本",avatar=esc((user.displayName||"F").slice(0,1));
  $("#user-name").textContent=name;$("#auth-mode-label").textContent=modeLabel;$("#sidebar-user-name").textContent=name;$("#sidebar-auth-mode-label").textContent=modeLabel;$("#user-avatar").innerHTML=avatar;$("#sidebar-user-avatar").innerHTML=avatar;
  store.ensure().then(()=>{if(token!==state.startToken)return;$("#login-screen").hidden=true;$("#app-presentation").hidden=false;$("#app-shell").hidden=false;state.stopCats=store.watchCats(rows=>{if(token!==state.startToken)return;state.categories=rows;renderAll();},e=>toast(errorText(e)));subscribeRows();navigate(state.view);}).catch(e=>{if(token!==state.startToken)return;$("#app-presentation").hidden=true;$("#app-shell").hidden=true;$("#login-screen").hidden=false;$("#login-hint").textContent=mode==="firebase"?"登入成功，但帳本載入失敗。"+errorText(e)+" 請檢查網路後重試；不需要再次登入。":"示範資料載入失敗。"+errorText(e);$("#google-sign-in").hidden=mode==="firebase";$("#demo-sign-in").hidden=true;$("#retry-initialization").hidden=false;});
}
function stopApp(){state.startToken++;state.stopRows?.();state.stopCats?.();state.stopRows=null;state.stopCats=null;state.store=null;state.rows=[];state.categories=[];state.user=null;}
function initialize(){
  if(!firebaseConfigured){
    $("#login-screen").hidden=false;$("#setup-hint").hidden=false;$("#demo-sign-in").hidden=false;
    $("#google-sign-in").disabled=false;
    $("#google-sign-in").addEventListener("click",()=>toast("先在 firebase-config.js 設定 Firebase 專案。"));
    $("#demo-sign-in").addEventListener("click",()=>startApp({uid:"demo",displayName:"示範使用者"},"demo",demoStore()));
    return;
  }
  import("./firebase-client.js").then(fb=>{
    state.firebaseClient=fb;
    $("#google-sign-in").onclick=async()=>{const hint=$("#login-hint");hint.textContent="正在開啟 Google 登入…";try{await fb.signIn();hint.textContent="";}catch(e){hint.textContent=errorText(e);}};
    $("#sign-out").onclick=()=>fb.signOutUser().catch(e=>toast(errorText(e)));
    state.authUnsubscribe?.();
    state.authUnsubscribe=fb.subscribeAuth(user=>{if(!user){stopApp();$("#app-presentation").hidden=true;$("#app-shell").hidden=true;$("#login-screen").hidden=false;$("#google-sign-in").hidden=false;$("#google-sign-in").disabled=false;$("#retry-initialization").hidden=true;$("#login-hint").textContent="";return;}$("#retry-initialization").hidden=true;startApp(user,"firebase",firebaseStore(fb,user.uid));});
  }).catch(e=>{$("#login-screen").hidden=false;$("#google-sign-in").disabled=true;$("#login-hint").textContent="Firebase SDK 載入失敗："+errorText(e);$("#retry-initialization").hidden=false;});
}
function firebaseStore(fb,uid){return{
  ensure:()=>fb.ensureDefaultCategories(uid),
  watchCats:(fn,err)=>fb.listenCategories(uid,fn,err),
  watchRows:(a,b,fn,err)=>fb.listenTransactions(uid,a,b,fn,err),
  getRow:id=>fb.getTransaction(uid,id),getPhoto:id=>fb.getReceipt(uid,id),
  save:(data,id,photo,remove)=>fb.saveTransaction(uid,data,id,photo,remove),
  remove:id=>fb.deleteTransaction(uid,id),
  saveCat:data=>fb.saveCategory(uid,data),removeCat:id=>fb.removeCategory(uid,id)
};}

function renderAll(){if(!state.store)return;updatePeriodInputs();renderSummary();renderCharts();renderRecent();renderCalendar("#mini-calendar",false);renderCalendar("#full-calendar",true);renderDay();renderRecordList();renderCategories();}
function renderSummary(){
  const income=state.rows.filter(r=>r.type==="income"),expense=state.rows.filter(r=>r.type==="expense");
  const inc=income.reduce((s,r)=>s+Number(r.amountTwd),0),exp=expense.reduce((s,r)=>s+Number(r.amountTwd),0);
  $("#total-income").textContent=cash(inc);$("#total-expense").textContent=cash(exp);$("#total-balance").textContent=(inc-exp<0?"− ":"")+cash(inc-exp);
  $("#income-subtitle").textContent=income.length+" 筆收入";$("#expense-subtitle").textContent=expense.length+" 筆支出";
  $("#balance-label").textContent=state.period==="day"?"當日結餘":state.period==="year"?"本年結餘":"本月結餘";
  const label=periodLabel();$("#balance-subtitle").textContent=label+" · 收入減去支出";$("#expense-period-label").textContent=label;$("#income-period-label").textContent=label;
}
function renderOneChart(selector,type){
  const sums=new Map();state.rows.filter(r=>r.type===type).forEach(r=>sums.set(r.categoryId,(sums.get(r.categoryId)||0)+Number(r.amountTwd)));
  const items=[...sums].sort((a,b)=>b[1]-a[1]),total=items.reduce((s,x)=>s+x[1],0),root=$(selector);root.replaceChildren();
  if(!total){root.innerHTML="<div class=\"chart-empty\">這段期間還沒有相關紀錄。<br>新增一筆，圖表就會開始累積。</div>";return;}
  let start=0;const stops=items.map(([,amount],i)=>{const end=start+amount/total*100,part=COLORS[i%COLORS.length]+" "+start.toFixed(2)+"% "+end.toFixed(2)+"%";start=end;return part;});
  const wrap=document.createElement("div");wrap.className="donut-wrap";
  const donut=document.createElement("div");donut.className="donut";donut.style.background="conic-gradient("+stops.join(",")+")";donut.setAttribute("role","img");donut.setAttribute("aria-label",(type==="income"?"收入":"支出")+"總額 "+cash(total));
  const center=document.createElement("div");center.className="donut-center";center.innerHTML="<span>"+(type==="income"?"收入總額":"支出總額")+"</span><strong>"+fmtMoney.format(total)+"</strong>";wrap.append(donut,center);
  const legend=document.createElement("div");legend.className="chart-legend";
  items.forEach(([id,amount],i)=>{const pct=Math.round(amount/total*100),button=document.createElement("button");button.type="button";button.className="legend-row";button.setAttribute("aria-label",categoryLabel(id)+"，"+pct+"%，"+cash(amount));button.innerHTML="<span class=\"legend-dot\" style=\"background:"+COLORS[i%COLORS.length]+"\"></span><span class=\"legend-name\">"+esc(categoryLabel(id))+"</span><span class=\"legend-percent\">"+pct+"%</span><span class=\"legend-amount\">"+fmtMoney.format(amount)+"</span>";button.addEventListener("click",()=>toast(categoryLabel(id)+" · "+cash(amount)+" · "+pct+"%"));legend.append(button);});
  root.append(wrap,legend);
}
function renderCharts(){renderOneChart("#expense-chart","expense");renderOneChart("#income-chart","income");}

function recordCard(r,compact=false){
  const title=categoryLabel(r.categoryId);
  return "<article class=\"record-row\" role=\"button\" tabindex=\"0\" data-record-id=\""+esc(r.id)+"\" aria-label=\""+(r.type==="income"?"收入":"支出")+"，"+esc(title)+"，"+cash(r.amountTwd)+"，"+fullDate(r.transactionDate)+"\">"+
    "<span class=\"record-type-icon\" aria-hidden=\"true\">"+(r.type==="income"?"↗":"↘")+"</span>"+
    "<span class=\"record-main\"><span class=\"record-title\">"+esc(title)+"</span><span class=\"record-meta\">"+r.transactionDate.slice(5).replace("-","/")+"</span></span>"+
    "<span class=\"record-amount "+r.type+"\">"+signed(r)+"</span>"+(compact?"<span class=\"record-actions\"><button type=\"button\" aria-label=\"查看紀錄\">›</button></span>":"")+"</article>";
}
function bindRecords(root,onOpen=(id)=>showDetail(id)){
  root.querySelectorAll("[data-record-id]").forEach(row=>{
    const open=()=>onOpen(row.dataset.recordId);
    row.addEventListener("click",open);
    row.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open();}});
  });
}
function renderRecent(){
  const list=$("#recent-list"),rows=[...state.rows].sort((a,b)=>b.transactionDate.localeCompare(a.transactionDate)||Number(b.createdAt||0)-Number(a.createdAt||0)).slice(0,4);
  list.innerHTML=rows.length?rows.map(r=>recordCard(r,true)).join(""):"<div class=\"empty-state\"><strong>還沒有收支紀錄</strong>從一筆日常開始記起吧。</div>";
  bindRecords(list);
}
function renderCalendar(selector,full){
  const node=$(selector),p=parts(state.focus),monthKey=key(p.year,p.month,1),offset=new Date(Date.UTC(p.year,p.month-1,1)).getUTCDay(),days=new Date(Date.UTC(p.year,p.month,0)).getUTCDate();
  if(full)$("#calendar-month-label").textContent=monthLabel(monthKey);else $("#mini-calendar-title").textContent=monthLabel(monthKey);
  const labels=["日","一","二","三","四","五","六"],html=labels.map(x=>"<span class=\"calendar-weekday\" aria-hidden=\"true\">"+x+"</span>");
  const today=todayKey();
  const cellCount=Math.ceil((offset+days)/7)*7;
  for(let i=0;i<cellCount;i++){
    const dateObj=new Date(Date.UTC(p.year,p.month-1,i-offset+1)),date=key(dateObj.getUTCFullYear(),dateObj.getUTCMonth()+1,dateObj.getUTCDate()),d=parts(date).day;
    const outside=date.slice(0,7)!==monthKey.slice(0,7),selected=date===state.focus,has=state.rows.some(r=>r.transactionDate===date);
    const cl=["calendar-day",selected?"is-selected":"",date===today?"is-today":"",has?"has-record":"",outside?"is-outside":""].filter(Boolean).join(" ");
    html.push("<button type=\"button\" class=\""+cl+"\" data-calendar-date=\""+date+"\" aria-label=\""+fullDate(date)+(has?"，有紀錄":"")+"\" aria-pressed=\""+selected+"\">"+d+"</button>");
  }
  node.innerHTML="<div class=\"calendar-grid\">"+html.join("")+"</div>";
  node.querySelectorAll("[data-calendar-date]").forEach(b=>b.addEventListener("click",()=>{
    state.focus=b.dataset.calendarDate;state.period="day";updatePeriodInputs();subscribeRows();renderAll();
  }));
}
function renderDay(){
  $("#selected-date-title").textContent=fullDate(state.focus);
  const rows=state.rows.filter(r=>r.transactionDate===state.focus),inc=rows.filter(r=>r.type==="income").reduce((s,r)=>s+Number(r.amountTwd),0),exp=rows.filter(r=>r.type==="expense").reduce((s,r)=>s+Number(r.amountTwd),0);
  $("#day-income").textContent=cash(inc);$("#day-expense").textContent=cash(exp);$("#day-balance").textContent=(inc-exp<0?"− ":"")+cash(inc-exp);
  const list=$("#day-record-list");list.innerHTML=rows.length?rows.map(r=>recordCard(r)).join(""):"<div class=\"empty-state\"><strong>這一天還沒有紀錄</strong>選擇新增，補上這一天的收支。</div>";bindRecords(list);
}
function renderRecordList(){
  const all=[...state.rows].sort((a,b)=>b.transactionDate.localeCompare(a.transactionDate));
  const rows=state.filter==="all"?all:all.filter(r=>r.type===state.filter);
  $("#records-count").textContent="共 "+rows.length+" 筆";
  const list=$("#records-list");list.innerHTML=rows.length?rows.map(r=>recordCard(r)).join(""):"<div class=\"empty-state\"><strong>這段期間沒有符合條件的紀錄</strong>試試切換期間，或新增一筆收支。</div>";bindRecords(list);
}
function renderSearchResults(){
  const query=$("#record-search").value.trim().toLocaleLowerCase(),root=$("#search-results");
  $("#search-scope").textContent="搜尋"+periodLabel()+"的紀錄 · 可輸入來源、類別、金額或日期";
  if(!query){root.innerHTML="<div class=\"empty-state\"><strong>輸入關鍵字開始搜尋</strong>搜尋結果只包含目前選取期間的紀錄。</div>";return;}
  const rows=[...state.rows].filter(row=>[row.description,categoryLabel(row.categoryId),row.transactionDate,row.transactionDate.replaceAll("-","/"),String(row.amountTwd),fmtMoney.format(row.amountTwd),row.type==="income"?"收入":"支出"].join(" ").toLocaleLowerCase().includes(query)).sort((a,b)=>b.transactionDate.localeCompare(a.transactionDate)||Number(b.createdAt||0)-Number(a.createdAt||0));
  root.innerHTML=rows.length?rows.map(row=>recordCard(row)).join(""):"<div class=\"empty-state\"><strong>找不到符合的紀錄</strong>試試其他來源、類別、金額或日期。</div>";
  bindRecords(root,id=>{$("#search-dialog").close();showDetail(id);});
}
function openSearch(){
  $("#record-search").value="";renderSearchResults();$("#search-dialog").showModal();setTimeout(()=>$("#record-search").focus(),30);
}
function renderCategories(){
  for(const type of ["expense","income"]){
    const box=$(type==="expense"?"#expense-categories":"#income-categories"),cats=state.categories.filter(c=>c.type===type);
    box.innerHTML=cats.map(c=>"<div class=\"category-row\"><div class=\"category-row-name\"><span>"+(c.isDefault?"•":"◇")+"</span><strong>"+esc(c.name)+"</strong>"+(c.isDefault?"<span class=\"category-badge\">預設</span>":"")+"</div><div class=\"category-actions\"><button class=\"small-action\" data-edit-category=\""+esc(c.id)+"\">改名</button>"+(c.isDefault?"<button class=\"small-action\" disabled title=\"預設類別不可刪除\">不可刪除</button>":"<button class=\"small-action\" data-delete-category=\""+esc(c.id)+"\">刪除</button>")+"</div></div>").join("")||"<div class=\"empty-state\">尚未建立類別</div>";
  }
  $$("[data-edit-category]").forEach(b=>b.addEventListener("click",()=>openCategory(b.dataset.editCategory)));
  $$("[data-delete-category]").forEach(b=>b.addEventListener("click",()=>removeCategory(b.dataset.deleteCategory)));
}

function navigate(route){
  state.view=["overview","calendar","records","categories"].includes(route)?route:"overview";
  $("#app-stage").classList.toggle("has-device",state.view==="overview");
  const titles={overview:"總覽",calendar:"日曆",records:"收支紀錄",categories:"類別設定"};
  $("#page-title").textContent=titles[state.view];
  $$(".view").forEach(v=>v.classList.toggle("is-visible",v.id==="view-"+state.view));
  $$("[data-route]").forEach(b=>b.classList.toggle("is-active",b.dataset.route===state.view));
  renderAll();
}
function setupPeriodInputs(){
  $("#period-mode").addEventListener("change",e=>changePeriod(e.target.value));
  $("#records-period-mode").addEventListener("change",e=>changePeriod(e.target.value));
  $("#period-value").addEventListener("change",e=>changePeriod(state.period,e.target.value));
  $("#records-period-value").addEventListener("change",e=>changePeriod(state.period,e.target.value));
  $("#period-prev").addEventListener("click",()=>stepPeriod(-1));
  $("#period-next").addEventListener("click",()=>stepPeriod(1));
  $("#calendar-prev").addEventListener("click",()=>{state.focus=addMonths(state.focus,-1);updatePeriodInputs();subscribeRows();renderAll();});
  $("#calendar-next").addEventListener("click",()=>{state.focus=addMonths(state.focus,1);updatePeriodInputs();subscribeRows();renderAll();});
}
function stepPeriod(direction){
  state.focus=state.period==="day"?addDays(state.focus,direction):state.period==="year"?addYears(state.focus,direction):addMonths(state.focus,direction);
  updatePeriodInputs();subscribeRows();renderAll();
}

function openRecord(row=null,date=null){
  state.pendingPhoto=null;state.removePhoto=false;state.hasPhoto=false;state.draftId=row?.id||crypto.randomUUID();
  $("#record-form").reset();$("#record-id").value=row?.id||"";$("#record-dialog-title").textContent=row?"編輯紀錄":"新增紀錄";
  $("#record-error").textContent="";$("#amount-error").textContent="";
  const type=row?.type||"expense";$("#record-type").value=type;
  $$(".segment").forEach(b=>b.classList.toggle("is-selected",b.dataset.type===type));
  $("#record-amount").value=row?String(row.amountTwd):"";
  $("#record-date").value=row?.transactionDate||date||todayKey();
  $("#record-description").value=row?.description||"";$("#record-photo").value="";$("#photo-preview").hidden=true;
  fillCategorySelect(type,row?.categoryId||"");
  $("#record-dialog").showModal();setTimeout(()=>$("#record-amount").focus(),40);
  if(row)state.store.getPhoto(row.id).then(photo=>{if(photo&&$("#record-id").value===row.id&&!state.pendingPhoto&&!state.removePhoto){state.hasPhoto=true;photoPreview(photoUrl(photo));}}).catch(e=>toast(errorText(e)));
}
function fillCategorySelect(type,selected=""){
  const options=state.categories.filter(c=>c.type===type);
  $("#record-category").innerHTML="<option value=\"\">選擇一個類別</option>"+options.map(c=>"<option value=\""+esc(c.id)+"\">"+esc(c.name)+"</option>").join("");
  if(selected&&options.some(c=>c.id===selected))$("#record-category").value=selected;
}
function photoUrl(photo){return"data:"+photo.contentType+";base64,"+photo.dataBase64;}
function photoPreview(url){$("#photo-preview-image").src=url;$("#photo-preview").hidden=false;}
function loadImage(file){
  if("createImageBitmap"in window)return createImageBitmap(file);
  return new Promise((resolve,reject)=>{const im=new Image(),url=URL.createObjectURL(file);im.onload=()=>{URL.revokeObjectURL(url);resolve(im);};im.onerror=()=>{URL.revokeObjectURL(url);reject(Error("無法讀取這張照片。"));};im.src=url;});
}
function blobDataUrl(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error("無法壓縮照片。"));reader.readAsDataURL(blob);});}
async function compressPhoto(file){
  if(!file||!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("請選擇 JPEG、PNG 或 WebP 圖片。");
  const im=await loadImage(file),scale=Math.min(1,1600/Math.max(im.width,im.height));let w=Math.round(im.width*scale),h=Math.round(im.height*scale);
  const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{alpha:false}),qualities=[.88,.82,.76,.70,.64,.58,.52,.46];
  if(!ctx)throw Error("瀏覽器無法處理照片，請改用文字備註。");
  for(let pass=0;pass<6;pass++){
    canvas.width=w;canvas.height=h;ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);ctx.drawImage(im,0,0,w,h);
    for(const mime of ["image/webp","image/jpeg"]){for(const q of qualities){const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,q));if(!blob||blob.type!==mime)continue;const url=await blobDataUrl(blob),dataBase64=url.split(",")[1]||"";if(blob.size<=MAX_PHOTO_BYTES&&dataBase64.length<=MAX_PHOTO_BASE64)return{contentType:blob.type,dataBase64,compressedBytes:blob.size};}}
    w=Math.round(w*.82);h=Math.round(h*.82);
  }
  throw Error("照片壓縮後仍超過 700 KiB，或瀏覽器不支援 JPEG／WebP，請選擇較小的照片或改用文字備註。");
}

async function submitRecord(event){
  event.preventDefault();
  const type=$("#record-type").value,amountText=$("#record-amount").value.trim(),amount=Number(amountText),categoryId=$("#record-category").value,date=$("#record-date").value;
  const error=$("#record-error");error.textContent="";$("#amount-error").textContent="";
  if(!/^\d+$/.test(amountText)||!Number.isSafeInteger(amount)||amount<1||amount>MAX_AMOUNT){$("#amount-error").textContent="請輸入 1 至 999,999,999 的整數金額。";return;}
  if(!categoryId||!state.categories.some(c=>c.id===categoryId&&c.type===type)){error.textContent="請選擇符合收入／支出類型的類別。";return;}
  if(!validDate(date)){error.textContent="請選擇有效日期。";return;}
  const description=$("#record-description").value.trim();if(description.length>120){error.textContent="文字備註最多 120 字。";return;}
  const button=$("#save-record");button.disabled=true;button.textContent="正在儲存…";
  try{
    let photo=state.pendingPhoto;const file=$("#record-photo").files?.[0];
    if(file){error.textContent="正在縮小照片…";photo=await compressPhoto(file);}
    await state.store.save({type,amountTwd:amount,categoryId,transactionDate:date,description},$("#record-id").value||state.draftId,photo,state.removePhoto);
    $("#record-dialog").close();toast("紀錄已儲存。");
  }catch(e){error.textContent=errorText(e);}
  finally{button.disabled=false;button.textContent="儲存紀錄";}
}
async function showDetail(id){
  const row=await state.store.getRow(id);if(!row)return;state.detailId=id;
  const box=$("#detail-content");
  box.innerHTML="<div class=\"dialog-heading\"><div><p class=\"eyebrow\">"+(row.type==="income"?"INCOME":"EXPENSE")+"</p><h2>"+esc(categoryLabel(row.categoryId))+"</h2></div><button class=\"icon-button dialog-close\" data-close-detail aria-label=\"關閉\">×</button></div>"+
    "<p class=\"detail-amount\">"+signed(row)+"</p>"+
    "<div class=\"detail-block\"><span>類別</span><strong>"+esc(categoryLabel(row.categoryId))+"</strong></div>"+
    "<div class=\"detail-block\"><span>備註</span><strong>"+(row.description?.trim()?esc(row.description.trim()):"無")+"</strong></div>"+
    "<div class=\"detail-block\"><span>日期</span><strong>"+fullDate(row.transactionDate)+"</strong></div>"+
    "<div class=\"detail-block\"><span>幣別</span><strong>新台幣</strong></div><div id=\"detail-photo-holder\"></div>";
  $("[data-close-detail]").addEventListener("click",()=>$("#detail-dialog").close());
  $("#detail-dialog").showModal();
  try{const photo=await state.store.getPhoto(id);if(photo&&state.detailId===id)$("#detail-photo-holder").innerHTML="<img class=\"detail-photo\" alt=\"收支照片憑證\" src=\""+photoUrl(photo)+"\"/>";}catch(e){toast(errorText(e));}
}
function openCategory(id=null){
  const c=id?state.categories.find(x=>x.id===id):null;
  $("#category-form").reset();$("#category-error").textContent="";$("#category-id").value=c?.id||"";
  $("#category-dialog-title").textContent=c?"修改類別名稱":"新增類別";$("#category-type").value=c?.type||"expense";$("#category-type").disabled=Boolean(c);$("#category-name").value=c?.name||"";
  $("#category-dialog").showModal();setTimeout(()=>$("#category-name").focus(),30);
}
async function submitCategory(event){
  event.preventDefault();const name=$("#category-name").value.trim(),id=$("#category-id").value||null,type=$("#category-type").value,error=$("#category-error");error.textContent="";
  if(!name||name.length>20){error.textContent="請輸入 1 至 20 個字的名稱。";return;}
  if(state.categories.some(c=>c.type===type&&c.id!==id&&c.name.toLocaleLowerCase()===name.toLocaleLowerCase())){error.textContent="這個收支類型已有相同名稱。";return;}
  try{await state.store.saveCat({id,name,type});$("#category-dialog").close();toast(id?"類別名稱已更新。":"類別已新增。");}catch(e){error.textContent=errorText(e);}
}
async function removeCategory(id){
  const c=state.categories.find(x=>x.id===id);if(!c||c.isDefault)return;
  if(!confirm("刪除「"+c.name+"」類別？已有紀錄使用時，需先改派紀錄。"))return;
  try{await state.store.removeCat(id);toast("類別已刪除。");}catch(e){toast(errorText(e));}
}

function attachEvents(){
  $("#retry-initialization").addEventListener("click",()=>{const button=$("#retry-initialization");button.disabled=true;$("#login-hint").textContent="正在重新載入…";if(state.store&&state.user)startApp(state.user,state.mode,state.store);else initialize();setTimeout(()=>{button.disabled=false;},1500);});
  $$("[data-route]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.route)));
  $("#search-toggle").addEventListener("click",openSearch);
  $("#record-search").addEventListener("input",renderSearchResults);
  $("[data-close-search]").addEventListener("click",()=>$("#search-dialog").close());
  $("#profile-toggle").addEventListener("click",()=>{const menu=$("#profile-menu"),open=menu.hidden;menu.hidden=!open;$("#profile-toggle").setAttribute("aria-expanded",String(open));});
  document.addEventListener("click",e=>{if(!e.target.closest(".profile-wrap")){$("#profile-menu").hidden=true;$("#profile-toggle").setAttribute("aria-expanded","false");}});
  $$("[data-overview-period]").forEach(b=>b.addEventListener("click",()=>changePeriod(b.dataset.overviewPeriod)));
  $("#add-record-top").addEventListener("click",()=>openRecord());
  $$("[data-add-record]").forEach(b=>b.addEventListener("click",()=>openRecord(null,state.focus)));
  $("#calendar-full").addEventListener("click",()=>navigate("calendar"));
  setupPeriodInputs();
  $$(".segment").forEach(b=>b.addEventListener("click",()=>{$("#record-type").value=b.dataset.type;$$(".segment").forEach(x=>x.classList.toggle("is-selected",x===b));fillCategorySelect(b.dataset.type);}));
  $("#record-form").addEventListener("submit",submitRecord);
  $("#record-photo").addEventListener("change",async e=>{
    const file=e.target.files?.[0];if(!file)return;$("#record-error").textContent="正在處理照片…";
    try{state.pendingPhoto=await compressPhoto(file);state.removePhoto=false;state.hasPhoto=true;photoPreview(photoUrl(state.pendingPhoto));$("#record-error").textContent="照片已縮小，可儲存。";}
    catch(error){e.target.value="";state.pendingPhoto=null;$("#record-error").textContent=errorText(error);}
  });
  $("#remove-photo").addEventListener("click",()=>{state.pendingPhoto=null;state.removePhoto=true;state.hasPhoto=false;$("#record-photo").value="";$("#photo-preview").hidden=true;$("#record-error").textContent="儲存時會移除此照片。";});
  $("#add-category").addEventListener("click",()=>openCategory());
  $("#category-form").addEventListener("submit",submitCategory);
  $$("[data-close-dialog]").forEach(b=>b.addEventListener("click",()=>b.closest("dialog")?.close()));
  $("#edit-record").addEventListener("click",async()=>{const row=await state.store.getRow(state.detailId);if(row){$("#detail-dialog").close();openRecord(row);}});
  $("#delete-record").addEventListener("click",async()=>{
    const row=await state.store.getRow(state.detailId);if(!row)return;
    if(!confirm("確定刪除「"+(row.description||categoryLabel(row.categoryId))+"」"+cash(row.amountTwd)+"？"))return;
    try{await state.store.remove(row.id);$("#detail-dialog").close();toast("紀錄已刪除。");}catch(e){toast(errorText(e));}
  });
  $$(".filter-button").forEach(b=>b.addEventListener("click",()=>{state.filter=b.dataset.filter;$$(".filter-button").forEach(x=>x.classList.toggle("is-selected",x===b));renderRecordList();}));
  document.addEventListener("click",e=>{if([$("#record-dialog"),$("#category-dialog"),$("#detail-dialog"),$("#search-dialog")].includes(e.target))e.target.close();});
}

attachEvents();
initialize();


