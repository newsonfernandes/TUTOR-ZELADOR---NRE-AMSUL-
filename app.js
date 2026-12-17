const $=id=>document.getElementById(id);
const DBKEY='tz_mobile_records_v2';
let records=JSON.parse(localStorage.getItem(DBKEY)||'[]'), gps=null, followGps=null;
$('visitDate').value=new Date().toISOString().slice(0,10);
if('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(()=>{});
let deferredInstall=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('installHint').style.display='block';});
function save(){try{localStorage.setItem(DBKEY,JSON.stringify(records));render()}catch(e){alert('Armazenamento local cheio. Exporte os dados e reduza o tamanho das fotos.');}}
function esc(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function cls(s){return s==='Em andamento'?'Em-andamento':s==='Concluída'?'Concluída':s==='Não resolvida'?'Não-resolvida':''}
function pill(s){return `<span class="status ${cls(s)}">${esc(s)}</span>`}
function render(){
 const box=$('records');box.innerHTML='';
 records.forEach(r=>{
  const el=document.createElement('article');el.className='item';
  el.innerHTML=`<b>${esc(r.environment)} — ${esc(r.place||'Local não especificado')}</b> ${pill(r.status)}
   <p>${esc(r.observation)}</p><div class="muted">Intervenção: ${esc(r.action)} • Prazo: ${esc(r.deadline||'Não definido')}</div>
   ${(r.photos||[]).map(p=>`<img class="photo" src="${p.data}" alt="Foto identificada: ${esc(p.stamp)}"><div class="muted">${esc(p.stamp)}</div>`).join('')}
   ${(r.followups||[]).map(f=>`<div class="item"><b>Retorno ${esc(f.date)}</b> ${pill(f.status)}<p>${esc(f.note)}</p>${(f.photos||[]).map(p=>`<img class="photo" src="${p.data}" alt="Foto de acompanhamento"><div class="muted">${esc(p.stamp)}</div>`).join('')}</div>`).join('')}`;
  box.appendChild(el);
 });
 $('followId').innerHTML='';
 records.forEach(r=>{const o=document.createElement('option');o.value=r.id;o.textContent=`${r.environment} — ${r.place||'Sem identificação'}`;$('followId').appendChild(o)});
 if(!records.length)box.innerHTML='<p class="muted">Nenhuma ocorrência salva neste aparelho.</p>';
}
function getPosition(){
 return new Promise((resolve,reject)=>{
  if(!navigator.geolocation)return reject(new Error('Este navegador não oferece geolocalização.'));
  navigator.geolocation.getCurrentPosition(async pos=>{
   const c={lat:pos.coords.latitude,lon:pos.coords.longitude,accuracy:Math.round(pos.coords.accuracy),address:'Endereço não identificado (GPS disponível)'};
   try{const u=`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${c.lat}&lon=${c.lon}`;const res=await fetch(u,{headers:{'Accept-Language':'pt-BR'}});if(res.ok){const j=await res.json();if(j.display_name)c.address=j.display_name;}}catch(e){}
   resolve(c);
  },err=>reject(new Error(err.code===1?'Permissão de localização negada. Autorize o GPS nas configurações do navegador.':'Não foi possível obter GPS. Verifique o sinal e tente novamente.')),{enableHighAccuracy:true,timeout:15000,maximumAge:0});
 });
}
$('getGps').onclick=async()=>{ $('gpsText').textContent='Obtendo GPS...';try{gps=await getPosition();$('gpsText').textContent=`GPS: ${gps.lat.toFixed(6)}, ${gps.lon.toFixed(6)} (±${gps.accuracy} m)`;}catch(e){$('gpsText').textContent=e.message;alert(e.message)}};
$('followGps').onclick=async()=>{ $('followGpsText').textContent='Obtendo GPS...';try{followGps=await getPosition();$('followGpsText').textContent=`GPS capturado: ${followGps.lat.toFixed(6)}, ${followGps.lon.toFixed(6)}`;}catch(e){$('followGpsText').textContent=e.message;alert(e.message)}};
function stampText(school,city,when,loc){
 const dt=new Date(when);const date=dt.toLocaleDateString('pt-BR');const time=dt.toLocaleTimeString('pt-BR');
 return [`Escola: ${school}`,city?`Município: ${city}`:'',`Data: ${date}  Horário: ${time}`,loc?.address||'Endereço não identificado',loc?`GPS: ${loc.lat.toFixed(6)}, ${loc.lon.toFixed(6)} (±${loc.accuracy} m)`:'GPS não capturado'].filter(Boolean).join('\n');
}
async function stamped(file,school,city,loc){
 const original=await createImageBitmap(file);
 const maxW=1600,scale=Math.min(1,maxW/original.width),w=Math.round(original.width*scale),h=Math.round(original.height*scale);
 const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.drawImage(original,0,0,w,h);
 const when=new Date().toISOString(),txt=stampText(school,city,when,loc);
 const lines=txt.split('\n'),font=Math.max(16,Math.round(w*.022)),lineH=font*1.35,pad=font*.7,boxH=lines.length*lineH+pad*2;
 ctx.fillStyle='rgba(0,0,0,.68)';ctx.fillRect(0,h-boxH,w,boxH);
 ctx.font=`600 ${font}px system-ui, sans-serif`;ctx.fillStyle='#fff';ctx.textBaseline='top';
 lines.forEach((line,i)=>ctx.fillText(line.slice(0,180),pad,h-boxH+pad+i*lineH, w-pad*2));
 const blob=await new Promise(res=>c.toBlob(res,'image/jpeg',.84));
 const data=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(blob)});
 return {data,stamp:txt,datetime:when,lat:loc?.lat??null,lon:loc?.lon??null,address:loc?.address??null,accuracy:loc?.accuracy??null};
}
async function processPhotos(input,school,city,loc){
 const out=[];for(const f of [...input.files]){if(!f.type.startsWith('image/'))continue;out.push(await stamped(f,school,city,loc));}return out;
}
$('add').onclick=async()=>{
 const school=$('school').value.trim();if(!school){alert('Informe o nome da escola.');return}
 if(!$('observation').value.trim()){alert('Descreva a observação da ocorrência.');return}
 const files=$('camera');let loc=gps;
 if(files.files.length&&!loc){try{loc=await getPosition();gps=loc;$('gpsText').textContent='GPS capturado.';}catch(e){if(!confirm(e.message+'\nDeseja salvar as fotos sem GPS?'))return;}}
 const photos=await processPhotos(files,school,$('city').value,loc);
 records.push({id:crypto.randomUUID(),school,city:$('city').value,tutor:$('tutor').value,date:$('visitDate').value,environment:$('environment').value,place:$('place').value,status:$('status').value,observation:$('observation').value,action:$('action').value,deadline:$('deadline').value,photos,followups:[]});
 save();$('place').value='';$('observation').value='';$('action').value='';$('deadline').value='';$('camera').value='';gps=null;$('gpsText').textContent='Localização ainda não capturada.';
};
$('saveFollow').onclick=async()=>{
 const r=records.find(x=>x.id===$('followId').value);if(!r){alert('Não há ocorrência para acompanhar.');return}
 let loc=followGps;const files=$('followCamera');
 if(files.files.length&&!loc){try{loc=await getPosition();}catch(e){if(!confirm(e.message+'\nDeseja salvar as fotos sem GPS?'))return;}}
 const photos=await processPhotos(files,r.school,r.city,loc);
 const date=new Date().toISOString();
 r.followups.push({date:$('visitDate').value||date.slice(0,10),status:$('followStatus').value,note:$('followNote').value,photos,location:loc});
 r.status=$('followStatus').value;save();$('followNote').value='';$('followCamera').value='';followGps=null;$('followGpsText').textContent='';
};
$('export').onclick=()=>{const payload={exportedAt:new Date().toISOString(),records};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='tutor-zelador-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)};
$('clear').onclick=()=>{if(confirm('Apagar todos os registros armazenados neste aparelho? Exporte uma cópia antes.')){records=[];save()}};
render();