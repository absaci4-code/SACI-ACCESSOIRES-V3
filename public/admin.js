const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>[...root.querySelectorAll(s)];
const admin={csrf:'',email:'',products:[],orders:[],wilayas:[],rates:[],colors:[],existingImages:[],newFiles:[],offers:[],editingId:null,activePage:'overview',ordersLoading:false,landingProducts:[],landingPages:[],landingEditingId:null,landingProductImages:[],landingSavedExtraImages:[],landingExtraFiles:[],landingImageEntries:[],optionGroups:[],phoneModelsByBrand:{},phoneEnabledBrands:[],activePhoneBrand:'',categories:[],selectedOrders:new Set()};
const money=n=>`${Number(n||0).toLocaleString('ar-DZ')} دج`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(url,opts={}){const headers={...(opts.headers||{})};if(opts.body&&!(opts.body instanceof FormData))headers['content-type']='application/json';if(!['GET','HEAD'].includes((opts.method||'GET').toUpperCase()))headers['x-csrf-token']=admin.csrf;let r;try{r=await fetch(url,{...opts,credentials:'same-origin',headers})}catch(err){console.error('[Admin API network error]',url,err);throw new Error('Network request failed: '+url)}const data=await r.json().catch(()=>({}));if(r.status===401&&url!=='/api/admin/login'){showLogin();throw new Error('Session expired. Please sign in again.')}if(!r.ok){console.error('[Admin API error]',r.status,url,data);throw new Error((data.error||'Request failed')+' (HTTP '+r.status+' - '+url+')')}return data}
function toast(s){const el=$('#adminToast');el.textContent=s;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2700)}
function message(id,s,ok=false){const el=$(id);if(el){el.textContent=s;el.className=`form-message ${ok?'success':''}`}}
function showLogin(){admin.csrf='';$('#loginScreen').style.display='grid';$('#adminApp').hidden=true}
function showApp(email){$('#loginScreen').style.display='none';$('#adminApp').hidden=false;$('#adminEmail').textContent=email||admin.email;$('#adminYear').textContent=new Date().getFullYear()}
function goPage(name){admin.activePage=name;$$('.side-nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===name));$$('.page').forEach(p=>p.classList.toggle('active',p.id===`page-${name}`));const map={overview:'نظرة عامة',products:'المنتجات والعروض',campaigns:'الكوبونات','landing-designer':'تصميم واجهة هبوط',orders:'الطلبات',reviews:'تقييمات الزبائن',delivery:'أسعار التوصيل',telegram:'ربط Telegram',appearance:'واجهة المتجر'};$('#pageTitle').textContent=map[name]||name; if(name==='overview')loadOverview();if(name==='products')loadProducts();if(name==='campaigns')loadCampaigns();if(name==='landing-designer')loadLandingDesigner();if(name==='orders')loadOrders();if(name==='reviews')loadReviews();if(name==='delivery')loadDelivery();if(name==='telegram')loadTelegram();if(name==='appearance')loadAppearance();window.scrollTo({top:0,behavior:'smooth'})}
$$('.side-nav button').forEach(b=>b.addEventListener('click',()=>goPage(b.dataset.page)));$$('[data-go]').forEach(b=>b.addEventListener('click',()=>goPage(b.dataset.go)));
async function checkSession(){try{const me=await api('/api/admin/me');admin.csrf=me.csrfToken;admin.email=me.email;showApp(me.email);await loadOverview()}catch{showLogin()}}
$('#loginForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget);$('#loginError').textContent='';const b=$('button[type="submit"]',e.currentTarget);b.disabled=true;try{const r=await api('/api/admin/login',{method:'POST',body:JSON.stringify({email:f.get('email'),password:f.get('password')})});admin.csrf=r.csrfToken;admin.email=r.email;showApp(r.email);toast('تم تسجيل الدخول بنجاح');loadOverview()}catch(err){$('#loginError').textContent=err.message}finally{b.disabled=false}});
$('#logoutBtn').addEventListener('click',async()=>{try{await api('/api/admin/logout',{method:'POST',body:'{}'})}catch{}showLogin()});
function formatDate(s){try{return new Date(s).toLocaleDateString('ar-DZ',{year:'numeric',month:'short',day:'numeric'})}catch{return '—'}}
async function loadOverview({silent=false}={}){try{const [p,o,t,stats,analytics]=await Promise.all([api('/api/admin/products'),api('/api/admin/orders'),api('/api/admin/telegram'),api('/api/admin/dashboard-stats'),api('/api/admin/analytics').catch(()=>({}))]);admin.products=p;admin.orders=o;$('#statProducts').textContent=p.filter(x=>x.active).length;$('#statOrders').textContent=Number(stats.total_count??o.length).toLocaleString('ar-DZ');$('#statNew').textContent=Number(stats.new_count??o.filter(x=>x.status==='new').length).toLocaleString('ar-DZ');$('#statTelegram').textContent=t.configured?'مُعدّ':'غير مربوط';$('#analyticsToday').textContent=Number(analytics.today_page_views||0).toLocaleString('ar-DZ');$('#analyticsSessions').textContent=Number(analytics.today_sessions||0).toLocaleString('ar-DZ');$('#analyticsMonth').textContent=Number(analytics.month_page_views||0).toLocaleString('ar-DZ');$('#analyticsSources').innerHTML=(analytics.sources||[]).length?analytics.sources.map(x=>`<span class="analytics-source">${esc(x.source)}: ${Number(x.views||0).toLocaleString('ar-DZ')}</span>`).join(''):'<span class="analytics-source">لا توجد زيارات مسجلة بعد.</span>';for(const [period,key] of [['Today','today'],['Week','week'],['Month','month'],['Year','year']]){const count=$(`#stat${period}`),amount=$(`#stat${period}Amount`);if(count)count.textContent=Number(stats[`${key}_count`]||0).toLocaleString('ar-DZ');if(amount)amount.textContent=money(stats[`${key}_total`]||0)}$('#recentOrders').innerHTML=o.length?o.slice(0,5).map(x=>`<div class="recent-row"><span><b>${esc(x.order_no)}</b><small>${esc(x.customer_name)}</small></span><span><b>${money(x.total)}</b><small>${esc(x.wilaya_name)} · ${esc(x.commune_name)}</small></span><span class="status-label">${statusAr(x.status)}</span></div>`).join(''):'<div class="muted-note">لا توجد طلبات بعد.</div>';}catch(e){if(!silent)toast(e.message)}}
function statusAr(s){return({new:'جديد',confirmed:'مؤكد',no_answer:'لم يرد',rejected:'ملغي',shipped:'تم الشحن',delivered:'تم التسليم'})[s]||s}
const palette=[['أسود','#171a1a'],['أبيض','#f4f4ef'],['رمادي','#888f94'],['فضي','#bfc8c8'],['أحمر','#cc343b'],['أزرق','#2764bb'],['أزرق سماوي','#4ca6d8'],['أخضر','#25815b'],['زيتي','#66733e'],['بنفسجي','#8353a4'],['وردي','#e7a1b8'],['ذهبي','#c7a451'],['بني','#8b563e'],['برتقالي','#e9873d'],['أصفر','#e3ce4a'],['شفاف','#d9e4df']];
function renderPalette(){$('#colorPalette').innerHTML=palette.map(([name,hex])=>`<button type="button" title="${name}" aria-label="${name}" class="palette-color" style="background:${hex}" data-palette-name="${name}" data-palette-hex="${hex}"></button>`).join('')}
function renderChosenColors(){$('#chosenColors').innerHTML=admin.colors.length?admin.colors.map((c,i)=>`<span class="color-chip"><i style="background:${esc(c.hex)}"></i>${esc(c.name)}<button type="button" data-remove-color="${i}">×</button></span>`).join(''):'<span class="empty-small">لم تختر ألواناً بعد.</span>'}
function addColor(name,hex){if(!name.trim())return toast('اكتب اسم اللون أولاً');if(admin.colors.some(c=>c.name.toLowerCase()===name.trim().toLowerCase()))return toast('هذا اللون مضاف بالفعل');admin.colors.push({name:name.trim(),hex});renderChosenColors()}
$('#colorPalette').addEventListener('click',e=>{const b=e.target.closest('[data-palette-name]');if(b){$$('.palette-color').forEach(x=>x.classList.remove('selected'));b.classList.add('selected');addColor(b.dataset.paletteName,b.dataset.paletteHex)}});
$('#chosenColors').addEventListener('click',e=>{const b=e.target.closest('[data-remove-color]');if(b){admin.colors.splice(Number(b.dataset.removeColor),1);renderChosenColors()}});
$('#addCustomColor').addEventListener('click',()=>{addColor($('#customColorName').value,$('#customColorHex').value);$('#customColorName').value=''});
function renderImages(){const items=[...admin.existingImages.map((url,i)=>({url,existing:true,index:i})),...admin.newFiles.map((f,i)=>({url:URL.createObjectURL(f),existing:false,index:i}))];$('#imagePreviewGrid').innerHTML=items.length?items.map(it=>`<div class="preview-image"><img src="${esc(it.url)}" alt="معاينة"><button type="button" data-remove-image="${it.existing?'old':'new'}:${it.index}">×</button></div>`).join(''):'<div class="empty-small">ستظهر معاينة الصور هنا.</div>'}
$('#productImages').addEventListener('change',e=>{for(const f of e.target.files){if(f.size>3*1024*1024){toast(`الصورة ${f.name} أكبر من 3MB`);continue;}if(admin.newFiles.length+admin.existingImages.length>=8){toast('الحد الأقصى 8 صور');break;}admin.newFiles.push(f)}e.target.value='';renderImages()});
$('#imagePreviewGrid').addEventListener('click',e=>{const b=e.target.closest('[data-remove-image]');if(!b)return;const [type,index]=b.dataset.removeImage.split(':');if(type==='old')admin.existingImages.splice(Number(index),1);else admin.newFiles.splice(Number(index),1);renderImages()});
function offerCard(o,i){let fields='';if(o.type==='quantity')fields=`<label>أقل كمية<input type="number" min="1" data-offer-index="${i}" data-offer-key="minQty" value="${o.minQty||2}"></label><label>سعر القطعة في العرض (دج)<input type="number" min="0" data-offer-index="${i}" data-offer-key="unitPrice" value="${o.unitPrice||0}"></label>`;if(o.type==='buy_get')fields=`<label>عدد القطع المدفوعة<input type="number" min="1" data-offer-index="${i}" data-offer-key="buyQty" value="${o.buyQty||4}"></label><label>عدد القطع المجانية<input type="number" min="1" data-offer-index="${i}" data-offer-key="freeQty" value="${o.freeQty||1}"></label>`;if(o.type==='free_shipping')fields=`<label>الكمية المطلوبة للتوصيل المجاني<input type="number" min="1" data-offer-index="${i}" data-offer-key="minQty" value="${o.minQty||3}"></label><label>وصف العرض<input type="text" data-offer-index="${i}" data-offer-key="label" value="${esc(o.label||'توصيل مجاني عند بلوغ الكمية')}"></label>`;return `<div class="offer-editor-card"><strong>${o.type==='quantity'?'سعر حسب الكمية':o.type==='buy_get'?'اشترِ واحصل على قطعة مجانية':'توصيل مجاني'}</strong><button type="button" data-remove-offer="${i}">×</button><label class="full">اسم العرض الظاهر للزبون<input type="text" data-offer-index="${i}" data-offer-key="label" value="${esc(o.label||'') }" placeholder="مثال: سعر خاص عند شراء 3 قطع"></label>${fields}</div>`}
function renderOffers(){$('#offerEditorList').innerHTML=admin.offers.length?admin.offers.map(offerCard).join(''):'<div class="empty-small">لا توجد عروض مضافة لهذا المنتج.</div>'}
$('#offerEditorList').addEventListener('input',e=>{const el=e.target.closest('[data-offer-index]');if(!el)return;const o=admin.offers[Number(el.dataset.offerIndex)];o[el.dataset.offerKey]=['label'].includes(el.dataset.offerKey)?el.value:Number(el.value)});
$('#offerEditorList').addEventListener('click',e=>{const b=e.target.closest('[data-remove-offer]');if(b){admin.offers.splice(Number(b.dataset.removeOffer),1);renderOffers()}});
$$('[data-add-offer]').forEach(b=>b.addEventListener('click',()=>{const type=b.dataset.addOffer;const base={type,label:''};if(type==='quantity')Object.assign(base,{minQty:2,unitPrice:0,label:'سعر خاص حسب الكمية'});if(type==='buy_get')Object.assign(base,{buyQty:4,freeQty:1,label:'اشترِ 4 واحصل على قطعة مجاناً'});if(type==='free_shipping')Object.assign(base,{minQty:3,label:'توصيل مجاني عند شراء 3 قطع'});admin.offers.push(base);renderOffers()}));
function renderOptionGroups(){
  const list=$('#optionGroupList'),parent=$('#optionParentGroup');if(!list||!parent)return;
  list.innerHTML=admin.optionGroups.length?admin.optionGroups.map((g,i)=>`<div class="option-group-chip"><div><b>${esc(g.name)}</b><small>${g.dependsOn?`تابع لـ ${esc(g.dependsOn)} · `:''}${g.required?'إلزامي':'اختياري'} · ${g.dependsOn?Object.entries(g.optionsByParent||{}).map(([k,v])=>`${esc(k)}: ${esc(v.join('، '))}`).join(' | '):esc((g.values||[]).join('، '))}</small></div><button type="button" data-remove-option-group="${i}">إزالة</button></div>`).join(''):'<span class="empty-small">لا توجد خيارات مضافة لهذا المنتج.</span>';
  const parents=admin.optionGroups.filter(g=>!g.dependsOn&&(g.values||[]).length);
  parent.innerHTML='<option value="">اختر المجموعة الأساسية</option>'+parents.map(g=>`<option value="${esc(g.name)}">${esc(g.name)}</option>`).join('');
}
function optionValuesFromText(value){return String(value||'').split(/[\n,،|]+/).map(x=>x.trim()).filter(Boolean).slice(0,50)}
const PHONE_BRAND_GROUP='نوع الهاتف',PHONE_MODEL_GROUP='موديل الهاتف';
function phoneCatalog(){return window.SACI_PHONE_CATALOG||{}}
function renderPhoneBrandList(){
  const host=$('#phoneBrandList');if(!host)return;
  const catalog=phoneCatalog();
  host.innerHTML=Object.entries(catalog).map(([brand,models])=>`<label class="phone-brand-choice"><input type="checkbox" data-phone-brand="${esc(brand)}" ${admin.phoneEnabledBrands.includes(brand)?'checked':''}><span><b>${esc(brand)}</b><small>${models.length} موديل متاح في القائمة</small></span><i>✓</i></label>`).join('');
  $('#phoneBrandCount').textContent=admin.phoneEnabledBrands.length?`تم اختيار ${admin.phoneEnabledBrands.length} شركة`:'لم تختر شركات بعد.';
}
function renderPhoneBrands(){
  const select=$('#phoneBrandSelect');if(!select)return;
  const brands=admin.phoneEnabledBrands.length?admin.phoneEnabledBrands:Object.keys(phoneCatalog());
  if(!admin.activePhoneBrand||!brands.includes(admin.activePhoneBrand))admin.activePhoneBrand=brands[0]||'';
  select.innerHTML=brands.map(brand=>`<option value="${esc(brand)}">${esc(brand)}</option>`).join('');
  select.value=admin.activePhoneBrand;select.disabled=!admin.phoneEnabledBrands.length;
  renderPhoneModelList();
}
function renderPhoneModelList(){
  const host=$('#phoneModelList');if(!host)return;
  const brand=admin.activePhoneBrand,query=($('#phoneModelSearch')?.value||'').trim().toLowerCase();
  if(!brand||!admin.phoneEnabledBrands.includes(brand)){host.innerHTML='<div class="empty-small">اختر شركة من زر «دمج الهواتف» أولاً.</div>';return;}
  const models=phoneCatalog()[brand]||[],selected=admin.phoneModelsByBrand[brand]||[];
  const shown=models.filter(model=>!query||model.toLowerCase().includes(query));
  host.innerHTML=shown.length?shown.map(model=>`<label class="phone-model-choice"><input type="checkbox" data-phone-model="${esc(model)}" ${selected.includes(model)?'checked':''}><span>${esc(model)}</span></label>`).join(''):'<div class="empty-small">لا توجد موديلات مطابقة. يمكنك إضافة موديل جديد أسفل القائمة.</div>';
  $('#selectVisiblePhoneModels')?.toggleAttribute('disabled',!shown.length);
}
function renderSelectedPhoneSummary(){
  const host=$('#phoneSelectedSummary');if(!host)return;
  const chosen=Object.entries(admin.phoneModelsByBrand).flatMap(([brand,models])=>models.map(model=>({brand,model})));
  host.innerHTML=chosen.length?`<b>الموديلات المختارة (${chosen.length})</b><div class="phone-selected-chips">${chosen.map((item,index)=>`<span class="phone-selected-chip">${esc(item.brand)} · ${esc(item.model)} <button type="button" data-remove-phone-model="${index}" aria-label="إزالة">×</button></span>`).join('')}</div>`:'<div class="empty-small">لم تختر أي موديل بعد.</div>';
  const summary=$('#phoneSetupSummary');if(summary)summary.textContent=admin.phoneEnabledBrands.length?`تم اختيار ${admin.phoneEnabledBrands.length} شركة و${chosen.length} موديل. لن تظهر هذه الاختيارات للزبون إلا بعد حفظ المنتج.`:'هذه الميزة اختيارية. استخدمها فقط إذا كان المنتج مناسباً لهواتف أو موديلات محددة.';
}
function resetPhoneSelection(){
  admin.phoneModelsByBrand={};admin.phoneEnabledBrands=[];admin.activePhoneBrand=Object.keys(phoneCatalog())[0]||'';
  if($('#phoneModelSearch'))$('#phoneModelSearch').value='';
  if($('#phoneBrandStage'))$('#phoneBrandStage').hidden=true;
  if($('#phoneModelStage'))$('#phoneModelStage').hidden=true;
  if($('#mergePhoneModelsBtn'))$('#mergePhoneModelsBtn').disabled=true;
  renderPhoneBrandList();renderPhoneBrands();renderSelectedPhoneSummary();
}
function loadPhoneSelectionFromGroups(){
  admin.phoneModelsByBrand={};
  const brandGroup=admin.optionGroups.find(group=>group.name===PHONE_BRAND_GROUP);
  const modelGroup=admin.optionGroups.find(group=>group.name===PHONE_MODEL_GROUP&&group.dependsOn===PHONE_BRAND_GROUP);
  if(brandGroup&&modelGroup){
    admin.phoneEnabledBrands=[...(brandGroup.values||[])];
    for(const brand of admin.phoneEnabledBrands){
      const models=[...(modelGroup.optionsByParent?.[brand]||[])];
      if(models.length){admin.phoneModelsByBrand[brand]=models;phoneCatalog()[brand]=[...new Set([...(phoneCatalog()[brand]||[]),...models])];}
    }
    admin.activePhoneBrand=admin.phoneEnabledBrands[0]||'';
    $('#phoneModelStage').hidden=true;$('#phoneBrandStage').hidden=true;
  } else {admin.phoneEnabledBrands=[];admin.activePhoneBrand=Object.keys(phoneCatalog())[0]||'';}
  if($('#phoneModelSearch'))$('#phoneModelSearch').value='';
  $('#mergePhoneModelsBtn').disabled=!admin.phoneEnabledBrands.length;
  renderPhoneBrandList();renderPhoneBrands();renderSelectedPhoneSummary();
}
$('#mergePhonesBtn')?.addEventListener('click',()=>{
  const stage=$('#phoneBrandStage');stage.hidden=!stage.hidden;
  if(!stage.hidden){$('#phoneModelStage').hidden=true;renderPhoneBrandList();}
});
$('#mergePhoneModelsBtn')?.addEventListener('click',()=>{
  if(!admin.phoneEnabledBrands.length)return toast('اضغط «دمج الهواتف» واختر شركة واحدة على الأقل أولاً.');
  const stage=$('#phoneModelStage');stage.hidden=!stage.hidden;
  if(!stage.hidden){$('#phoneBrandStage').hidden=true;renderPhoneBrands();}
});
$('#phoneBrandList')?.addEventListener('change',e=>{
  const input=e.target.closest('[data-phone-brand]');if(!input)return;
  const brand=input.dataset.phoneBrand;
  if(input.checked&&!admin.phoneEnabledBrands.includes(brand))admin.phoneEnabledBrands.push(brand);
  if(!input.checked){admin.phoneEnabledBrands=admin.phoneEnabledBrands.filter(x=>x!==brand);delete admin.phoneModelsByBrand[brand];}
  admin.activePhoneBrand=admin.phoneEnabledBrands[0]||'';
  $('#mergePhoneModelsBtn').disabled=!admin.phoneEnabledBrands.length;
  renderPhoneBrandList();renderPhoneBrands();renderSelectedPhoneSummary();
});
$('#confirmPhoneBrandsBtn')?.addEventListener('click',()=>{
  if(!admin.phoneEnabledBrands.length)return toast('اختر شركة واحدة على الأقل.');
  admin.activePhoneBrand=admin.phoneEnabledBrands[0];$('#phoneBrandStage').hidden=true;$('#phoneModelStage').hidden=false;renderPhoneBrands();toast('تم حفظ الشركات مؤقتاً. اختر الموديلات الآن.');
});
$('#clearPhoneOptionsBtn')?.addEventListener('click',()=>{
  admin.optionGroups=admin.optionGroups.filter(g=>g.name!==PHONE_BRAND_GROUP&&g.name!==PHONE_MODEL_GROUP&&g.dependsOn!==PHONE_BRAND_GROUP);
  resetPhoneSelection();renderOptionGroups();toast('تم إلغاء توافق الهاتف لهذا المنتج.');
});
$('#phoneBrandSelect')?.addEventListener('change',e=>{admin.activePhoneBrand=e.target.value;renderPhoneModelList()});
$('#phoneModelSearch')?.addEventListener('input',renderPhoneModelList);
$('#phoneModelList')?.addEventListener('change',e=>{
  const input=e.target.closest('[data-phone-model]');if(!input)return;
  const brand=admin.activePhoneBrand,model=input.dataset.phoneModel;
  admin.phoneModelsByBrand[brand] ||= [];
  if(input.checked&&!admin.phoneModelsByBrand[brand].includes(model))admin.phoneModelsByBrand[brand].push(model);
  if(!input.checked)admin.phoneModelsByBrand[brand]=admin.phoneModelsByBrand[brand].filter(value=>value!==model);
  if(!admin.phoneModelsByBrand[brand].length)delete admin.phoneModelsByBrand[brand];
  renderSelectedPhoneSummary();
});
$('#selectVisiblePhoneModels')?.addEventListener('click',()=>{
  const brand=admin.activePhoneBrand,visible=$$('#phoneModelList [data-phone-model]').map(input=>input.dataset.phoneModel);
  if(!brand)return;
  admin.phoneModelsByBrand[brand] ||= [];
  admin.phoneModelsByBrand[brand]=[...new Set([...admin.phoneModelsByBrand[brand],...visible])];
  renderPhoneModelList();renderSelectedPhoneSummary();
});
$('#phoneSelectedSummary')?.addEventListener('click',e=>{
  const button=e.target.closest('[data-remove-phone-model]');if(!button)return;
  const chosen=Object.entries(admin.phoneModelsByBrand).flatMap(([brand,models])=>models.map(model=>({brand,model})));
  const item=chosen[Number(button.dataset.removePhoneModel)];if(!item)return;
  admin.phoneModelsByBrand[item.brand]=(admin.phoneModelsByBrand[item.brand]||[]).filter(model=>model!==item.model);
  if(!admin.phoneModelsByBrand[item.brand].length)delete admin.phoneModelsByBrand[item.brand];
  renderPhoneModelList();renderSelectedPhoneSummary();
});
$('#addCustomPhoneModel')?.addEventListener('click',()=>{
  const model=$('#customPhoneModel').value.trim(),brand=admin.activePhoneBrand;
  if(!brand||!admin.phoneEnabledBrands.includes(brand)||!model)return toast('اختر شركة من خطوة «دمج الهواتف» واكتب اسم الموديل.');
  const models=phoneCatalog()[brand]||(phoneCatalog()[brand]=[]);
  const existing=models.find(item=>item.toLowerCase()===model.toLowerCase());
  const finalModel=existing||model;
  if(!existing)models.push(model);
  admin.phoneModelsByBrand[brand] ||= [];
  if(!admin.phoneModelsByBrand[brand].includes(finalModel))admin.phoneModelsByBrand[brand].push(finalModel);
  $('#customPhoneModel').value='';renderPhoneModelList();renderSelectedPhoneSummary();toast('تمت إضافة الموديل لهذا المنتج.');
});
$('#applyPhoneOptions')?.addEventListener('click',()=>{
  const missing=admin.phoneEnabledBrands.filter(brand=>!(admin.phoneModelsByBrand[brand]||[]).length);
  if(!admin.phoneEnabledBrands.length)return toast('اختر الهواتف أولاً من زر «دمج الهواتف».');
  if(missing.length)return toast(`اختر موديلًا واحداً على الأقل لهذه الشركات: ${missing.join('، ')}`);
  const entries=admin.phoneEnabledBrands.map(brand=>[brand,[...new Set(admin.phoneModelsByBrand[brand]||[])]]).filter(([,models])=>models.length);
  const replaced=new Set([PHONE_BRAND_GROUP,PHONE_MODEL_GROUP]);
  admin.optionGroups=admin.optionGroups.filter(group=>!replaced.has(group.name)&&!replaced.has(group.dependsOn));
  admin.optionGroups.push(
    {name:PHONE_BRAND_GROUP,required:true,values:entries.map(([brand])=>brand)},
    {name:PHONE_MODEL_GROUP,required:true,values:[],dependsOn:PHONE_BRAND_GROUP,optionsByParent:Object.fromEntries(entries)}
  );
  renderOptionGroups();renderSelectedPhoneSummary();$('#phoneBrandStage').hidden=true;$('#phoneModelStage').hidden=true;
  toast(`تم دمج ${entries.length} شركات و${entries.reduce((total,[,models])=>total+models.length,0)} موديل مع هذا المنتج.`);
});
$('#addOptionGroup')?.addEventListener('click',()=>{const name=$('#optionGroupName').value.trim(),values=optionValuesFromText($('#optionGroupValues').value);if(!name||!values.length)return toast('أدخل اسم الاختيار وقيمة واحدة على الأقل.');if(admin.optionGroups.some(g=>g.name===name))return toast('اسم الاختيار موجود بالفعل.');admin.optionGroups.push({name,required:$('#optionGroupRequired').checked,values});$('#optionGroupName').value='';$('#optionGroupValues').value='';renderOptionGroups()});
$('#addDependentOption')?.addEventListener('click',()=>{const name=$('#optionChildName').value.trim(),dependsOn=$('#optionParentGroup').value,mapText=$('#optionChildMap').value;const optionsByParent={};for(const line of mapText.split('\n')){const at=line.indexOf(':');if(at<1)continue;const key=line.slice(0,at).trim(),values=optionValuesFromText(line.slice(at+1));if(key&&values.length)optionsByParent[key]=values;}if(!name||!dependsOn||!Object.keys(optionsByParent).length)return toast('أدخل اسم الموديل والمجموعة الأساسية وقائمة الطرازات لكل قيمة.');if(admin.optionGroups.some(g=>g.name===name))return toast('اسم الاختيار موجود بالفعل.');const parent=admin.optionGroups.find(g=>g.name===dependsOn);const unknown=Object.keys(optionsByParent).filter(k=>!(parent?.values||[]).includes(k));if(unknown.length)return toast(`القيم التالية غير موجودة في ${dependsOn}: ${unknown.join('، ')}`);admin.optionGroups.push({name,required:$('#optionChildRequired').checked,values:[],dependsOn,optionsByParent});$('#optionChildName').value='';$('#optionChildMap').value='';renderOptionGroups()});
$('#optionGroupList')?.addEventListener('click',e=>{const b=e.target.closest('[data-remove-option-group]');if(!b)return;const index=Number(b.dataset.removeOptionGroup),name=admin.optionGroups[index]?.name;admin.optionGroups.splice(index,1);admin.optionGroups=admin.optionGroups.filter(g=>g.dependsOn!==name);renderOptionGroups()});

function resetProductForm(){admin.editingId=null;admin.colors=[];admin.existingImages=[];admin.newFiles=[];admin.offers=[];$('#productForm').reset();admin.optionGroups=[];resetPhoneSelection();renderOptionGroups();$('input[name="productId"]').value='';renderProductCategorySelect();$('input[name="active"]').checked=true;$('#productFormTitle').textContent='منتج جديد';$('#saveProductBtn').innerHTML='حفظ المنتج <span>✓</span>';$('#productFormMessage').textContent='';renderChosenColors();renderImages();renderOffers()}
$('#newProductBtn').addEventListener('click',()=>{resetProductForm();document.querySelector('.product-editor').scrollIntoView({behavior:'smooth',block:'start'})});
function renderProductCategorySelect(selected=''){
 const select=$('#productCategory');if(!select)return;
 const active=admin.categories.filter(category=>category.active||category.name===selected);
 const names=[...active.map(item=>item.name)];if(selected&&!names.includes(selected))names.unshift(selected);if(!names.includes('عام')&&!names.length)names.push('عام');
 select.innerHTML=names.map(name=>`<option value="${esc(name)}">${esc(name)}${admin.categories.some(c=>c.name===name&&!c.active)?' (مخفي — المنتج الحالي)':''}</option>`).join('');
 select.value=selected&&names.includes(selected)?selected:(admin.categories.find(c=>c.active)?.name||names[0]||'عام');
}
function renderCategoryManager(){
 const box=$('#categoryManagerList');if(!box)return;
 box.innerHTML=admin.categories.length?admin.categories.map((c,i)=>`<div class="category-manager-row"><div><b>${esc(c.name)}</b><small>${Number(c.productCount||0)} منتج مرتبط · ${c.active?'ظاهر للزوار':'مخفي عن الزوار'}</small></div><div class="category-manager-actions"><button type="button" class="${c.active?'category-hide-btn':'category-show-btn'}" data-category-toggle="${i}">${c.active?'إخفاء':'إظهار'}</button><button type="button" class="category-delete-btn" data-category-delete="${i}" ${c.productCount?'disabled title="لا يمكن حذف تصنيف مرتبط بمنتجات؛ يمكنك إخفاؤه"':''}>حذف</button></div></div>`).join(''):'<div class="empty-small">لا توجد تصنيفات بعد. أضف أول تصنيف.</div>';
}
async function loadCategories(selected=''){
 admin.categories=await api('/api/admin/categories');renderCategoryManager();renderProductCategorySelect(selected);
}
$('#addCategoryBtn')?.addEventListener('click',async()=>{const input=$('#newCategoryName'),name=input.value.trim();if(name.length<2)return toast('اكتب اسم التصنيف (حرفان على الأقل).');try{admin.categories=await api('/api/admin/categories',{method:'POST',body:JSON.stringify({name})});input.value='';renderCategoryManager();renderProductCategorySelect(name);$('#productCategory').value=name;toast('تمت إضافة التصنيف وتفعيله.')}catch(e){toast(e.message)}});
$('#newCategoryName')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#addCategoryBtn').click()}});
$('#categoryManagerList')?.addEventListener('click',async e=>{const toggle=e.target.closest('[data-category-toggle]'),del=e.target.closest('[data-category-delete]');if(!toggle&&!del)return;const index=Number((toggle||del).dataset[toggle?'categoryToggle':'categoryDelete']),category=admin.categories[index];if(!category)return;try{if(toggle){admin.categories=await api('/api/admin/categories',{method:'PATCH',body:JSON.stringify({name:category.name,active:!category.active})});toast(category.active?'تم إخفاء التصنيف من المتجر.':'تم إظهار التصنيف في المتجر.')}else{if(category.productCount)return toast('هذا التصنيف مرتبط بمنتجات؛ استخدم زر الإخفاء بدلاً من حذفه.');if(!confirm(`حذف التصنيف «${category.name}» نهائياً؟`))return;admin.categories=await api('/api/admin/categories',{method:'DELETE',body:JSON.stringify({name:category.name})});toast('تم حذف التصنيف.')}renderCategoryManager();renderProductCategorySelect(admin.editingId?$('#productCategory').value:''); }catch(err){toast(err.message)}});
async function loadProducts(){try{const [products]=await Promise.all([api('/api/admin/products'),loadCategories($('#productCategory')?.value||'')]);admin.products=products;$('#productCount').textContent=admin.products.length;$('#adminProductList').innerHTML=admin.products.length?admin.products.map(p=>`<div class="admin-product-row"><img src="${esc(p.images?.[0]||'')}" alt=""><div><b>${esc(p.title)}</b><small>${money(p.price)} · ${p.active?'نشط':'مخفي'} · ${esc(p.category)}</small></div><div class="row-actions"><button data-edit-product="${p.id}">تعديل</button>${p.active?`<button data-disable-product="${p.id}">إخفاء</button>`:''}<button class="product-hard-delete" data-hard-delete-product="${p.id}">حذف نهائي</button></div></div>`).join(''):'<div class="muted-note">لا توجد منتجات بعد. أضف أول منتج.</div>';}catch(e){toast(e.message)}}
$('#adminProductList').addEventListener('click',async e=>{const edit=e.target.closest('[data-edit-product]'),disable=e.target.closest('[data-disable-product]'),hardDelete=e.target.closest('[data-hard-delete-product]');if(edit){const p=admin.products.find(x=>String(x.id)===edit.dataset.editProduct);if(!p)return;resetProductForm();admin.editingId=p.id;$('input[name="productId"]').value=p.id;$('input[name="title"]').value=p.title;renderProductCategorySelect(p.category);$('#productCategory').value=p.category;$('input[name="price"]').value=p.price;$('input[name="compareAtPrice"]').value=p.compare_at_price??'';$('input[name="stock"]').value=p.stock??'';$('textarea[name="description"]').value=p.description||'';$('input[name="titleFr"]').value=p.translations?.fr?.title||'';$('input[name="titleEn"]').value=p.translations?.en?.title||'';$('textarea[name="descriptionFr"]').value=p.translations?.fr?.description||'';$('textarea[name="descriptionEn"]').value=p.translations?.en?.description||'';$('input[name="categoryFr"]').value=p.translations?.fr?.category||'';$('input[name="categoryEn"]').value=p.translations?.en?.category||'';$('input[name="featured"]').checked=p.featured;$('input[name="active"]').checked=p.active;admin.colors=p.colors||[];admin.existingImages=p.images||[];admin.offers=p.offers||[];admin.optionGroups=Array.isArray(p.option_groups)?JSON.parse(JSON.stringify(p.option_groups)):[];loadPhoneSelectionFromGroups();renderOptionGroups();renderChosenColors();renderImages();renderOffers();$('#productFormTitle').textContent='تعديل: '+p.title;$('#saveProductBtn').innerHTML='حفظ التعديلات <span>✓</span>';document.querySelector('.product-editor').scrollIntoView({behavior:'smooth',block:'start'});}if(disable){if(!confirm('هل تريد إخفاء هذا المنتج من واجهة المتجر؟'))return;try{await api(`/api/admin/products/${disable.dataset.disableProduct}`,{method:'DELETE'});toast('تم إخفاء المنتج');loadProducts()}catch(err){toast(err.message)}}if(hardDelete){const p=admin.products.find(x=>String(x.id)===hardDelete.dataset.hardDeleteProduct);if(!p)return;const ok=confirm(`حذف المنتج «${p.title}» نهائياً من جدول المنتجات؟\nستُحفظ تفاصيله في الطلبات القديمة، وسيتم إلغاء نشر صفحات الهبوط المرتبطة به. لا يمكن التراجع عن حذف المنتج.`);if(!ok)return;try{const result=await api(`/api/admin/products/${p.id}/permanent`,{method:'DELETE'});toast(`حُذف المنتج. أُلغي نشر ${result.unpublishedLandingPages||0} صفحة هبوط، وحُذف ${result.removedUnusedMedia||0} صورة غير مستخدمة.`);await loadProducts();await loadOverview({silent:true})}catch(err){toast(err.message)}}});
async function uploadNewImages(){if(!admin.newFiles.length)return [];const fd=new FormData();admin.newFiles.forEach(f=>fd.append('images',f));const r=await api('/api/admin/media',{method:'POST',body:fd});return r.images.map(x=>x.url)}
$('#productForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget),btn=$('#saveProductBtn');btn.disabled=true;btn.textContent='جارٍ الحفظ...';try{const uploaded=await uploadNewImages();const body={title:f.get('title'),category:f.get('category'),price:f.get('price'),compareAtPrice:f.get('compareAtPrice')||null,stock:f.get('stock')||null,description:f.get('description'),translations:{fr:{title:f.get('titleFr'),description:f.get('descriptionFr'),category:f.get('categoryFr')},en:{title:f.get('titleEn'),description:f.get('descriptionEn'),category:f.get('categoryEn')}},featured:f.has('featured'),active:f.has('active'),colors:admin.colors,images:[...admin.existingImages,...uploaded],offers:admin.offers,optionGroups:admin.optionGroups};const url=admin.editingId?`/api/admin/products/${admin.editingId}`:'/api/admin/products';await api(url,{method:admin.editingId?'PUT':'POST',body:JSON.stringify(body)});message('#productFormMessage','تم حفظ المنتج بنجاح.',true);toast('تم حفظ المنتج وتحديث المتجر');resetProductForm();await loadProducts();}catch(err){message('#productFormMessage',err.message);toast(err.message)}finally{btn.disabled=false;btn.innerHTML=admin.editingId?'حفظ التعديلات <span>✓</span>':'حفظ المنتج <span>✓</span>'}});

function updateOrderSelectionUI(){const selected=admin.selectedOrders;const count=$('#ordersSelectedCount'),button=$('#deleteSelectedOrders'),all=$('#selectAllOrders');if(count)count.textContent=selected.size?`تم تحديد ${selected.size} طلب`:'لم يتم تحديد أي طلب.';if(button)button.disabled=!selected.size;if(all){const ids=admin.orders.map(order=>String(order.id));all.checked=ids.length>0&&ids.every(id=>selected.has(id));all.indeterminate=ids.some(id=>selected.has(id))&&!all.checked}}
async function loadOrders({silent=false}={}){if(admin.ordersLoading)return;admin.ordersLoading=true;try{admin.orders=await api('/api/admin/orders');const existing=new Set(admin.orders.map(o=>String(o.id)));admin.selectedOrders=new Set([...admin.selectedOrders].filter(id=>existing.has(id)));$('#ordersTable').innerHTML=admin.orders.length?admin.orders.map(o=>`<tr><td><input type="checkbox" aria-label="تحديد الطلب ${esc(o.order_no)}" data-select-order="${o.id}" ${admin.selectedOrders.has(String(o.id))?'checked':''}></td><td><b>${esc(o.order_no)}</b></td><td>${esc(o.customer_name)}<br><small>${esc(o.phone)}</small></td><td>${esc(o.wilaya_name)} / ${esc(o.commune_name)}<br><small>${o.delivery_type==='home'?'للمنزل':'للمكتب'}</small></td><td>${(o.items||[]).map(i=>`${esc(i.title)} × ${i.quantity}${i.freeQty?' + '+i.freeQty+' مجانية':''}${i.color?' ('+esc(i.color)+')':''}${Array.isArray(i.unitOptions)&&i.unitOptions.length?'<br><small>'+i.unitOptions.map((unit,index)=>'القطعة '+(index+1)+': '+Object.entries(unit).map(([k,v])=>esc(k)+': '+esc(v)).join('، ')).join('<br>')+'</small>':''}`).join('<br>')}</td><td><b>${money(o.total)}</b><br><small>توصيل: ${money(o.shipping_cost)}</small></td><td><select data-order-status="${o.id}">${[['new','جديد'],['confirmed','مؤكد'],['no_answer','لم يرد'],['rejected','ملغي'],['shipped','تم الشحن'],['delivered','تم التسليم']].map(([v,l])=>`<option value="${v}" ${o.status===v?'selected':''}>${l}</option>`).join('')}</select></td><td>${formatDate(o.created_at)}</td><td><button type="button" class="btn-danger order-delete-btn" data-delete-order="${o.id}">حذف</button></td></tr>`).join(''):'<tr><td colspan="9">لا توجد طلبات حالياً.</td></tr>';updateOrderSelectionUI();}catch(e){if(!silent)toast(e.message)}finally{admin.ordersLoading=false}}
$('#selectAllOrders')?.addEventListener('change',e=>{admin.selectedOrders=e.target.checked?new Set(admin.orders.map(order=>String(order.id))):new Set();$('#ordersTable').querySelectorAll('[data-select-order]').forEach(input=>input.checked=e.target.checked);updateOrderSelectionUI()});
$('#deleteSelectedOrders')?.addEventListener('click',async()=>{const ids=[...admin.selectedOrders];if(!ids.length)return;if(!confirm(`سيتم حذف ${ids.length} طلب محدد نهائياً. لن تتأثر الطلبات الأخرى. هل تريد المتابعة؟`))return;try{const result=await api('/api/admin/orders',{method:'DELETE',body:JSON.stringify({ids})});admin.selectedOrders.clear();toast(`تم حذف ${result.deleted} طلب.`);await loadOrders();await loadOverview({silent:true})}catch(e){toast(e.message)}});
$('#ordersTable').addEventListener('click',async e=>{const button=e.target.closest('[data-delete-order]');if(!button)return;const id=button.dataset.deleteOrder;if(!confirm('حذف هذا الطلب نهائياً؟ سيبقى باقي سجل الطلبات دون تغيير.'))return;try{await api(`/api/admin/orders/${id}`,{method:'DELETE'});admin.selectedOrders.delete(String(id));toast('تم حذف الطلب.');await loadOrders();await loadOverview({silent:true})}catch(err){toast(err.message)}});
$('#ordersTable').addEventListener('change',async e=>{const selected=e.target.closest('[data-select-order]');if(selected){if(selected.checked)admin.selectedOrders.add(String(selected.dataset.selectOrder));else admin.selectedOrders.delete(String(selected.dataset.selectOrder));updateOrderSelectionUI();return}const s=e.target.closest('[data-order-status]');if(!s)return;try{await api(`/api/admin/orders/${s.dataset.orderStatus}/status`,{method:'PATCH',body:JSON.stringify({status:s.value})});toast('تم تحديث حالة الطلب');loadOrders({silent:true});loadOverview({silent:true})}catch(err){toast(err.message)}});$('#refreshOrders').addEventListener('click',loadOrders);


async function loadDelivery(){try{const d=await api('/api/admin/delivery');admin.wilayas=d.wilayas;admin.rates=d.rates;$('#rateWilaya').innerHTML='<option value="">اختر الولاية</option>'+d.wilayas.map(w=>`<option value="${w.code}">${w.code} — ${esc(w.name_ar)}</option>`).join('');const defaults=new Map(d.rates.filter(r=>!r.commune_name).map(r=>[r.wilaya_code,r]));$('#wilayaRatesTable').innerHTML=d.wilayas.map(w=>{const r=defaults.get(w.code)||{};return `<tr><td><b>${w.code} — ${esc(w.name_ar)}</b></td><td><input type="number" min="0" data-wilaya-rate="${w.code}" data-rate-type="home" value="${r.home_price??''}" placeholder="غير محدد"></td><td><input type="number" min="0" data-wilaya-rate="${w.code}" data-rate-type="office" value="${r.office_price??''}" placeholder="غير محدد"></td><td><button class="delivery-save" data-save-wilaya="${w.code}">حفظ</button></td></tr>`}).join('')}catch(e){toast(e.message)}}
$('#wilayaRatesTable').addEventListener('click',async e=>{const b=e.target.closest('[data-save-wilaya]');if(!b)return;const code=b.dataset.saveWilaya;const home=$(`[data-wilaya-rate="${code}"][data-rate-type="home"]`).value;const office=$(`[data-wilaya-rate="${code}"][data-rate-type="office"]`).value;try{await api('/api/admin/delivery',{method:'PUT',body:JSON.stringify({wilayaCode:code,homePrice:home||null,officePrice:office||null})});toast('تم حفظ أسعار الولاية');await loadDelivery()}catch(err){toast(err.message)}});
$('#rateWilaya').addEventListener('change',async e=>{const code=e.target.value;$('#rateHome').value='';$('#rateOffice').value='';$(`#rateCommune`).disabled=!code;$('#rateCommune').innerHTML='<option value="">اختر البلدية</option>';$('#rateHome').value='';$('#rateOffice').value='';if(code){try{const cs=await api(`/api/admin/communes?wilaya=${code}`);$('#rateCommune').innerHTML+='<option value="">— السعر الأساسي فقط —</option>'+cs.map(c=>`<option>${esc(c)}</option>`).join('')}catch(err){toast(err.message)}}});
$('#communeRateForm').addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/admin/delivery',{method:'PUT',body:JSON.stringify({wilayaCode:$('#rateWilaya').value,communeName:$('#rateCommune').value,homePrice:$('#rateHome').value||null,officePrice:$('#rateOffice').value||null})});message('#communeRateMessage','تم حفظ السعر الخاص بالبلدية.',true);toast('تم حفظ سعر البلدية');await loadDelivery()}catch(err){message('#communeRateMessage',err.message)}});

async function loadReviews(){
 try{
  const rows=await api('/api/admin/reviews');
  const pending=rows.filter(x=>!x.approved).length;
  $('#reviewAdminSummary').textContent=`${rows.length} تقييم · ${pending} بانتظار المراجعة · ${rows.length-pending} منشور`;
  $('#reviewsTable').innerHTML=rows.length?rows.map(r=>`<tr><td>${r.product_id?`منتج: ${esc(r.product_title||'محذوف')}`:'تقييم المتجر'}</td><td>${esc(r.customer_name)}</td><td><span class="review-stars">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</span></td><td class="review-comment-cell">${esc(r.comment)}</td><td><span class="review-state ${r.approved?'approved':'pending'}">${r.approved?'منشور':'بانتظار المراجعة'}</span></td><td><div class="review-row-actions"><button class="btn-outline" data-review-action="${r.approved?'hide':'approve'}" data-review-id="${r.id}">${r.approved?'إخفاء':'موافقة'}</button><button class="btn-danger" data-review-action="delete" data-review-id="${r.id}">حذف</button></div></td></tr>`).join(''):'<tr><td colspan="6">لا توجد تقييمات حتى الآن.</td></tr>';
 }catch(e){toast(e.message)}
}
$('#reviewsTable').addEventListener('click',async e=>{const b=e.target.closest('[data-review-action]');if(!b)return;const id=b.dataset.reviewId,action=b.dataset.reviewAction;try{if(action==='delete'){if(!confirm('هل تريد حذف هذا التقييم نهائياً؟'))return;await api(`/api/admin/reviews/${id}`,{method:'DELETE',body:'{}'});}else{await api(`/api/admin/reviews/${id}`,{method:'PATCH',body:JSON.stringify({approved:action==='approve'})});}await loadReviews();toast('تم تحديث التقييم');}catch(err){toast(err.message)}});
$('#refreshReviews').addEventListener('click',loadReviews);
async function loadTelegram(){
  try{
    const c=await api('/api/admin/telegram');
    $('#tokenSavedLabel').textContent=c.tokenReadable?'التوكن محفوظ ويمكن فك تشفيره.':c.configured?'يوجد توكن محفوظ، لكن الخادم لا يستطيع قراءته.':'لم يتم حفظ توكن بعد.';
    $('#groupChatId').value=c.groupChatId;$('#telegramEnabled').checked=c.enabled;
    const warning=$('#telegramTokenWarning');
    if(!c.encryptionKeyReady){
      warning.hidden=false;
      warning.textContent='مفتاح APP_ENCRYPTION_KEY غير مضبوط أو غير صالح في بيئة الاستضافة. استعد المفتاح الأصلي في إعدادات Vercel قبل حفظ أي توكن. لا تنشئ مفتاحاً عشوائياً ولا ترسل قيمته لأحد.';
    }else if(c.tokenNeedsReentry){
      warning.hidden=false;
      warning.textContent='تنبيه: التوكن القديم محفوظ لكنه غير قابل لفك التشفير بالمفتاح الحالي. لا تغيّر APP_ENCRYPTION_KEY ولا ترسل التوكن هنا. أدخل Bot Token الصحيح من BotFather في الحقل أعلاه ثم اضغط «حفظ إعدادات Telegram»؛ سيُحفظ التوكن الجديد مشفراً بالمفتاح الموجود حالياً، مع إبقاء المجموعة والـWebhook كما هما.';
    }else if(!c.webhookSecretConfigured||!c.publicBaseUrlConfigured){
      warning.hidden=false;
      warning.textContent=`التوكن ${c.tokenReadable?'سليم':'غير محفوظ بعد'}، لكن استقبال أزرار الطلبات يحتاج إعداد PUBLIC_BASE_URL و TELEGRAM_WEBHOOK_SECRET في بيئة Vercel، ثم تفعيل Webhook.`;
    }else{warning.hidden=true;warning.textContent='';}
    const ready=Boolean(c.configured&&c.tokenReadable&&c.groupChatId);
    $('#telegramStatusPill').className=`status-pill ${ready?'online':'offline'}`;
    $('#telegramStatusPill').innerHTML=`<i></i> ${ready?'التوكن قابل للقراءة':'يحتاج إصلاح الربط'}`;
    await loadTelegramLogs();
  }catch(e){toast(e.message)}
}
$('#telegramForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const enteredToken=$('#botToken').value.trim();
  try{
    const result=await api('/api/admin/telegram',{method:'PUT',body:JSON.stringify({botToken:enteredToken,groupChatId:$('#groupChatId').value,enabled:$('#telegramEnabled').checked})});
    $('#botToken').value='';
    message('#telegramMessage',enteredToken?'تم استبدال التوكن وإعادة تشفيره بالمفتاح الحالي. اختبر الاتصال ثم أعد ضبط Webhook عند الحاجة.':'تم حفظ إعدادات المجموعة دون تغيير التوكن.',true);
    toast(result.tokenReplaced?'تم حفظ التوكن الجديد بأمان':'تم حفظ إعدادات Telegram');
    await loadTelegram();
  }catch(err){message('#telegramMessage',err.message)}
});
function renderTelegramDiagnostics(result){
  const host=$('#telegramDiagnostics');if(!host)return;
  host.hidden=false;
  host.innerHTML=(result.checks||[]).map(check=>`<div class="telegram-diagnostic-row"><span class="${check.ok?'ok':'bad'}">${check.ok?'✓':'✕'}</span><div><b>${esc(check.label)}</b><br><span>${esc(check.detail||'')}</span></div></div>`).join('')||'<div class="muted-note">لم تصل نتيجة التشخيص.</div>';
  if(result.nextStep){const p=document.createElement('p');p.className='muted-note';p.textContent=result.nextStep;host.appendChild(p)}
}
$('#testTelegramConnection').addEventListener('click',async()=>{
  const el=$('#telegramTestResult');el.textContent='جارٍ فحص التوكن والمجموعة وصلاحية البوت والـWebhook...';
  try{
    const result=await api('/api/admin/telegram/diagnose',{method:'POST',body:'{}'});
    renderTelegramDiagnostics(result);
    el.textContent=result.ok?'✅ اجتاز الربط الفحوصات الأساسية. أرسل رسالة اختبارية للتأكد من وصولها للمجموعة.':'⚠️ اكتمل التشخيص؛ راجع الخطوات التي تحمل علامة ✕ أدناه.';
    await loadTelegram();
  }catch(e){el.textContent=`❌ تعذر إجراء التشخيص: ${e.message}`}
});
$('#testTelegramMessage').addEventListener('click',async()=>{const el=$('#telegramTestResult');el.textContent='جارٍ إرسال رسالة اختبارية إلى مجموعة المتجر...';try{const r=await api('/api/admin/telegram/test-message',{method:'POST',body:'{}'});el.textContent=r.sent.map(x=>`${x.ok?'✅ تم الإرسال':'❌ '+x.error}`).join(' · ');await loadTelegramLogs()}catch(e){el.textContent=`❌ ${e.message}`}});
$('#setupTelegramWebhook').addEventListener('click',async()=>{const el=$('#telegramTestResult');el.textContent='جارٍ ضبط Webhook على عنوان المتجر المنشور...';try{const r=await api('/api/admin/telegram/webhook',{method:'POST',body:'{}'});el.textContent=`✅ تم ضبط Webhook: ${r.url}. افحص التشخيص مجدداً للتأكد من عدم وجود أخطاء.`;await loadTelegram()}catch(e){el.textContent=`❌ ${e.message}`}});
async function loadTelegramLogs(){try{const rows=await api('/api/admin/telegram/logs');$('#telegramLogs').innerHTML=rows.length?rows.map(r=>`<div class="log-row"><span><b>${esc(r.event==='new_order'?'إشعار طلب جديد':r.event==='order_status_callback'?'تحديث حالة من Telegram':r.event)}</b><small>${esc(r.recipient||'—')} · ${formatDate(r.created_at)}</small><small>${esc(r.details||'')}</small></span><b class="${r.status==='sent'||r.status==='success'?'log-ok':'log-fail'}">${r.status==='sent'||r.status==='success'?'نجاح':'فشل'}</b></div>`).join(''):'<div class="muted-note">لا توجد سجلات بعد.</div>'}catch{}}
$('#refreshTelegramLogs').addEventListener('click',loadTelegramLogs);

async function loadAppearance(){try{const s=await api('/api/admin/settings');admin.storeLogo=s.store_logo||'';$('#storeLogoPreview').hidden=!admin.storeLogo;$('#noLogoPreview').hidden=Boolean(admin.storeLogo);if(admin.storeLogo)$('#storeLogoPreview').src=admin.storeLogo;$('#logoShape').value=s.logo_shape||'original';$('#storeName').value=s.store_name||'SACI ACCESSOIRES';$('#heroTitleInput').value=s.hero_title||'';$('#heroSubtitleInput').value=s.hero_subtitle||'';$('#storeDescriptionInput').value=s.store_description||'';$('#announcementInput').value=Array.isArray(s.announcement_messages)?s.announcement_messages.join('\n'):'';$('#socialTiktokUrl').value=s.social_tiktok||'';$('#socialInstagramUrl').value=s.social_instagram||'';$('#socialFacebookUrl').value=s.social_facebook||'';$('#socialWhatsappUrl').value=s.social_whatsapp||'';previewAppearance()}catch(e){toast(e.message)}}
function previewAppearance(){$('#previewStoreName').textContent=$('#storeName').value||'SACI ACCESSOIRES';$('#previewHeroTitle').textContent=$('#heroTitleInput').value||'إكسسوارات هاتفك بلمسة مختلفة';$('#previewHeroSubtitle').textContent=$('#heroSubtitleInput').value||'اكتشف أحدث الإكسسوارات والعروض المختارة لك.'}
['#storeName','#heroTitleInput','#heroSubtitleInput'].forEach(s=>$(s).addEventListener('input',previewAppearance));
$('#appearanceForm').addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/admin/settings',{method:'PUT',body:JSON.stringify({store_name:$('#storeName').value,hero_title:$('#heroTitleInput').value,hero_subtitle:$('#heroSubtitleInput').value,store_description:$('#storeDescriptionInput').value,announcement_messages:$('#announcementInput').value.split('\n').map(x=>x.trim()).filter(Boolean),store_logo:admin.storeLogo||'',logo_shape:$('#logoShape').value,social_tiktok:$('#socialTiktokUrl').value.trim(),social_instagram:$('#socialInstagramUrl').value.trim(),social_facebook:$('#socialFacebookUrl').value.trim(),social_whatsapp:$('#socialWhatsappUrl').value.trim()})});message('#appearanceMessage','تم حفظ نصوص المتجر وروابط التواصل؛ ستظهر بعد تحديث الواجهة.',true);toast('تم تحديث واجهة المتجر')}catch(err){message('#appearanceMessage',err.message)}});

$('#uploadStoreLogo').addEventListener('click',async()=>{const f=$('#storeLogoFile').files[0];if(!f){toast('اختر صورة الشعار أولاً');return}if(!/^image\/(png|jpeg|webp|avif)$/.test(f.type)||f.size>3*1024*1024){toast('اختر PNG أو JPG أو WEBP بحجم لا يتجاوز 3MB');return}const fd=new FormData();fd.append('images',f);try{const r=await api('/api/admin/media',{method:'POST',body:fd});admin.storeLogo=r.images[0].url;$('#storeLogoPreview').src=admin.storeLogo;$('#storeLogoPreview').hidden=false;$('#noLogoPreview').hidden=true;toast('تم رفع الشعار؛ اضغط حفظ تعديلات الواجهة لتفعيله')}catch(e){toast(e.message)}});
// Refresh order state from PostgreSQL so Telegram decisions appear in the admin site without manual reload.
setInterval(()=>{
  if(!admin.csrf || document.visibilityState !== 'visible') return;
  if(admin.activePage === 'orders') {
    if(document.activeElement?.closest?.('#ordersTable')) return;
    void loadOrders({silent:true});
  } else if(admin.activePage === 'overview') {
    void loadOverview({silent:true});
  }
}, 8000);

renderPalette();checkSession();

window.addEventListener('error', e => console.error('[Admin JS error]', e.message, e.filename, e.lineno));
window.addEventListener('unhandledrejection', e => console.error('[Admin promise error]', e.reason));

// Guided landing-page designer: product data and gallery are loaded automatically; optional extra media is uploaded only when saved.
async function loadLandingBuilderList(){
  admin.landingPages=await api('/api/admin/landings');
  const host=$('#landingBuilderList');
  if(host)host.innerHTML=admin.landingPages.length?admin.landingPages.map(l=>`<div class="landing-page-row"><div><b>${esc(l.title)}</b><small>${l.product_title?esc(l.product_title)+' · ':''}/landing/${esc(l.slug)} · ${l.active?'منشورة':'مسودة'}</small></div><div class="landing-row-actions"><a href="/landing/${encodeURIComponent(l.slug)}" target="_blank" rel="noopener">فتح</a><button type="button" data-land-preview="${l.id}">معاينة</button><button type="button" data-land-edit="${l.id}">تعديل</button><button type="button" data-land-toggle="${l.id}" data-active="${l.active?'1':'0'}">${l.active?'إلغاء النشر':'نشر'}</button><button type="button" class="danger" data-land-delete="${l.id}">حذف</button></div></div>`).join(''):'<div class="muted-note">لا توجد صفحات هبوط. ابدأ باختيار منتج أعلاه.</div>';
}
function landingCurrentProduct(){return admin.landingProducts.find(p=>String(p.id)===$('#landingProductSelect')?.value)||null}
function clearLandingExtraFiles(){for(const item of admin.landingExtraFiles||[]){try{URL.revokeObjectURL(item.previewUrl)}catch{}}admin.landingExtraFiles=[]}
function getLandingSelectedImageEntries(){return $$('[data-landing-image]:checked').map(input=>admin.landingImageEntries[Number(input.dataset.landingImage)]).filter(Boolean)}
function getLandingSelectedImages(){return getLandingSelectedImageEntries().map(entry=>entry.url)}
function renderLandingLivePreview(){
  const host=$('#landingLivePreview');if(!host)return;const p=landingCurrentProduct();if(!p){host.innerHTML='<div class="landing-preview-placeholder">اختر المنتج الذي تريد إنشاء صفحة هبوط له</div>';return}
  const entries=getLandingSelectedImageEntries(),images=entries.map(x=>x.url),headline=$('#landingHeadline').value||p.title,description=$('#landingDescription').value||p.description||'اكتشف المنتج واطلبه بسهولة.',accent=$('#landingAccent').value||'#c9a44c';
  const offerIcons={quantity:'🏷️',buy_get:'🎁',free_shipping:'🚚'};
  const offers=(p.offers||[]).map(o=>`<span class="landing-mini-offer">${offerIcons[o.type]||'✦'} ${esc(o.label||o.type)}</span>`).join('');
  host.innerHTML=`<div class="landing-mini" style="--mini-accent:${esc(accent)}"><div class="landing-mini-brand">SACI ACCESSOIRES <span>معاينة مباشرة</span></div>${images[0]?`<img class="landing-mini-image" src="${esc(images[0])}" alt="">`:'<div class="landing-mini-image landing-preview-placeholder">اختر صورة للمنتج</div>'}<div class="landing-mini-copy"><small>${esc(p.category||'منتج مختار')}</small><h2>${esc(headline)}</h2><p>${esc(description)}</p><b>${money(p.price)}</b></div><div class="landing-mini-thumbs">${images.slice(1,5).map(url=>`<img src="${esc(url)}" alt="">`).join('')}</div><div class="landing-mini-offers">${offers||'<span>السعر العادي</span>'}</div><div class="landing-mini-single-cta">زر طلب واحد ثابت أسفل صفحة الزبون</div><div class="landing-mini-extras">${(p.colors||[]).length?`🎨 الألوان: ${(p.colors||[]).map(c=>esc(c.name)).join(' · ')}`:''}${(p.option_groups||[]).length?`<br>⚙️ الاختيارات: ${(p.option_groups||[]).map(o=>esc(o.name)).join(' · ')}`:''}</div></div>`;
}
function renderLandingAutoData(){
  const p=landingCurrentProduct(),host=$('#landingAutoData');if(!host)return;
  if(!p){host.textContent='اختر المنتج أولاً؛ ستُدرج الصور والسعر والألوان والعروض والموديلات تلقائياً.';return}
  host.innerHTML=`<b>${esc(p.title)}</b><span>${money(p.price)}</span><small>سيتم جلب ${(p.images||[]).length} صور · ${(p.colors||[]).length} ألوان · ${(p.offers||[]).length} عروض · ${(p.option_groups||[]).length} خيارات تلقائياً.</small>`;
}
function renderLandingImageChooser(selected=null){
  const p=landingCurrentProduct(),host=$('#landingImageChooser');if(!host)return;
  const productImages=Array.isArray(p?.images)?p.images:[];
  admin.landingProductImages=productImages;
  const savedExtras=(admin.landingSavedExtraImages||[]).filter(url=>!productImages.includes(url));
  const entries=[...productImages.map(url=>({url,kind:'product'})),...savedExtras.map(url=>({url,kind:'extra'})),...(admin.landingExtraFiles||[]).map(item=>({url:item.previewUrl,kind:'new',file:item.file}))].slice(0,16);
  admin.landingImageEntries=entries;
  const selectedSet=selected===null?new Set([...productImages,...savedExtras]):new Set(selected||[]);
  host.innerHTML=entries.length?entries.map((entry,i)=>`<label class="landing-image-choice ${entry.kind==='new'?'is-new':''}"><input type="checkbox" data-landing-image="${i}" ${entry.kind==='new'||selectedSet.has(entry.url)?'checked':''}><img src="${esc(entry.url)}" alt="صورة ${i+1}"><small>${entry.kind==='product'?'من صور المنتج':entry.kind==='extra'?'صورة إضافية محفوظة':'صورة جديدة'} ${i+1}</small></label>`).join(''):'<div class="empty-small">لا توجد صور محفوظة. أضف صوراً من زر «إضافة صور أخرى».</div>';
  renderLandingLivePreview();
}
function fillLandingProductDefaults(){
  const p=landingCurrentProduct();if(!p){renderLandingImageChooser([]);renderLandingAutoData();renderLandingLivePreview();return}
  clearLandingExtraFiles();admin.landingSavedExtraImages=[];
  $('#landingHeadline').value=p.title;$('#landingDescription').value=p.description||'';
  renderLandingImageChooser(null);renderLandingAutoData();renderLandingLivePreview();
}
function newLandingPage(){
  admin.landingEditingId=null;$('#landingEditId').value='';$('#landingEditorTitle').textContent='إنشاء واجهة جديدة';
  $('#landingHeadline').value='';$('#landingDescription').value='';$('#landingHighlights').value='';$('#landingTemplate').value='premium';$('#landingAccent').value='#c9a44c';$('#landingCtaText').value='اطلب الآن';$('#landingBuilderMessage').textContent='';
  clearLandingExtraFiles();admin.landingSavedExtraImages=[];
  if($('#landingProductSelect').options.length>1&&!$('#landingProductSelect').value)$('#landingProductSelect').selectedIndex=1;
  fillLandingProductDefaults();
}
async function loadLandingDesigner(){try{const products=await api('/api/admin/products');admin.landingProducts=products.filter(p=>p.active);await loadLandingBuilderList();$('#landingProductSelect').innerHTML='<option value="">اختر المنتج</option>'+admin.landingProducts.map(p=>`<option value="${p.id}">${esc(p.title)} · ${money(p.price)}</option>`).join('');newLandingPage()}catch(e){toast(e.message)}}
async function uploadLandingExtraImages(){
  const checked=getLandingSelectedImageEntries(),local=checked.filter(entry=>entry.kind==='new');
  if(!local.length)return;
  const fd=new FormData();local.forEach(entry=>fd.append('images',entry.file));
  const uploaded=await api('/api/admin/media',{method:'POST',body:fd});
  let cursor=0;
  for(const entry of checked){if(entry.kind!=='new')continue;const saved=uploaded.images[cursor++];entry.url=saved.url;entry.kind='extra';}
  admin.landingSavedExtraImages=[...new Set([...admin.landingSavedExtraImages,...local.map((entry)=>entry.url)])];
  for(const item of admin.landingExtraFiles){try{URL.revokeObjectURL(item.previewUrl)}catch{}}
  admin.landingExtraFiles=[];
  renderLandingImageChooser(getLandingSelectedImages());
}
function landingPayload(active){const p=landingCurrentProduct();if(!p)throw new Error('اختر المنتج الذي تريد إنشاء صفحة هبوط له.');return {productId:p.id,title:p.title,headline:$('#landingHeadline').value.trim()||p.title,description:$('#landingDescription').value.trim()||p.description||'',highlights:$('#landingHighlights').value.split('\n').map(x=>x.trim()).filter(Boolean),ctaText:$('#landingCtaText').value.trim()||'اطلب الآن',active,design:{template:$('#landingTemplate').value,accent:$('#landingAccent').value,images:getLandingSelectedImages()}}}
async function saveLandingBuilder(active,openPreview=false){
  const popup=openPreview?window.open('about:blank','_blank'):null;
  try{
    await uploadLandingExtraImages();
    const body=landingPayload(active),id=admin.landingEditingId;
    const saved=await api(id?`/api/admin/landing-builder/${id}`:'/api/admin/landing-builder',{method:id?'PUT':'POST',body:JSON.stringify(body)});
    admin.landingEditingId=saved.id;$('#landingEditId').value=saved.id;$('#landingEditorTitle').textContent=`تعديل: ${saved.title}`;
    const savedImages=saved.design?.images||body.design.images;admin.landingSavedExtraImages=savedImages.filter(url=>!(landingCurrentProduct()?.images||[]).includes(url));
    renderLandingImageChooser(savedImages);
    message('#landingBuilderMessage',active?`تم نشر الصفحة: /landing/${saved.slug}`:'تم حفظ الصفحة كمسودة.',true);toast(active?'تم نشر واجهة الهبوط':'تم حفظ المسودة');await loadLandingBuilderList();
    if(openPreview){if(popup)popup.location.href=`/admin/landing-preview/${saved.id}`;else window.location.href=`/admin/landing-preview/${saved.id}`}
    return saved;
  }catch(e){if(popup)popup.close();message('#landingBuilderMessage',e.message);toast(e.message);return null}
}
async function editLandingBuilder(id){
  try{
    if(!admin.landingPages.length)await loadLandingBuilderList();
    const l=admin.landingPages.find(x=>String(x.id)===String(id));if(!l)throw new Error('صفحة الهبوط غير موجودة.');
    if(!admin.landingProducts.length)admin.landingProducts=(await api('/api/admin/products')).filter(p=>p.active);
    $('#landingProductSelect').value=String(l.product_id||'');admin.landingEditingId=l.id;$('#landingEditId').value=l.id;$('#landingEditorTitle').textContent=`تعديل: ${l.title}`;
    $('#landingHeadline').value=l.headline||'';$('#landingDescription').value=l.description||'';$('#landingHighlights').value=(l.highlights||[]).join('\n');$('#landingCtaText').value=l.cta_text||'اطلب الآن';$('#landingTemplate').value=l.design?.template||'premium';$('#landingAccent').value=l.design?.accent||'#c9a44c';
    if(!landingCurrentProduct())throw new Error('المنتج المرتبط غير موجود أو غير نشط.');
    clearLandingExtraFiles();const productImages=landingCurrentProduct().images||[];admin.landingSavedExtraImages=(l.design?.images||[]).filter(url=>!productImages.includes(url));
    renderLandingImageChooser(l.design?.images||productImages);renderLandingAutoData();renderLandingLivePreview();$('#page-landing-designer').scrollIntoView({behavior:'smooth',block:'start'});
  }catch(e){toast(e.message)}
}
$('#landingProductSelect')?.addEventListener('change',()=>{admin.landingEditingId=null;$('#landingEditId').value='';fillLandingProductDefaults()});
$('#landingExtraImages')?.addEventListener('change',e=>{
  const selected=[...e.target.files];e.target.value='';
  for(const file of selected){
    if(!/^image\/(jpeg|png|webp|avif|gif)$/.test(file.type)){toast(`نوع الصورة غير مدعوم: ${file.name}`);continue;}
    if(file.size>3*1024*1024){toast(`الصورة ${file.name} أكبر من 3MB`);continue;}
    if(admin.landingExtraFiles.length>=8){toast('يمكنك إضافة 8 صور إضافية كحد أقصى.');break;}
    if(admin.landingProductImages.length+admin.landingSavedExtraImages.length+admin.landingExtraFiles.length>=16){toast('الحد الأقصى 16 صورة في صفحة الهبوط.');break;}
    admin.landingExtraFiles.push({file,previewUrl:URL.createObjectURL(file)});
  }
  renderLandingImageChooser();
});
$('#landingTemplate')?.addEventListener('change',renderLandingLivePreview);$('#landingAccent')?.addEventListener('input',renderLandingLivePreview);['#landingHeadline','#landingDescription','#landingCtaText','#landingHighlights'].forEach(id=>$(id)?.addEventListener('input',renderLandingLivePreview));$('#landingImageChooser')?.addEventListener('change',renderLandingLivePreview);
$('#newLandingPageBtn')?.addEventListener('click',newLandingPage);$('#refreshLandingPages')?.addEventListener('click',()=>loadLandingBuilderList().catch(e=>toast(e.message)));
$('#saveLandingDraftBtn')?.addEventListener('click',()=>saveLandingBuilder(false,false));$('#previewLandingBtn')?.addEventListener('click',()=>saveLandingBuilder(false,true));$('#publishLandingBtn')?.addEventListener('click',()=>saveLandingBuilder(true,false));
document.addEventListener('click',async e=>{
  const edit=e.target.closest('[data-land-edit]'),preview=e.target.closest('[data-land-preview]'),toggle=e.target.closest('[data-land-toggle]'),del=e.target.closest('[data-land-delete]');
  try{
    if(edit){await editLandingBuilder(edit.dataset.landEdit);return}
    if(preview){const w=window.open(`/admin/landing-preview/${preview.dataset.landPreview}`,'_blank');if(!w)toast('اسمح بالنوافذ المنبثقة لعرض المعاينة.');return}
    if(toggle){const l=admin.landingPages.find(x=>String(x.id)===toggle.dataset.landToggle);if(!l)return;await api(`/api/admin/landing-builder/${l.id}`,{method:'PUT',body:JSON.stringify({productId:l.product_id,title:l.title,headline:l.headline,description:l.description,highlights:l.highlights||[],ctaText:l.cta_text,active:toggle.dataset.active!=='1',design:l.design||{}})});toast(toggle.dataset.active==='1'?'تم إلغاء نشر الصفحة':'تم نشر الصفحة');await loadLandingBuilderList();return}
    if(del&&confirm('حذف صفحة الهبوط؟ لن يتم حذف المنتج أو الطلبات.')){await api(`/api/admin/landings/${del.dataset.landDelete}`,{method:'DELETE',body:'{}'});toast('تم حذف صفحة الهبوط');await loadLandingBuilderList()}
  }catch(err){toast(err.message)}
});

async function loadCampaigns(){try{const promos=await api('/api/admin/promos');$('#promoAdminList').innerHTML=promos.map(p=>`<div class="log-row"><span><b>${esc(p.code)}</b><small>${p.discount_type==='percent'?p.discount_value+'%':money(p.discount_value)} · حد أدنى ${money(p.minimum_subtotal)} · ${p.active?'نشط':'متوقف'}</small></span><button class="btn-outline" data-edit-promo="${p.id}">تعديل</button><button class="btn-danger" data-del-promo="${p.id}">حذف</button></div>`).join('')||'<p>لا توجد كوبونات.</p>';await loadLandingBuilderList();$('#landingAdminList').innerHTML=admin.landingPages.map(l=>`<div class="log-row"><span><b>${esc(l.title)}</b><small>/landing/${esc(l.slug)} · ${l.active?'منشورة':'مسودة'}</small></span><button class="btn-outline" data-go="landing-designer">فتح المصمم</button></div>`).join('')||'<p>لا توجد صفحات هبوط بعد.</p>';}catch(e){toast(e.message)}}
$('#promoAdminForm')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget),id=f.get('id'),body={code:f.get('code'),discountType:f.get('discountType'),discountValue:Number(f.get('discountValue')),minimumSubtotal:Number(f.get('minimumSubtotal')||0),description:f.get('description'),active:f.has('active')};try{await api(id?`/api/admin/promos/${id}`:'/api/admin/promos',{method:id?'PUT':'POST',body:JSON.stringify(body)});e.currentTarget.reset();toast('تم حفظ الكوبون');await loadCampaigns()}catch(err){toast(err.message)}});
document.addEventListener('click',async e=>{const ep=e.target.closest('[data-edit-promo]'),p=e.target.closest('[data-del-promo]');try{if(ep){const rows=await api('/api/admin/promos'),x=rows.find(v=>String(v.id)===ep.dataset.editPromo);if(x){const f=$('#promoAdminForm');f.elements.id.value=x.id;f.elements.code.value=x.code;f.elements.discountType.value=x.discount_type;f.elements.discountValue.value=x.discount_value;f.elements.minimumSubtotal.value=x.minimum_subtotal;f.elements.description.value=x.description;f.elements.active.checked=x.active;f.scrollIntoView({behavior:'smooth'});}}if(p&&confirm('حذف الكوبون؟')){await api(`/api/admin/promos/${p.dataset.delPromo}`,{method:'DELETE',body:'{}'});await loadCampaigns()}}catch(err){toast(err.message)}});
