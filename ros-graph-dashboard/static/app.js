const histories=new Map();
let statsExpanded=true;
import {makeScene} from './scene.js';
const $=s=>document.querySelector(s), canvas=$('#graph');
let graph={nodes:[],topics:[],services:[],actions:[]}, selected=null, inspection=null, yaw=-.45,pitch=.65,zoom=1, drag=null, positions={}, wires=[];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
  Overview:'<path d="m3 11 9-8 9 8M6 10v10h4v-6h4v6h4V10"/>',
  'ROS Graph':'<circle cx="12" cy="5" r="2.7"/><circle cx="5" cy="18" r="2.7"/><circle cx="19" cy="18" r="2.7"/><path d="m10.5 7.5-4 8m7-8 4 8"/>',
  Topics:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h4M7 13h10m-4-6 2 2-2 2"/>',
  Messages:'<path d="M5 4h14v13h-5l-4 4v-4H5zM8 8h8m-8 4h6"/>',
  TF:'<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="m11 7-4 8m6-8 4 8M8 18h8"/>',
  Diagnostics:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
  Nodes:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
  Topic:'<path d="M5 5h13M5 9h10m-2-2 2 2-2 2M5 15h13m-3-2 3 2-3 2M5 3v16"/>',
  Services:'<circle cx="12" cy="12" r="3"/><path d="m10 3-1 3-3 1-2-1-2 4 3 2-1 3-2 1 2 4 3-1 3 1 1 2 4-1 1-3 3-1 2 1 2-4-3-2 1-3 2-1-2-4-3 1-3-1-1-2z" transform="translate(1 1) scale(.88)"/>',
  Actions:'<path d="M5 4v16l15-8zM12 6h7M15 18h4"/>',
  Parameters:'<path d="M3 6h18M3 12h18M3 18h18"/><circle cx="8" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  Inspector:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/>',
  Stats:'<path d="M4 3v17h17M8 16v-4m4 4V6m4 10V9m4 7v-4"/>',
  Rate:'<path d="M2 12h5l2-7 4 14 2-7h7"/>',
  Bandwidth:'<path d="M3 18a9 9 0 0 1 18 0M7 18a5 5 0 0 1 10 0m-5 0 4-7"/>',
  Publishers:'<path d="M4 15v5h16v-5M12 16V4m-4 4 4-4 4 4"/>',
  Subscribers:'<path d="M4 15v5h16v-5M12 4v12m-4-4 4 4 4-4"/>',
  QoS:'<path d="m12 3 9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>'
};
function icon(name){
  return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.Topic}</svg>`;
}
document.querySelectorAll('[data-page],[data-tab]').forEach(button=>button.insertAdjacentHTML('afterbegin',icon(button.dataset.page||button.dataset.tab)));
$('.graph-mode').insertAdjacentHTML('afterbegin',icon('Nodes'));
async function get(url){let r=await fetch(url);if(!r.ok)throw Error(await r.text());return r.json()}
let page='ROS Graph', tabName='Inspector', graphKey='', messageLog=[], demoInitialized=false;
const expanded=new Map([['Nodes',true],['Topics',true]]);
function openInspector(open=true){
  $('#inspector').classList.toggle('open',open);
  $('#inspect-toggle').setAttribute('aria-expanded',String(open));
}
async function refresh(){
  try{
    const next=await get('/api/graph');
    $('#connection').textContent='● Connected';
    $('#connection').style.color='#65dfa1';
    $('#domain').textContent='Domain '+next.domain;
    const key=JSON.stringify(next);
    if(key===graphKey)return;
    graph=next;graphKey=key;renderList();draw();
    if(!demoInitialized&&next.nodes.some(node=>node.name==='/image_processing')&&next.nodes.some(node=>node.name==='/camera_driver')){
      demoInitialized=true;
      if(!selected&&page==='ROS Graph')select(next.topics.find(item=>item.name==='/camera/image_raw'),false);
    }
  }catch(e){$('#connection').textContent='● Disconnected';$('#connection').style.color='#ff8c91'}
}
function renderList(){
  const term=$('#search').value.toLowerCase();
  const topics=[...graph.topics].sort((a,b)=>{
    const rank=t=>t.name===selected?.name?0:/\/_action\/|^\/(rosout|parameter_events)$/.test(t.name)?2:1;
    return rank(a)-rank(b)||a.name.localeCompare(b.name);
  });
  const sections=[['Nodes',graph.nodes.filter(n=>n.name!=='/ros_graph_3d')],['Topics',topics],['Services',graph.services],['Actions',graph.actions.map(name=>({name}))]];
  const shown=sections.filter(([title])=>!['Topics','Messages'].includes(page)||title==='Topics');
  const startOpen=title=>expanded.get(title)||term;
  $('#explorer').innerHTML=shown.map(([title,items])=>{
    const filtered=items.filter(x=>x.name.toLowerCase().includes(term));
    const compact=title==='Topics'&&page==='ROS Graph'&&!term&&!expanded.get('Extra topics');
    const visible=compact?filtered.slice(0,7):filtered;
    const remaining=filtered.length-visible.length;
    return `<details data-section="${title}" ${startOpen(title)?'open':''}><summary>${icon(title)} ${title} <span class="count">(${items.length})</span></summary><ul>${visible.map(x=>`<li class="${selected?.name===x.name?'active':''}"><button data-kind="${title}" data-name="${esc(x.name)}">${icon(title==='Topics'?'Topic':title)}<span>${esc(x.name)}</span></button></li>`).join('')}</ul>${remaining?`<button class="more-topics" id="extra-topics">⋯ &nbsp;${remaining} more</button>`:title==='Topics'&&expanded.get('Extra topics')&&page==='ROS Graph'&&!term?'<button class="more-topics" id="extra-topics">Show fewer</button>':''}</details>`;
  }).join('')+`<details data-section="Parameters" ${startOpen('Parameters')?'open':''}><summary>${icon('Parameters')} Parameters</summary><button id="parameters">Browse node parameters</button></details><details data-section="TF" ${startOpen('TF')?'open':''}><summary>${icon('TF')} TF</summary><button id="tf">Browse frames</button></details>`;
  document.querySelectorAll('[data-section] > summary').forEach(el=>el.onclick=()=>expanded.set(el.parentNode.dataset.section,!el.parentNode.open));
  $('#extra-topics')?.addEventListener('click',()=>{expanded.set('Extra topics',!expanded.get('Extra topics'));renderList()});
  $('#parameters').onclick=()=>showTool(parameters);
  $('#tf').onclick=()=>showTool(tf);
  document.querySelectorAll('[data-kind]').forEach(el=>el.onclick=()=>{
    const {kind,name}=el.dataset;
    if(kind==='Topics')select(graph.topics.find(x=>x.name===name));
    if(kind==='Nodes')showNode(graph.nodes.find(x=>x.name===name));
    if(kind==='Services')showTool(()=>operationForm('service',name,graph.services.find(s=>s.name===name).types[0]));
    if(kind==='Actions')startAction(name);
  });
}
function showTool(fn){selected=null;inspection=null;openInspector();draw();fn()}
function startAction(name){
  const svc=graph.services.find(s=>s.name===name+'/_action/send_goal');
  showTool(()=>operationForm('goal',name,svc?.types[0]?.replace('/srv/','/action/').replace('_SendGoal','')||''));
}
function select(t, reveal=true){if(!t||!t.types.length)return;selected={name:t.name,type:t.types[0]};inspection=null;messageLog=[];$('#details').textContent='Waiting for '+t.name+'…';if(reveal)openInspector();setTab(page==='Messages'?'Messages':'Inspector');renderList();draw();poll()}
function showNode(n){openInspector();selected=null;inspection=null;renderList();draw();$('#details').innerHTML=`<div class="card"><div class="tag">Node</div><div class="topicname">${esc(n.name)}</div></div>${['publishers','subscribers','services'].map(k=>`<div class="card"><b>${k[0].toUpperCase()+k.slice(1)}</b><pre>${esc(Object.keys(n[k]).join('\n')||'None')}</pre></div>`).join('')}`}
function setTab(name){
  tabName=name;
  document.querySelectorAll('[data-tab]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.tab===name)));
  if(inspection)renderTopic();
}
async function poll(){
  const topic=selected;if(!topic)return;
  try{
    const query=new URLSearchParams(topic);
    const data=await get('/api/topic?'+query);
    if(topic!==selected)return;
    inspection=data;
    const historyKey=topic.name+' '+topic.type;
    const now=performance.now();
    const history=(histories.get(historyKey)||[]).filter(point=>now-point.time<=60_000);
    history.push({time:now,rate:data.rate,bw:data.bandwidth,size:data.average_size});
    histories.set(historyKey,history);
    if(data.message!=null && data.sequence!==messageLog[0]?.sequence){
      messageLog.unshift({sequence:data.sequence,time:new Date().toLocaleTimeString(),message:data.message});
      if(messageLog.length>30)messageLog.pop();
    }
    renderTopic();
  }catch(e){if(topic===selected)$('#details').textContent='Unable to inspect topic: '+e.message}
}
function row(label,value){return `<div class="row"><span>${label}</span><span>${esc(value)}</span></div>`}
function statSparkline(history,key,label){
  const values=history.map(point=>point[key]).filter(Number.isFinite);
  const width=160,height=22;
  const last=history.at(-1);
  const first=history[0];
  const span=Math.max(1000,(last?.time??0)-(first?.time??0));
  const low=values.length?Math.min(...values):0;
  const high=values.length?Math.max(...values):0;
  const padding=Math.max((high-low)*.18,Math.abs(high)*.004,.01);
  let previous=null,trace='';
  for(const point of history){
    if(!Number.isFinite(point[key])){previous=null;continue}
    const x=width-(last.time-point.time)/span*(width-2)-1;
    const y=height-2-(point[key]-low+padding)/(high-low+padding*2)*(height-4);
    const command=previous&&point.time-previous.time<=3500?'L':'M';
    trace+=`${command}${x.toFixed(1)} ${y.toFixed(1)} `;
    previous=point;
  }
  const dot=values.length===1?`<circle cx="159" cy="${height/2}" r="1.7" fill="currentColor"/>`:'';
  return `<svg class="stat-chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${label}, last ${Math.round(span/1000)} seconds">
    <path class="stat-baseline" d="M0 20H${width}"/>
    <path class="stat-trace" d="${trace}"/>${dot}
  </svg>`;
}
function formatSize(bytes){
  if(!Number.isFinite(bytes))return '—';
  if(bytes>=1e6)return (bytes/1e6).toFixed(2)+' MB';
  if(bytes>=1e3)return (bytes/1e3).toFixed(2)+' kB';
  return Math.round(bytes)+' B';
}
function renderTopic(){
  const d=inspection, history=histories.get(d.name+' '+d.type)||[];
  const bandwidth=(d.bandwidth/1e6).toFixed(d.bandwidth>=1e7?1:3);
  const metrics=[
    {label:'Rate (Hz)',summary:d.rate+' Hz',value:d.rate.toFixed(1),key:'rate'},
    {label:'Bandwidth (MB/s)',summary:bandwidth+' MB/s',value:bandwidth,key:'bw'},
    {label:'Msg size (avg)',value:formatSize(d.average_size),key:'size'}
  ];
  const publisherQoS=(d.publishers[0]?.qos||'');
  const qos=[...publisherQoS.matchAll(/(?:^|[,(] *)(reliability|durability|depth)=(\d+)/g)].map(([,key,value])=>{
    if(key==='depth')return +value>0?'depth '+value:'';
    return ({reliability:{1:'Reliable',2:'Best effort'},durability:{1:'Transient local',2:'Volatile'}})[key]?.[value]||'';
  }).filter(Boolean).join(', ');
  const endpoints=items=>items.length?`${items.length} &nbsp; <small>(${items.map(x=>esc(x.node)).join(', ')})</small>`:'0';
  const topicRows=[
    ['Topic','Message type',`<code>${esc(d.type)}</code>`],
    ['Rate','Rate',esc(metrics[0].summary)],
    ['Bandwidth','Bandwidth',esc(metrics[1].summary)],
    ['Publishers','Publishers',endpoints(d.publishers)],
    ['Subscribers','Subscribers',endpoints(d.subscribers)],
    ['QoS','QoS',esc(qos||'Unavailable')]
  ];
  const summary=`<div class="topic-summary">${topicRows.map(([symbol,title,value])=>`<div class="topic-row">${icon(symbol)}<span>${title}</span><span>${value}</span></div>`).join('')}</div>`;
  const sample=`<div class="card"><b>▤ &nbsp;Sample message</b><div class="sample-body"><pre>${esc(d.error||(d.message?JSON.stringify(d.message,null,2):'Waiting for a message…'))}</pre></div></div>`;
  const stats=`<details class="card topic-stats" ${statsExpanded?'open':''}>
    <summary>${icon('Stats')} <span>Topic Statistics (live)</span></summary>
    <div class="stat-rows">${metrics.map(({label,value,key})=>`<div class="stat-line">
      <span>${label}</span><strong>${esc(value)}</strong>${statSparkline(history,key,label)}
    </div>`).join('')}</div>
  </details>`;
  const endpoint=`<div class="card"><b>Endpoint QoS</b>${[...d.publishers,...d.subscribers].map(x=>`<details><summary>${esc(x.node)}</summary>${[...x.qos.matchAll(/(?:^|[,(] *)(reliability|durability|depth)=(\d+)/g)].map(([,k,v])=>row(k,({reliability:{1:'Reliable',2:'Best effort'},durability:{1:'Transient local',2:'Volatile'}})[k]?.[v]??v)).join('')}<pre>${esc(x.qos)}</pre></details>`).join('')}</div>`;
  const log=`<div class="card"><b>Recent sampled messages</b><pre>${esc(messageLog.slice(1,6).map(x=>x.time+' '+JSON.stringify(x.message)).join('\n')||'Waiting for more messages…')}</pre></div>`;
  const details=$('#details');
  const layout=JSON.stringify([d.name,d.type,tabName]);
  const expandedEndpoints=new Set([...details.querySelectorAll('.card:not(.topic-stats) details[open] summary')].map(el=>el.textContent));
  const content=document.createElement('div');
  content.innerHTML=`<div class="card topic-heading"><div class="tag topic-tag"><strong>${icon("Topic")} Topic</strong><span>Selected</span></div><div class="topicname">${esc(d.name)}</div></div>`+(tabName==='Stats'?stats:tabName==='Messages'?sample+log:summary+sample+stats+endpoint);
  const liveCard=details.querySelector('.topic-stats');
  if(details.dataset.topicLayout===layout&&liveCard&&content.querySelector('.topic-stats')){
    // Keep the header and its focus in place while refreshing the measured values.
    const oldCards=[...details.children];
    for(const [index,card] of [...content.children].entries()){
      if(oldCards[index]===liveCard)liveCard.querySelector('.stat-rows').replaceWith(card.querySelector('.stat-rows'));
      else if(oldCards[index]&&!oldCards[index].isEqualNode(card))oldCards[index].replaceWith(card);
    }
  }else{
    details.replaceChildren(...content.children);
    details.dataset.topicLayout=layout;
    details.querySelector('.topic-stats summary')?.addEventListener('click',event=>{
      statsExpanded=!event.currentTarget.parentElement.open;
    });
  }
  details.querySelectorAll('details:not(.topic-stats)').forEach(el=>{el.open=expandedEndpoints.has(el.querySelector('summary').textContent)});

}
const view=makeScene(canvas,select,showNode,(kind,item)=>kind==='action'?startAction(item.name):showTool(()=>operationForm('service',item.name,item.types[0])));
function draw(){view.update(graph,selected);$('#empty').hidden=graph.nodes.some(n=>n.name!='/ros_graph_3d')}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
document.querySelectorAll('[data-layer]').forEach(input=>input.onchange=()=>{
  view.setLayer(input.dataset.layer,input.checked);
  draw();
});
document.querySelectorAll('[data-camera]').forEach(b=>b.onclick=()=>{
  view.control(b.dataset.camera);
  if(['pan','orbit'].includes(b.dataset.camera))document.querySelectorAll('.camera-tools [aria-pressed]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
});
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{
  page=b.dataset.page;
  document.querySelectorAll('[data-page]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  renderList();
  if(page==='TF')showTool(tf);
  if(page==='Messages'){setTab('Messages');openInspector();}
  if(page==='Overview'||page==='Diagnostics')showTool(()=>{
    const missing=graph.topics.filter(t=>!graph.nodes.some(n=>t.name in n.publishers));
    $('#details').innerHTML=`<div class="card"><b>${page}</b>${row('Nodes',graph.nodes.length)}${row('Topics',graph.topics.length)}${row('Services',graph.services.length)}${row('Actions',graph.actions.length)}${page==='Diagnostics'?missing.map(t=>row('No publisher',t.name)).join(''):''}</div>`;
  });
});
$('#inspect-toggle').onclick=()=>openInspector(!$('#inspector').classList.contains('open'));
$('#close-inspector').onclick=()=>openInspector(false);
$('#search').oninput=renderList;$('#refresh').onclick=refresh;
refresh();setInterval(refresh,3000);setInterval(poll,1000);
async function post(data){let r=await fetch('/api/operate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});let d=await r.json();if(!r.ok)throw Error(d.error);return d}
function operationForm(operation,name,type){$('#details').innerHTML=`<div class="card"><div class="tag">${operation==='goal'?'Action':'Service'}</div><h3>${esc(name)}</h3><label>Interface type<input id="optype" style="width:100%" value="${esc(type)}"></label><p class="muted">Request fields as JSON. This sends a live ROS request.</p><textarea id="fields" rows="8" style="width:100%">{}</textarea><button id="send">${operation==='goal'?'Send goal':'Call service'}</button><button id="cancel" hidden>Cancel goal</button><pre id="result"></pre></div>`;$('#send').onclick=async()=>{try{let d=await post({operation,name,type:$('#optype').value,fields:JSON.parse($('#fields').value)});$('#result').textContent=JSON.stringify(d,null,2);if(d.id){$('#cancel').hidden=false;$('#cancel').onclick=async()=>{$('#result').textContent=JSON.stringify(await post({operation:'cancel',id:d.id}),null,2)};let timer=setInterval(async()=>{if(!$('#result')){clearInterval(timer);return}let result=await get('/api/result?id='+d.id);$('#result').textContent=JSON.stringify(result,null,2);if(!result.pending)clearInterval(timer)},1000)}}catch(e){$('#result').textContent=e.message}}}
async function parameters(){let nodes=graph.nodes.filter(n=>n.name!='/ros_graph_3d');$('#details').innerHTML=`<div class="card"><h3>Parameters</h3><select id="paramnode">${nodes.map(n=>`<option>${esc(n.name)}</option>`).join('')}</select><button id="loadparams">Load</button><div id="paramvalues"></div></div>`;$('#loadparams').onclick=async()=>{let name=$('#paramnode').value;try{let values=await get('/api/parameters?name='+encodeURIComponent(name));$('#paramvalues').innerHTML=Object.entries(values).map(([k,v],i)=>{let keys={1:'bool_value',2:'integer_value',3:'double_value',4:'string_value',5:'byte_array_value',6:'bool_array_value',7:'integer_array_value',8:'double_array_value',9:'string_array_value'};return `<p>${esc(k)}</p><input style="width:100%" id="p${i}" value="${esc(JSON.stringify(v[keys[v.type]]))}"><button data-param="${esc(k)}" data-input="p${i}">Save</button>`}).join('');document.querySelectorAll('[data-param]').forEach(b=>b.onclick=async()=>{try{let d=await post({operation:'parameter',name,parameter:b.dataset.param,value:JSON.parse($('#'+b.dataset.input).value)});alert(JSON.stringify(d))}catch(e){alert(e.message)}})}catch(e){$('#paramvalues').textContent=e.message}}}
async function tf(){try{let frames=await get('/api/tf');$('#details').innerHTML=`<div class="card"><h3>TF frames</h3>${frames.map(t=>`<details><summary>${esc(t.header.frame_id)} → ${esc(t.child_frame_id)}</summary><pre>${esc(JSON.stringify(t.transform,null,2))}</pre></details>`).join('')||'<p>Waiting for /tf or /tf_static transforms.</p>'}<button id="tfreload">Refresh</button></div>`;$('#tfreload').onclick=tf}catch(e){$('#details').textContent=e.message}}
