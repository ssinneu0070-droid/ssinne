const API_URL=(window.SSINNE_CONFIG||{}).API_URL||'';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const state={configLoadedAt:0,productRequests:{},productCacheAt:{},searchSeq:{direct:0,liveManual:0},submitInProgress:false,cart:[],reservations:[],pending:[],selectedNickname:'',config:{},products:{},pickedProduct:null,pickQty:1,livePicked:null,livePickQty:1,submitToken:'',lastOrderNo:'',ctx:{direct:null,live:null},ctxSeq:{direct:0,live:0},pendingPickIndex:-1,liveNickSeq:0,liveLoadSeq:0};
const money=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const esc=s=>String(s==null?'':s).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const cleanNick=s=>String(s||'').replace(/@/g,'').trim();
const productCode=s=>String(s||'').trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'').slice(0,20);
function debounce(fn,ms){let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms)}}
async function api(action,p={},timeoutMs=12000){if(!/^https:\/\/script\.google\.com\/macros\/s\//.test(API_URL))throw new Error('config.js에 Apps Script /exec 주소를 먼저 입력해주세요.');const c=new AbortController(),timer=setTimeout(()=>c.abort(),timeoutMs);let r;try{r=await fetch(API_URL+'?v='+Date.now(),{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action,...p}),signal:c.signal})}catch(e){if(e&&e.name==='AbortError'){const x=new Error('서버 응답이 조금 늦어지고 있습니다. 주문 저장 여부를 확인합니다.');x.code='TIMEOUT';throw x}const x=new Error('서버 연결이 원활하지 않습니다. 잠시 후 다시 시도해주세요.');x.code='NETWORK';throw x}finally{clearTimeout(timer)}if(!r.ok)throw new Error('서버 연결 오류 ('+r.status+')');let j;try{j=JSON.parse(await r.text())}catch(e){throw new Error('서버 응답을 확인할 수 없습니다.')}if(!j.success){const e=new Error(j.error||'처리 중 오류가 발생했습니다.');e.code=j.code||'';throw e}return j}
function toast(m){const t=$('#toast');t.textContent=m;t.classList.remove('hidden');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.add('hidden'),3200)}
function busy(on,m='처리 중입니다...'){$('#busy').classList.toggle('show',on);$('#busyText').textContent=m;const progress=$('#submitProgress');if(progress)progress.classList.toggle('hidden',!on||!state.submitInProgress)}
function show(id){$$('.screen').forEach(x=>x.classList.add('hidden'));$('#'+id).classList.remove('hidden');const home=id==='homeScreen'||id==='completeScreen';$('#backBtn').classList.toggle('hidden',home);$('#homeMenuBtn').classList.toggle('hidden',!home);scrollTo({top:0,behavior:'smooth'})}
function copyText(text,done='복사했습니다.'){const v=String(text||'');if(!v)return toast('복사할 내용이 없습니다.');if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(v).then(()=>toast(done)).catch(()=>fallbackCopy(v,done));}else fallbackCopy(v,done)}
function fallbackCopy(v,done){const t=document.createElement('textarea');t.value=v;t.setAttribute('readonly','');t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();try{document.execCommand('copy');toast(done)}catch(e){toast('복사하지 못했습니다.')}t.remove()}
window.copyBank=async()=>{await loadConfig(false);copyText(state.config.bankAccount||$('#directBankAccount')?.textContent||$('#liveBankAccount')?.textContent,'최신 계좌번호를 복사했습니다.');};
function copyOrderNo(){copyText(state.lastOrderNo||$('#completeNo')?.textContent,'주문번호를 복사했습니다.')}
window.closePostcode=function(mode){const panel=$('#'+mode+'PostcodePanel'),embed=$('#'+mode+'PostcodeEmbed');if(panel)panel.classList.add('hidden');if(embed)embed.innerHTML=''};
window.openPostcode=function(mode){const panel=$('#'+mode+'PostcodePanel'),embed=$('#'+mode+'PostcodeEmbed'),address=$('#'+mode+'Address'),zip=$('#'+mode+'Zip'),detail=$('#'+mode+'Detail');if(!panel||!embed||!address||!zip)return toast('주소 입력 영역을 찾지 못했습니다.');if(!window.daum||!daum.Postcode)return toast('주소검색 서비스를 불러오지 못했습니다.');['direct','live'].filter(x=>x!==mode).forEach(closePostcode);panel.classList.remove('hidden');embed.innerHTML='';embed.style.height='470px';new daum.Postcode({oncomplete:d=>{const previousAddress=address.value;zip.value=d.zonecode||'';address.value=(d.userSelectedType==='J'?d.jibunAddress:d.roadAddress)||d.roadAddress||d.jibunAddress||'';if(previousAddress!==address.value&&detail)detail.value='';closePostcode(mode);setTimeout(()=>detail&&detail.focus(),80)},onresize:size=>{embed.style.height=Math.max(430,Math.min(620,Number(size&&size.height)||470))+'px'},width:'100%',height:'100%'}).embed(embed);setTimeout(()=>panel.scrollIntoView({behavior:'smooth',block:'center'}),60)};
const LIVE_OFF_V758='현재 댓글 주문 불러오기가 중지되어 있어요. 직접 주문서를 작성해주세요.';
function liveImportAllowedV758(){return state.config.liveImportEnabled===true;}
function updateLiveImportUIV758(){
 const enabled=liveImportAllowedV758(),known=typeof state.config.liveImportEnabled==='boolean';
 const home=$('#goLive'),notice=$('#liveImportNotice'),msg=$('#liveImportNoticeText'),pause=$('#liveImportPaused'),fallback=$('#liveDirectFallback');
 if(home)home.classList.toggle('hidden',!enabled);
 if(notice)notice.classList.toggle('hidden',enabled);
 if(msg)msg.textContent=known?'현재 직접 주문서를 이용해주세요.':'불러오기 사용 여부 확인 중입니다. 직접 주문은 가능합니다.';
 if(pause)pause.classList.toggle('hidden',enabled);
 if(fallback)fallback.textContent=enabled?'댓글 주문이 없나요? 상품번호로 직접 주문하기 →':'직접 주문서 작성으로 이동 →';
 const load=$('#liveLoad');if(load)load.disabled=!enabled||!!state.liveLoading;
 const nick=$('#liveNick');if(nick)nick.disabled=!enabled;
 const submit=$('#liveSubmit');if(submit&&!state.submitInProgress)submit.disabled=!enabled&&!state.submitToken;
}
function applyLiveImportV758(enabled){
 const before=state.config.liveImportEnabled;
 state.config.liveImportEnabled=enabled;
 if(enabled!==true&&before!==enabled){nickSuggestionCacheV759.clear();nickSuggestionJobsV759.clear();state.liveNickSeq++;state.liveLoadSeq++;const box=$('#nickSuggestions');if(box)box.innerHTML='';}
 updateLiveImportUIV758();
}
function handleLiveDisabledV758(e){
 if(e?.code!=='LIVE_IMPORT_DISABLED')return false;
 applyLiveImportV758(false);state.configLoadedAt=0;setLiveResult(LIVE_OFF_V758,'error');setLiveHint(LIVE_OFF_V758);return true;
}
let configJobV758=null;
async function loadConfig(showError=false,force=false){
 if(!force&&state.configLoadedAt&&Date.now()-state.configLoadedAt<60000&&Object.keys(state.config||{}).length)return state.config;
 if(configJobV758)return configJobV758;
 const job=(async()=>{try{
   const r=await api('public_config',{},7000),previous=state.config.liveImportEnabled,next=r.liveImportEnabled;
   state.config=r;state.configLoadedAt=Date.now();state.config.liveImportEnabled=previous;
   applyLiveImportV758(typeof next==='boolean'?next:undefined);
   ['directBankAccount','liveBankAccount'].forEach(id=>$('#'+id).textContent=r.bankAccount||'계좌정보 확인중');
   ['directBankText','liveBankText'].forEach(id=>$('#'+id).textContent=[r.bankName,r.bankOwner].filter(Boolean).join(' - ')||'관리자 설정에서 입금계좌를 입력해주세요');
   renderShippingPolicy();updateTotals('direct');updateTotals('live');return state.config;
 }catch(e){if(showError)toast(e.message);updateLiveImportUIV758();return state.config;}})();
 configJobV758=job;try{return await job;}finally{if(configJobV758===job)configJobV758=null;}
}
function moveLiveToDirectV758(){
 // Never silently add comment goods to a manual cart, or abandon an uncertain submit request.
 if(state.submitInProgress||state.submitToken){toast('기존 주문의 저장 여부를 먼저 확인해주세요.');return;}
 const nick=cleanNick(state.loadedNickname||state.selectedNickname||$('#liveNick').value);
 const fields={Nick:nick,Receiver:$('#liveReceiver').value,Phone:$('#livePhone2').value,Zip:$('#liveZip').value,Address:$('#liveAddress').value,Detail:$('#liveDetail').value,Memo:$('#liveMemo').value,Depositor:$('#liveDepositor').value};
 const hasDraft=Object.values(fields).some(v=>String(v||'').trim()),filled=Object.entries(fields).some(([k,v])=>$('#direct'+k).value.trim()&&$('#direct'+k).value.trim()!==String(v||'').trim());
 const copy=hasDraft&&(!filled||window.confirm('직접 주문서에 작성 중인 배송정보가 있습니다. 불러오기 주문서의 배송정보로 변경할까요? (기존 상품 목록은 유지됩니다.)'));
 show('directScreen');if(copy){Object.entries(fields).forEach(([k,v])=>{$('#direct'+k).value=v||'';});selectPayment('direct',$('#livePayment').value);selectShipping('direct',$('#liveShippingType').value);scheduleContext('direct');}
 if(!copy)restoreLocalShipping();
 toast('직접 주문서로 이동했어요. 상품을 직접 선택한 뒤 제출해주세요.');
}

function renderShippingPolicy(){const free=!!state.config.freeShippingEvent;$$('.free-badge').forEach(x=>x.textContent=free?'🚚 오늘 무료배송 이벤트 적용중':'🚚 20만원 이상 무료배송 자동계산');$$('[data-ship-target]').forEach(b=>{const isIsland=b.dataset.ship==='island',label=b.querySelector('b');if(label)label.textContent=free?(isIsland?'제주 및 도서산간 (무료)':'기본배송비 (무료)'):(isIsland?'제주 및 도서산간 ('+money(state.config.islandShipping||7000)+')':'기본배송비 ('+money(state.config.shipping||4000)+')')})}
// 상품조회만 짧게 재사용합니다. 제출 시 실제 가격·재고는 서버에서 다시 검증합니다.
const PRODUCT_CACHE_MS=15000;
function cacheOptions(no,opts){state.products[String(no)]=(opts||[]).map(x=>({...x}));state.productCacheAt[String(no)]=Date.now()}
function optionsForNo(no){return state.products[String(no)]||[]}
async function lookupProduct(no,force=false){
 no=productCode(no);if(!no)throw new Error('상품번호를 입력해주세요.');
 if(!force&&optionsForNo(no).length&&Date.now()-(state.productCacheAt[no]||0)<PRODUCT_CACHE_MS)return optionsForNo(no);
 if(state.productRequests[no])return state.productRequests[no];
 const job=(async()=>{
  let lastError;
  for(let attempt=0;attempt<2;attempt++){
   try{
    const r=await api('product_lookup',{productNo:no,cacheBust:force?Date.now():0},attempt?13000:11000);
    cacheOptions(no,r.options||[]);return optionsForNo(no);
   }catch(e){lastError=e;if(attempt||!['TIMEOUT','NETWORK'].includes(e.code))break;await new Promise(resolve=>setTimeout(resolve,400))}
  }
  if(lastError&&['TIMEOUT','NETWORK'].includes(lastError.code))throw new Error('상품 검색 연결이 지연되고 있습니다. 잠시 후 다시 검색해주세요.');
  throw lastError;
 })();state.productRequests[no]=job;
 try{return await job}finally{if(state.productRequests[no]===job)delete state.productRequests[no]}
}
function sanitizeNickInput(el){const v=cleanNick(el.value);if(el.value!==v)el.value=v;return v}
const nickSuggestionCacheV759=new Map(),nickSuggestionJobsV759=new Map();
async function nickSuggestionsV759(q){
 const key=q.toLocaleLowerCase().replace(/\s+/g,''),hit=nickSuggestionCacheV759.get(key);if(hit&&Date.now()-hit.at<10000)return hit.result;
 if(nickSuggestionJobsV759.has(key))return nickSuggestionJobsV759.get(key);
 const job=api('nickname_suggestions',{nickname:q},10000);nickSuggestionJobsV759.set(key,job);
 try{const result=await job;if(liveImportAllowedV758()&&nickSuggestionJobsV759.get(key)===job){if(nickSuggestionCacheV759.size>=20)nickSuggestionCacheV759.delete(nickSuggestionCacheV759.keys().next().value);nickSuggestionCacheV759.set(key,{at:Date.now(),result});}return result;}finally{if(nickSuggestionJobsV759.get(key)===job)nickSuggestionJobsV759.delete(key);}
}
async function searchLiveNick(){
 if(!liveImportAllowedV758()||state.liveLoading)return;
 if(state.loadedNickname&&cleanNick($('#liveNick').value)===state.loadedNickname)return;
 const q=sanitizeNickInput($('#liveNick')),box=$('#nickSuggestions'),seq=++state.liveNickSeq;
 box.innerHTML='';state.selectedNickname='';
 if(q.length<2){setLiveHint('유튜브 댓글에 표시되는 닉네임을 입력해주세요.');return;}
 setLiveHint('닉네임을 찾고 있어요…');
 try{
  const r=await nickSuggestionsV759(q);
  if(seq!==state.liveNickSeq||state.liveLoading||!liveImportAllowedV758()||sanitizeNickInput($('#liveNick'))!==q)return;
  const list=(r.suggestions||[]).slice(0,10),exact=list.find(n=>n.toLocaleLowerCase()===q.toLocaleLowerCase());
  if(exact)state.selectedNickname=exact;
  list.forEach(n=>{const b=document.createElement('button');b.type='button';b.className='suggestion';b.textContent=n;b.onclick=()=>{state.liveNickSeq++;state.selectedNickname=n;$('#liveNick').value=n;box.innerHTML='';setLiveHint('닉네임을 선택했어요. 아래 버튼을 눌러 주문상품을 불러오세요.');};box.appendChild(b)});
  setLiveHint(list.length?'아래에 내 닉네임이 보이면 눌러주세요. 없으면 입력한 닉네임으로 바로 불러올 수 있어요.':'추천 닉네임이 없어도 괜찮아요. 입력한 닉네임으로 주문상품을 찾아보세요.');
 }catch(e){if(handleLiveDisabledV758(e))return;if(seq===state.liveNickSeq)setLiveHint('닉네임 추천이 지연되고 있어요. 아래 주문상품 불러오기 버튼을 눌러주세요.');}
}
function setLiveHint(message){const el=$('#liveNickHint');if(el)el.textContent=message;}
function setLiveResult(message,type='info'){
 const el=$('#liveLookupResult');if(!el)return;
 el.textContent=message;el.classList.remove('hidden','live-result-error','live-result-success');
 el.classList.add(type==='error'?'live-result-error':'live-result-success');
}
async function loadLiveOrder(){
 if(!liveImportAllowedV758()){setLiveResult(LIVE_OFF_V758,'error');return;}
 const typed=sanitizeNickInput($('#liveNick'));
 const nickname=(state.selectedNickname&&state.selectedNickname.toLocaleLowerCase()===typed.toLocaleLowerCase()?state.selectedNickname:typed);
 if(!nickname){$('#liveNick').focus();return setLiveResult('먼저 유튜브 닉네임을 입력해주세요.','error');}
 if(state.liveLoading)return;
 state.liveLoading=true;state.liveNickSeq++;$('#nickSuggestions').innerHTML='';const seq=++state.liveLoadSeq,btn=$('#liveLoad');btn.disabled=true;
 $('#liveLoaded').classList.add('hidden');setLiveResult('주문하신 상품을 찾고 있어요. 잠시만 기다려주세요.');
 try{
  let r;
  for(let attempt=0;attempt<2;attempt++){
   try{r=await api('live_lookup',{nickname},attempt?18000:14000);break}
   catch(e){if(attempt||!['TIMEOUT','NETWORK'].includes(e.code))throw e;}
  }
  if(seq!==state.liveLoadSeq||!liveImportAllowedV758())return;
  const reservations=(r.reservations||[]).map(x=>({...x})),pending=(r.pending||[]).map(x=>({...x}));
  if(!reservations.length&&!pending.length){
   state.reservations=[];state.pending=[];state.selectedNickname='';
   setLiveResult('불러올 주문상품이 없습니다. 유튜브 댓글의 닉네임과 같은지 확인해주세요. 주문 댓글이 아직 수집되지 않았을 수도 있어요. 아래에서 다시 검색하거나 직접 주문서를 작성할 수 있습니다.','error');
   return;
  }
  state.selectedNickname=nickname;state.loadedNickname=nickname;state.liveBroadcastId=r.broadcastId||'';state.reservations=reservations;state.pending=pending;state.pendingPickIndex=-1;
  const grouped=new Map();(r.products||[]).forEach(p=>{const k=String(p.no);if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(p);});grouped.forEach((opts,no)=>cacheOptions(no,opts));
  [...reservations,...pending].forEach(x=>{if(!grouped.has(String(x.productNo))&&x.options)cacheOptions(x.productNo,x.options);});
  $('#liveLoaded').classList.remove('hidden');$('#liveNick2').value=nickname;
  const local=getLocalShipping();if(local){$('#liveReceiver').value=local.receiver||'';$('#livePhone2').value=local.phone||'';$('#liveAddress').value=local.address||'';$('#liveDetail').value=local.detail||'';$('#liveZip').value=local.zip||'';$('#liveMemo').value=local.memo||''}
  renderLiveItems();scheduleContext('live');
  const count=reservations.filter(livePurchasableV757).reduce((n,x)=>n+Number(x.qty||1),0),sold=reservations.filter(x=>!livePurchasableV757(x)).length;
  setLiveResult('주문상품 '+count+'개를 찾았어요! 아래에서 상품을 확인하고 배송정보를 입력해주세요.'+(pending.length?' 옵션 선택이 필요한 상품도 '+pending.length+'건 있어요.':'')+(sold?' 품절 상품 '+sold+'건은 주문금액에서 제외됩니다.':''));
  $('#liveLoaded').scrollIntoView({behavior:'smooth',block:'start'});
 }catch(e){if(handleLiveDisabledV758(e))return;if(seq!==state.liveLoadSeq)return;setLiveResult('주문상품을 불러오지 못했어요. 닉네임을 확인한 뒤 다시 눌러주세요. '+(e.code==='TIMEOUT'||e.code==='NETWORK'?'연결이 지연되고 있습니다.':e.message),'error')}
 finally{state.liveLoading=false;btn.disabled=!liveImportAllowedV758();}
}
function itemInfo(it){return optionsForNo(it.productNo).find(p=>p.color===it.color&&p.size===it.size)||it}
function livePurchasableV757(x){return !x.soldOut&&!x.blocked&&Number(x.stock)>0;}
function getLiveCart(){return state.reservations.filter(livePurchasableV757).map(r=>({...r,price:Number(r.price||0),stock:Number(r.stock||0)}))}
function renderLiveItems(){
 const exact=state.reservations.map((x,i)=>{
  const ok=livePurchasableV757(x),name=x.name||x.productNo+'번 상품',why=x.blocked||'품절';
  return `<div class="customer-item-line${ok?'':' live-unavailable-v757'}"><div class="item-main"><small>상품번호 ${esc(x.productNo)}</small><b>${esc(name)}</b><span>칼라: ${esc(x.color||'-')}　|　사이즈: ${esc(x.size||'-')}</span>${ok?Number(x.stock)<Number(x.qty)?'<small class="live-stock-note-v757">수량을 '+esc(x.stock)+'개 이하로 조정해주세요.</small>':'':'<small class="live-stock-note-v757">'+esc(why)+' · 결제 제외</small>'}</div>${ok?`<div class="qtybox"><button type="button" onclick="liveCartQty(${i},-1)">−</button><b>${x.qty}</b><button type="button" onclick="liveCartQty(${i},1)">+</button></div><strong>${money(Number(x.price||0)*x.qty)}</strong>`:'<strong class="live-stock-note-v757">'+esc(why)+'</strong>'}<button class="item-delete" type="button" onclick="removeLive(${i})">삭제</button></div>`;
 }).join('');
 const pending=state.pending.map((x,i)=>`<div class="customer-item-line pending-option"><div class="item-main"><small>댓글 주문 · 상품번호 ${esc(x.productNo)}</small><b>옵션 선택이 필요합니다</b><span>${esc(x.color?('칼라 '+x.color+' / '):'')}${esc(x.text||'')}</span></div><button class="btn secondary" type="button" onclick="choosePending(${i})">옵션 선택</button><button class="item-delete" type="button" onclick="removePendingV757(${i})">제외</button></div>`).join('');
 $('#liveItems').innerHTML=(exact+pending)||'<div class="empty-list">불러온 주문댓글이 없습니다. 아래에서 상품을 직접 추가할 수 있어요.</div>';
 const c=$('#liveCartCount');if(c)c.textContent='주문가능 '+getLiveCart().reduce((n,x)=>n+Number(x.qty||0),0)+'개';
}
window.removeLive=i=>{state.reservations.splice(i,1);renderLiveItems();updateTotals('live')};
window.removePendingV757=i=>{state.pending.splice(i,1);state.pendingPickIndex=-1;renderLiveItems();updateTotals('live')};
window.liveCartQty=(i,d)=>{const x=state.reservations[i];if(!x||!livePurchasableV757(x))return;const max=Math.max(1,Number(x.stock));x.qty=Math.max(1,Math.min(max,Number(x.qty||1)+d));renderLiveItems();updateTotals('live')};
window.choosePending=async i=>{const x=state.pending[i];if(!x)return;state.pendingPickIndex=i;$('#liveManualSearch').value=x.productNo;try{await searchLiveManualProduct(false,x.color||'');if(state.pendingPickIndex===i&&state.livePicked){state.livePickQty=Math.min(Number(x.qty||1),Math.max(1,Number(state.livePicked.stock||1)));$('#liveManualQty').textContent=String(state.livePickQty);}$('#liveManualBox').scrollIntoView({behavior:'smooth',block:'center'});toast('칼라와 사이즈를 확인한 뒤 상품 추가를 눌러주세요.')}catch(e){toast(e.message)}};
function fillProductPicker(prefix,no,preserveColor='',preserveSize=''){const opts=optionsForNo(no);if(!opts.length)return false;const nameId=prefix==='direct'?'directProductName':'liveManualName',colorId=prefix==='direct'?'directColor':'liveManualColor',colorEl=$('#'+colorId);$('#'+nameId).value=opts[0].name;const colors=[...new Set(opts.map(x=>x.color))],stats=colors.map(color=>({color,available:opts.some(x=>x.color===color&&Number(x.stock||0)>0)})),hasAvailable=stats.some(x=>x.available);colorEl.innerHTML=stats.map(x=>`<option value="${esc(x.color)}"${!x.available?' disabled':''}>${esc(x.color)}${x.available?'':' (품절)'}</option>`).join('');const keep=stats.find(x=>x.color===preserveColor&&x.available),first=stats.find(x=>x.available);if(keep)colorEl.value=keep.color;else if(first)colorEl.value=first.color;else if(stats[0]){colorEl.options[0].disabled=false;colorEl.value=stats[0].color;colorEl.options[0].disabled=true}refreshPickerSizes(prefix,no,preserveSize);if(!hasAvailable)toast(no+'번 상품은 현재 모든 옵션이 품절입니다.');return true}
function refreshPickerSizes(prefix,no,preserveSize=''){const colorId=prefix==='direct'?'directColor':'liveManualColor',sizeId=prefix==='direct'?'directSize':'liveManualSize',color=$('#'+colorId).value,sizeEl=$('#'+sizeId),opts=optionsForNo(no).filter(p=>p.color===color),sizes=[...new Set(opts.map(x=>x.size))],stats=sizes.map(size=>({size,available:opts.some(x=>x.size===size&&Number(x.stock||0)>0)})),keep=preserveSize||sizeEl.value,first=stats.find(x=>x.available);sizeEl.innerHTML=stats.map(x=>`<option value="${esc(x.size)}"${!x.available?' disabled':''}>${esc(x.size)}${x.available?'':' (품절)'}</option>`).join('');const kept=stats.find(x=>x.size===keep&&x.available);if(kept)sizeEl.value=kept.size;else if(first)sizeEl.value=first.size;else if(stats[0]){sizeEl.options[0].disabled=false;sizeEl.value=stats[0].size;sizeEl.options[0].disabled=true}updatePickerSelection(prefix,no)}
function updatePickerSelection(prefix,no){const colorId=prefix==='direct'?'directColor':'liveManualColor',sizeId=prefix==='direct'?'directSize':'liveManualSize',p=optionsForNo(no).find(x=>x.color===$('#'+colorId).value&&x.size===$('#'+sizeId).value)||null,sold=!p||Number(p.stock||0)<=0;if(prefix==='direct'){state.pickedProduct=p;state.pickQty=Math.min(state.pickQty||1,Math.max(1,Number(p?.stock||1)));$('#directQtyPick').textContent=state.pickQty;$('#directAdd').disabled=sold}else{state.livePicked=p;state.livePickQty=Math.min(state.livePickQty||1,Math.max(1,Number(p?.stock||1)));$('#liveManualQty').textContent=state.livePickQty;$('#liveManualAdd').disabled=sold}if(sold&&p)toast(`${p.no}번 ${p.color} ${p.size} 옵션은 품절입니다.`)}
async function searchDirectProduct(force=false){
 const no=productCode($('#directSearch').value),seq=++state.searchSeq.direct;$('#directSearch').value=no;
 if(!no)return toast('상품번호를 입력해주세요.');
 try{busy(true,'상품정보 확인 중...');await lookupProduct(no,force);
  if(seq!==state.searchSeq.direct||productCode($('#directSearch').value)!==no)return;
  if(!fillProductPicker('direct',no))throw new Error('상품정보를 찾지 못했습니다.');
  $('#directProductBox').classList.remove('hidden');state.pickQty=1;$('#directQtyPick').textContent='1';
 }catch(e){if(seq===state.searchSeq.direct){$('#directProductBox').classList.add('hidden');toast(e.message)}}
 finally{if(seq===state.searchSeq.direct)busy(false)}
}
async function searchLiveManualProduct(force=false,preserveColor=''){
 const no=productCode($('#liveManualSearch').value),seq=++state.searchSeq.liveManual;$('#liveManualSearch').value=no;
 if(!no)return toast('상품번호를 입력해주세요.');
 try{busy(true,'상품정보 확인 중...');await lookupProduct(no,force);
  if(seq!==state.searchSeq.liveManual||productCode($('#liveManualSearch').value)!==no)return;
  if(!fillProductPicker('liveManual',no,preserveColor))throw new Error('상품정보를 찾지 못했습니다.');
  $('#liveManualBox').classList.remove('hidden');state.livePickQty=1;$('#liveManualQty').textContent='1';
 }catch(e){if(seq===state.searchSeq.liveManual){$('#liveManualBox').classList.add('hidden');toast(e.message)}}
 finally{if(seq===state.searchSeq.liveManual)busy(false)}
}
function addPickedProduct(){const p=state.pickedProduct;if(!p)return toast('상품을 먼저 검색해주세요.');const max=Number(p.stock||0);if(max<=0)return toast('현재 주문가능수량이 없습니다.');let x=state.cart.find(x=>String(x.productNo)===String(p.no)&&x.color===p.color&&x.size===p.size),already=x?Number(x.qty||0):0;if(already+state.pickQty>max)return toast('장바구니 포함 주문가능수량은 '+max+'개입니다.');if(x)x.qty+=state.pickQty;else state.cart.push({productNo:p.no,name:p.name,color:p.color,size:p.size,qty:state.pickQty,price:p.price,stock:p.stock});renderDirectCart();updateTotals('direct');$('#directSearch').value='';$('#directProductBox').classList.add('hidden');$('#directSearch').focus();toast('상품을 담았습니다.')}
function addLivePicked(){
 const p=state.livePicked;if(!p)return toast('상품을 먼저 검색해주세요.');const max=Number(p.stock||0);if(max<=0)return toast('현재 주문가능수량이 없습니다.');
 let pi=Number.isInteger(state.pendingPickIndex)?state.pendingPickIndex:-1,pend=pi>=0?state.pending[pi]:null;
 if(pend&&(String(pend.productNo)!==String(p.no)||(pend.color&&pend.color!==p.color)||(pend.size&&pend.size!==p.size)))return toast('댓글에 지정된 상품과 옵션을 선택해주세요.');
 if(!pend){pi=state.pending.findIndex(z=>String(z.productNo)===String(p.no)&&(!z.color||z.color===p.color)&&(!z.size||z.size===p.size));pend=pi>=0?state.pending[pi]:null;}
 let x=state.reservations.find(x=>livePurchasableV757(x)&&String(x.productNo)===String(p.no)&&x.color===p.color&&x.size===p.size),already=x?Number(x.qty||0):0;
 // A partial comment refined to an already imported option is not an additional order.
 const sameLinked=x&&pend&&(x.messageIds||[]).length;
 const wanted=sameLinked?Math.max(already,state.livePickQty):already+state.livePickQty;
 if(wanted>max)return toast('주문에 담긴 수량 포함 주문가능수량은 '+max+'개입니다.');
 const ids=pend&&pend.messageId?[String(pend.messageId)]:[];
 if(x){x.qty=wanted;x.stock=max;x.messageIds=[...new Set([...(x.messageIds||[]),...ids])];}
 else state.reservations.push({productNo:p.no,color:p.color,size:p.size,qty:state.livePickQty,messageId:ids[0]||'',messageIds:ids,name:p.name,price:p.price,stock:p.stock});
 if(pi>=0)state.pending.splice(pi,1);state.pendingPickIndex=-1;renderLiveItems();updateTotals('live');$('#liveManualSearch').value='';$('#liveManualBox').classList.add('hidden');$('#liveManualSearch').focus();toast('주문에 추가했습니다.');
}

function renderDirectCart(){$('#directCart').innerHTML=state.cart.map((x,i)=>`<div class="customer-item-line"><div class="item-main"><small>상품번호 ${esc(x.productNo)}</small><b>${esc(x.name)}</b><span>칼라: ${esc(x.color)}　|　사이즈: ${esc(x.size)}</span></div><div class="qtybox"><button type="button" onclick="directCartQty(${i},-1)">−</button><b>${x.qty}</b><button type="button" onclick="directCartQty(${i},1)">+</button></div><strong>${money(x.price*x.qty)}</strong><button class="item-delete" onclick="removeDirect(${i})">삭제</button></div>`).join('')||'<div class="empty-list">상품번호를 검색해서 여러 상품을 계속 담아주세요.</div>';const c=$('#directCartCount');if(c)c.textContent='총 '+state.cart.reduce((n,x)=>n+Number(x.qty||0),0)+'개'}
window.removeDirect=i=>{state.cart.splice(i,1);renderDirectCart();updateTotals('direct')};window.directCartQty=(i,d)=>{const x=state.cart[i];if(!x)return;const p=optionsForNo(x.productNo).find(p=>p.color===x.color&&p.size===x.size),max=Math.max(1,Number((p&&p.stock)||x.stock||1));x.qty=Math.max(1,Math.min(max,Number(x.qty||1)+d));renderDirectCart();updateTotals('direct')};
function selectPayment(mode,val){$('#'+mode+'Payment').value=val;$$(`[data-pay-target="${mode}"]`).forEach(b=>{b.classList.toggle('active',b.dataset.pay===val);const s=b.querySelector('span');if(s)s.textContent=b.classList.contains('active')?'◉':'○'});const w=$('#'+mode+'DepositorWrap');if(w)w.classList.toggle('hidden',val!=='bank');updateTotals(mode)}
function selectShipping(mode,val){$('#'+mode+'ShippingType').value=val;$$(`[data-ship-target="${mode}"]`).forEach(b=>{b.classList.toggle('active',b.dataset.ship===val);const s=b.querySelector('span');if(s)s.textContent=b.classList.contains('active')?'◉':'○'});updateTotals(mode);scheduleContext(mode)}
function getItems(mode){return mode==='live'?getLiveCart():state.cart}
function identity(mode){if(mode==='direct')return{nickname:cleanNick($('#directNick').value),receiver:$('#directReceiver').value.trim(),phone:$('#directPhone').value.trim()};return{nickname:cleanNick(state.selectedNickname||$('#liveNick2').value||$('#liveNick').value),receiver:$('#liveReceiver').value.trim(),phone:$('#livePhone2').value.trim()}}
async function refreshContext(mode){const x=identity(mode),digits=x.phone.replace(/\D/g,''),seq=++state.ctxSeq[mode];if(!x.nickname||!x.receiver||digits.length<10){state.ctx[mode]=null;updateTotals(mode);return}try{const r=await api('customer_context',x,7000);if(seq!==state.ctxSeq[mode])return;state.ctx[mode]=r;updateTotals(mode)}catch(e){if(seq!==state.ctxSeq[mode])return;state.ctx[mode]=null;updateTotals(mode)}}
const scheduleContext=debounce(mode=>refreshContext(mode),900);
function updateTotals(mode){if(mode==='live'&&!getLiveCart().length){['Subtotal','Shipping','Total'].forEach(k=>$('#live'+k).textContent=money(0));return;}const subtotal=getItems(mode).reduce((s,x)=>s+Number(x.price||0)*Number(x.qty||0),0),ctx=state.ctx[mode]||{},free=!!state.config.freeShippingEvent||!!ctx.freeShipping,threshold=Number(state.config.freeShippingThreshold||200000),basic=Number(state.config.shipping??4000),island=Number(state.config.islandShipping??7000),shipType=$('#'+mode+'ShippingType').value,prevSubtotal=Number(ctx.previousSubtotal||0),prevFees=Number(ctx.previousFees||0),islandSeen=!!ctx.islandSeen||shipType==='island',desired=free||prevSubtotal+subtotal>=threshold?0:(islandSeen?island:basic),rawAdj=desired-prevFees,ship=rawAdj<0?0:rawAdj,base=Math.max(0,subtotal+ship),rate=ctx.taxExcluded?0:Number(state.config.cardExtraRate??0.10),total=$('#'+mode+'Payment').value==='card'?Math.round(base*(1+rate)):base;$('#'+mode+'Subtotal').textContent=money(subtotal);$('#'+mode+'Shipping').textContent=rawAdj<0?'무료배송 · 기존 배송비 자동차감':(ship===0?'추가 배송비 없음':money(ship));$('#'+mode+'Total').textContent=money(total);const badge=$('#'+mode+'VipBadge');if(badge){badge.classList.toggle('hidden',!ctx.isVip);badge.textContent=ctx.isVip?'VIP 적용 · '+(ctx.freeShipping?'무료배송':'배송비 기본')+' · '+(ctx.taxExcluded?'카드 부가세 제외':'카드 부가세 적용'):''}}
function valuesFor(mode){if(mode==='direct')return{orderSource:'직접입력',nickname:sanitizeNickInput($('#directNick')),receiver:$('#directReceiver').value.trim(),phone:$('#directPhone').value.trim(),zip:$('#directZip').value,address:$('#directAddress').value.trim(),detailAddress:$('#directDetail').value.trim(),memo:$('#directMemo').value.trim(),paymentMethod:$('#directPayment').value,depositorName:$('#directPayment').value==='bank'?$('#directDepositor').value.trim():'',shippingType:$('#directShippingType').value,items:state.cart};return{orderSource:'불러오기',nickname:cleanNick(state.loadedNickname||state.selectedNickname||$('#liveNick').value),receiver:$('#liveReceiver').value.trim(),phone:$('#livePhone2').value.trim(),zip:$('#liveZip').value,address:$('#liveAddress').value.trim(),detailAddress:$('#liveDetail').value.trim(),memo:$('#liveMemo').value.trim(),paymentMethod:$('#livePayment').value,depositorName:$('#livePayment').value==='bank'?$('#liveDepositor').value.trim():'',shippingType:$('#liveShippingType').value,broadcastId:state.liveBroadcastId||'',items:getLiveCart()}}
async function submitCheckout(mode){
 if(state.submitInProgress)return;
 if(mode==='live'&&!liveImportAllowedV758()&&!state.submitToken){setLiveResult(LIVE_OFF_V758,'error');return toast(LIVE_OFF_V758);}
 const d=valuesFor(mode),btn=$('#'+mode+'Submit');
 if(!d.nickname||!d.receiver||d.phone.replace(/\D/g,'').length<10||!d.address)return toast('배송지 정보를 모두 입력해주세요.');
 if(d.paymentMethod==='bank'&&!d.depositorName)return toast('입금자명을 입력해주세요.');
 if(!confirmChangedShipping(mode,d))return;
 if(mode==='live'&&state.pending.length)return toast('옵션 선택이 필요한 댓글 주문을 먼저 확인해주세요.');
 if(!d.items.length)return toast('주문상품이 없습니다.');
 state.submitInProgress=true;
 if(btn){btn.disabled=true;btn.dataset.oldText=btn.textContent;btn.textContent='주문서 전송 중...'}
 try{
  busy(true,'주문서를 안전하게 저장하고 있어요');
  // 제출 직전 설정 조회는 캐시를 활용하고, 실패해도 주문 저장을 차단하지 않습니다.
  await loadConfig(false);
  if(mode==='live'&&!liveImportAllowedV758()&&!state.submitToken){setLiveResult(LIVE_OFF_V758,'error');toast(LIVE_OFF_V758);return;}
  if(!state.submitToken)state.submitToken=(globalThis.crypto&&crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random());
  d.clientRequestId=state.submitToken;
  let r,uncertain=false;
  try{r=await api('submit_order',d,20000)}
  catch(e){if(!['TIMEOUT','NETWORK'].includes(e.code))throw e;uncertain=true}
  if(uncertain){
   for(let i=0;i<5&&!r;i++){
    $('#busyText').textContent='주문 저장 결과를 확인하고 있어요 ('+(i+1)+'/5)';
    await new Promise(resolve=>setTimeout(resolve,1200+i*500));
    try{const chk=await api('request_status',{clientRequestId:state.submitToken},7500);if(chk&&chk.found)r=chk}catch(_e){}
   }
  }
  if(mode==='live'&&r&&r.needsReview){
   const submitted=state.reservations.filter(livePurchasableV757);
   (r.review||[]).forEach(z=>{const x=submitted[z.index];if(!x)return;x.stock=Math.max(0,Number(z.stock)||0);if(x.stock<=0){x.soldOut=true;x.blocked=z.reason||'품절';}else x.qty=Math.min(x.qty,x.stock);});
   state.submitToken='';renderLiveItems();updateTotals('live');setLiveResult('재고 또는 댓글 상태가 변경되어 주문은 저장되지 않았어요. 변경된 상품과 결제금액을 확인하고 제출 버튼을 다시 눌러주세요.','error');
   alert('재고/댓글 상태가 변경되었습니다. 변경된 상품과 금액을 확인해주세요. 아직 주문이 저장되지 않았습니다.');return;
  }
  if(!r||!r.success)throw new Error('서버 응답이 지연되어 저장 여부를 확인하지 못했습니다. 다시 제출하기 전에 주문조회에서 확인하거나 잠시 후 같은 버튼을 눌러주세요.');
  state.submitToken='';saveLocalShipping(mode);renderComplete(r);
 }catch(e){if(mode==='live'&&handleLiveDisabledV758(e)){state.submitToken='';toast(LIVE_OFF_V758);return;}toast(e.message||'주문서 제출에 실패했습니다.');if(e.message&&e.message.includes('저장 여부를 확인하지 못했습니다'))alert(e.message)}
 finally{state.submitInProgress=false;busy(false);if(btn){btn.disabled=mode==='live'&&!liveImportAllowedV758()&&!state.submitToken;btn.textContent=btn.dataset.oldText||'제출하기'}}
}
function renderComplete(r){state.lastOrderNo=r.orderNo||'';show('completeScreen');$('#completeNo').textContent=r.orderNo||'';$('#completeCount').textContent=r.totalQty||((r.items||[]).length);const info=[['▣','주문일시',r.orderDate],['●','주문자 닉네임',r.nickname],['●','수령인',r.receiver],['☎','연락처',r.phone],['⌖','배송지',r.address],['▤','배송메시지',r.memo||'-'],['💳','결제수단',r.paymentMethod||'-'],['₩','결제금액',money(r.total||0)]];$('#completeInfo').innerHTML=info.map(x=>`<div class="complete-info-row"><span class="info-icon">${x[0]}</span><b>${x[1]}</b><em>${esc(x[2])}</em></div>`).join('');$('#completeItems').innerHTML=(r.items||[]).map(x=>`<div class="complete-item-line"><span>${esc(x)}</span></div>`).join('');$('#completeTotal').textContent=money(r.total);$('#bandBtn').href=r.bandUrl||state.config.bandUrl;}
// Shipping address is persisted only for the current device/browser. Never silently reuse a prior detail address.
function saveLocalShipping(mode='direct'){
 const p=mode==='live'?'live':'direct';
 const v={nickname:p==='live'?cleanNick(state.selectedNickname||$('#liveNick2').value||$('#liveNick').value):sanitizeNickInput($('#directNick')),
 receiver:$('#'+p+'Receiver').value.trim(),phone:$('#'+p+'Phone'+(p==='live'?'2':'')).value.trim(),
 address:$('#'+p+'Address').value.trim(),detail:$('#'+p+'Detail').value.trim(),zip:$('#'+p+'Zip').value.trim(),memo:$('#'+p+'Memo').value.trim(),depositor:$('#'+p+'Depositor').value.trim()};
 try{if(v.address&&v.phone.replace(/\D/g,'').length>=10)localStorage.setItem('ssinne_shipping',JSON.stringify(v))}catch(e){}
}
function getLocalShipping(){try{return JSON.parse(localStorage.getItem('ssinne_shipping')||'null')}catch(e){return null}}
function restoreShippingFields(mode){
 const v=getLocalShipping();if(!v)return;
 const p=mode==='live'?'live':'direct';
 if(mode==='direct')$('#directNick').value=cleanNick(v.nickname||'');
 const dep=$('#'+p+'Depositor');if(dep&&!dep.value.trim())dep.value=v.depositor||v.receiver||'';
 // Do not overwrite a newly selected customer's existing values.
 const fields={Receiver:v.receiver,Phone:v.phone,Address:v.address,Detail:v.detail,Zip:v.zip,Memo:v.memo};
 for(const [field,value] of Object.entries(fields)){
  const id=p+(field==='Phone'&&p==='live'?'Phone2':field),el=$('#'+id);
  if(el&&!el.value.trim())el.value=value||'';
 }
 scheduleContext(mode);
}
function restoreLocalShipping(){restoreShippingFields('direct')}
function confirmChangedShipping(mode,d){
 const old=getLocalShipping();if(!old||!old.address)return true;
 const digits=x=>String(x||'').replace(/\D/g,'');
 if(digits(old.phone)!==digits(d.phone))return true;
 const changed=['address','detail','zip'].some(k=>String(old[k]||'').trim()!==String(k==='detail'?d.detailAddress:d[k]||'').trim());
 return !changed||window.confirm('이전에 저장한 배송지와 주소 또는 상세주소가 다릅니다.\n\n기존: '+old.address+' '+(old.detail||'')+'\n현재: '+d.address+' '+(d.detailAddress||'')+'\n\n변경한 배송지로 주문하시겠습니까?');
}
async function refreshCurrentProduct(mode){const no=mode==='direct'?$('#directSearch').value:$('#liveManualSearch').value;if(!no)return toast('먼저 상품번호를 입력해주세요.');if(mode==='direct')return searchDirectProduct(true);return searchLiveManualProduct(true)}
async function init(){
 updateLiveImportUIV758();$('#goLive').onclick=async()=>{await loadConfig(true,Date.now()-state.configLoadedAt>5000);if(!liveImportAllowedV758())return toast(LIVE_OFF_V758);show('liveScreen');restoreShippingFields('live')};$('#goDirect').onclick=()=>{show('directScreen');loadConfig(false);restoreLocalShipping()};$('#backBtn').onclick=()=>{show('homeScreen');loadConfig(false,true)};const refresh=$('#liveImportRefresh');if(refresh)refresh.onclick=()=>loadConfig(true,true);
 $('#liveManualSearch').addEventListener('input',()=>{state.pendingPickIndex=-1;});$('#liveNick').addEventListener('input',()=>{if(state.liveLoading||state.loadedNickname&&cleanNick($('#liveNick').value)!==state.loadedNickname){state.loadedNickname='';state.selectedNickname='';state.reservations=[];state.pending=[];state.pendingPickIndex=-1;$('#liveLoaded').classList.add('hidden');state.liveLoadSeq++;}});$('#liveNick').addEventListener('input',debounce(searchLiveNick,1000));$('#liveNick').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();loadLiveOrder()}});$('#liveNick').addEventListener('paste',()=>setTimeout(()=>sanitizeNickInput($('#liveNick')),0));$('#liveLoad').onclick=loadLiveOrder;const liveDirect=$('#liveDirectFallback');if(liveDirect)liveDirect.onclick=moveLiveToDirectV758;const pauseDirect=$('#livePauseDirect');if(pauseDirect)pauseDirect.onclick=moveLiveToDirectV758;$('#directNick').addEventListener('input',e=>sanitizeNickInput(e.target));$('#directNick').addEventListener('paste',()=>setTimeout(()=>sanitizeNickInput($('#directNick')),0));
 $('#directSearch').addEventListener('input',e=>e.target.value=productCode(e.target.value));$('#directSearchBtn').onclick=()=>searchDirectProduct(false);$('#directSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();searchDirectProduct(false)}});$('#directCatalogRefresh').onclick=()=>refreshCurrentProduct('direct');$('#liveCatalogRefresh').onclick=()=>refreshCurrentProduct('live');$('#liveCatalogRefresh2').onclick=()=>refreshCurrentProduct('live');
 $('#directColor').onchange=()=>refreshPickerSizes('direct',$('#directSearch').value);$('#directSize').onchange=()=>updatePickerSelection('direct',$('#directSearch').value);$('#directMinus').onclick=()=>{state.pickQty=Math.max(1,state.pickQty-1);$('#directQtyPick').textContent=state.pickQty};$('#directPlus').onclick=()=>{const m=Math.max(1,Number(state.pickedProduct?.stock||1));state.pickQty=Math.min(m,state.pickQty+1);$('#directQtyPick').textContent=state.pickQty};$('#directAdd').onclick=addPickedProduct;
 $('#liveManualSearch').addEventListener('input',e=>e.target.value=productCode(e.target.value));$('#liveManualSearchBtn').onclick=()=>searchLiveManualProduct(false);$('#liveManualSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();searchLiveManualProduct(false)}});$('#liveManualColor').onchange=()=>refreshPickerSizes('liveManual',$('#liveManualSearch').value);$('#liveManualSize').onchange=()=>updatePickerSelection('liveManual',$('#liveManualSearch').value);$('#liveManualMinus').onclick=()=>{state.livePickQty=Math.max(1,state.livePickQty-1);$('#liveManualQty').textContent=state.livePickQty};$('#liveManualPlus').onclick=()=>{const m=Math.max(1,Number(state.livePicked?.stock||1));state.livePickQty=Math.min(m,state.livePickQty+1);$('#liveManualQty').textContent=state.livePickQty};$('#liveManualAdd').onclick=addLivePicked;
 ['directNick','directReceiver','directPhone'].forEach(id=>$('#'+id)?.addEventListener('input',()=>{state.ctx.direct=null;updateTotals('direct');scheduleContext('direct')}));['directReceiver','liveReceiver'].forEach(id=>$('#'+id)?.addEventListener('input',()=>{const mode=id.startsWith('direct')?'direct':'live',dep=$('#'+mode+'Depositor');if(dep&&!dep.dataset.manuallyEdited)dep.value=$('#'+id).value.trim();}));['directDepositor','liveDepositor'].forEach(id=>$('#'+id)?.addEventListener('input',e=>{e.target.dataset.manuallyEdited='1'}));
 ['liveReceiver','livePhone2'].forEach(id=>$('#'+id)?.addEventListener('input',()=>{state.ctx.live=null;updateTotals('live');scheduleContext('live')}));
 $$('.simple-choice[data-pay-target]').forEach(b=>b.onclick=()=>selectPayment(b.dataset.payTarget,b.dataset.pay));$$('.simple-choice[data-ship-target]').forEach(b=>b.onclick=()=>selectShipping(b.dataset.shipTarget,b.dataset.ship));$('#directSubmit').onclick=()=>submitCheckout('direct');$('#liveSubmit').onclick=()=>submitCheckout('live');$('#completeCopy').onclick=copyOrderNo;
 await loadConfig(false);const refreshOnReturn=()=>{if(Date.now()-state.configLoadedAt>3000)loadConfig(false,true)};document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshOnReturn()});window.addEventListener('focus',debounce(refreshOnReturn,500));
}
document.addEventListener('DOMContentLoaded',init);

// 공통 버전 표시 (정적 HTML fallback도 같은 버전으로 갱신).
document.addEventListener('DOMContentLoaded',()=>{
  const v=(window.SSINNE_CONFIG||{}).APP_VERSION;
  if(v)document.querySelectorAll('[data-app-version]').forEach(el=>el.textContent='V'+v);
});
