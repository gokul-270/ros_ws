import * as T from './three.module.js';
export function makeScene(canvas,onTopic,onNode,onInterface){
 const renderer=new T.WebGLRenderer({canvas,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));const scene=new T.Scene();scene.background=new T.Color('#101823');scene.fog=new T.Fog('#101823',40,85);const camera=new T.PerspectiveCamera(45,1,.1,100);let yaw=.5,pitch=.8,radius=22;scene.add(new T.HemisphereLight(0xb6dcff,0x142136,2.1));let light=new T.DirectionalLight(0xe1edff,2.9);light.position.set(-5,9,5);scene.add(light);const rim=new T.DirectionalLight(0x7aabff,1.8);rim.position.set(5,6,-8);scene.add(rim);const grid=new T.GridHelper(64,50,0x26364a,0x1c293a);grid.rotation.y=Math.PI/4;scene.add(grid);let group=new T.Group();scene.add(group);let targets=[],edges=[];const ray=new T.Raycaster(),mouse=new T.Vector2();
 function material(color, metalness=.29, roughness=.35){
   return new T.MeshStandardMaterial({color,metalness,roughness});
 }
 function mesh(group,geometry,surface,x,y,z){
   const part=new T.Mesh(geometry,surface);
   part.position.set(x,y,z);
   group.add(part);
   return part;
 }
 function box(group,x,y,z,w,h,d,color){
   return mesh(group,new T.BoxGeometry(w,h,d),material(color),x,y,z);
 }
 function housing(group,x,y,z,w,h,d,color,bevel=.07){
   const edge=Math.min(bevel,w*.21,h*.23,d*.23);
   const a=w/2-edge,b=h/2-edge;
   const shape=new T.Shape();
   shape.moveTo(-a,-b);shape.lineTo(a,-b);shape.lineTo(a,b);shape.lineTo(-a,b);shape.closePath();
   const geo=new T.ExtrudeGeometry(shape,{depth:d-2*edge,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:edge,bevelThickness:edge});
   geo.translate(0,0,-(d-2*edge)/2);
   return mesh(group,geo,material(color),x,y,z);
 }
 function cylinder(group,x,y,z,r,h,color,options={}){
   const surface=options.glow
     ? new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.55,roughness:.32})
     : material(color,options.metalness??.42,options.roughness??.32);
   const result=mesh(group,new T.CylinderGeometry(r,r,h,40),surface,x,y,z);
   if(options.axis==='z')result.rotation.x=Math.PI/2;
   if(options.axis==='x')result.rotation.z=Math.PI/2;
   return result;
 }
 function glowBox(group,x,y,z,w,h,d,color){
   return mesh(group,new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color}),x,y,z);
 }
 function trace(group,points,color){
   const line=new T.Line(new T.BufferGeometry().setFromPoints(points.map(([x,y,z])=>new T.Vector3(x,y,z))),new T.LineBasicMaterial({color}));
   group.add(line);
 }
 const labelLayer=document.createElement('div');
 labelLayer.className='graph-labels';
 canvas.after(labelLayer);
 let labels=[];
 function label(text,subtitle,color,position,click,priority=0){
   const button=document.createElement('button');
   button.type='button';
   button.className=subtitle?'node-label':'wire-label';
   button.style.setProperty('--wire-color',color);
   button.textContent=text;
   button.title=text;
   if(subtitle){
     const role=document.createElement('small');
     role.textContent='(Node)';
     const status=document.createElement('small');
     status.className='node-status';
     status.textContent='● Discovered';
     button.append(role,status);
   }
   button.onclick=click;
   labelLayer.append(button);
   labels.push({button,position,priority});
 }
 function placeLabels(width,height){
   const placed=[];
   const point=new T.Vector3();
   for(const {button,position,priority} of labels){
     point.copy(position).project(camera);
     const x=(point.x+1)*width/2,y=(1-point.y)*height/2;
     const half=button.offsetWidth/2,h=button.offsetHeight;
     const outside=x-half<3||x+half>width-3||y<2||y+h>height-2;
     let offset=0;
     const collides=(dy)=>placed.some(r=>x-half<r.right+4&&x+half>r.left-4&&y+dy<r.bottom+4&&y+dy+h>r.top-4);
     if(!outside&&priority<2&&collides(0))offset=[-h-5,h+5,-2*h-10].find(dy=>y+dy>4&&y+dy+h<height-4&&!collides(dy))??0;
     const hide=outside||(priority<2&&collides(offset));
     button.style.visibility=hide?'hidden':'visible';
     if(!hide){
       button.style.transform=`translate3d(${x-half}px,${y+offset}px,0)`;
       placed.push({left:x-half,right:x+half,top:y+offset,bottom:y+offset+h});
     }
   }
 }
 function model(name){
   const root=new T.Group(), g=new T.Group();
   const shadow=mesh(root,new T.CircleGeometry(1.62,36),new T.MeshBasicMaterial({color:0x090e17,transparent:true,opacity:.30,depthWrite:false}),.11,-.16,-.12);
   shadow.rotation.x=-Math.PI/2;
   housing(root,0,.045,0,2.50,.28,2.12,0x3c5276).rotation.y=-.13;
   housing(root,0,.19,0,2.28,.11,1.9,0x2780bc,.035).rotation.y=-.13;
   housing(root,0,.245,0,2.18,.09,1.80,0x213852,.03).rotation.y=-.13;
   root.add(g);
   g.rotation.y=-.38;
   if(/image_processing/i.test(name)){
     housing(g,0,1.04,0,1.55,1.39,.84,0x708cba,.13);
     housing(g,0,1.04,.437,1.37,1.21,.13,0x1d375a,.04);
     housing(g,0,1.04,.508,1.19,1.03,.045,0x101b31,.015);
     const mountains=new T.Shape();
     mountains.moveTo(-.51,.61);mountains.lineTo(-.21,1.08);mountains.lineTo(.02,.85);mountains.lineTo(.26,1.22);
     mountains.lineTo(.52,.82);mountains.lineTo(.52,.64);mountains.closePath();
     mesh(g,new T.ShapeGeometry(mountains),new T.MeshBasicMaterial({color:0x64aff6}),0,0,.538);
     cylinder(g,-.31,1.31,.55,.095,.023,0x9ad6fb,{axis:'z',glow:true});
     for(let i=0;i<4;i++)box(g,-.781,.81+i*.12,.05,.016,.036,.27,0x324765);
   }else if(/camera/i.test(name)){
     housing(g,0,.53,0,.88,.30,.66,0x233a5c,.05);
     housing(g,0,1.06,0,1.45,1.12,.97,0x8aa0c5,.135);
     housing(g,0,1.02,.49,1.22,.92,.16,0x374c6c,.08);
     const bands=[[.63,.43,.28,0x213047],[.78,.385,.12,0x637ca5],[.856,.33,.079,0x131d31],[.902,.265,.041,0x3e5786],[.929,.21,.028,0x182342]];
     for(const [z,r,h,color] of bands)cylinder(g,.075,1,z,r,h,color,{axis:'z'});
     cylinder(g,.02,1.07,.95,.07,.012,0x745ec5,{axis:'z',glow:true});
     for(let i=0;i<3;i++)box(g,-.73,.89+i*.11,-.03,.015,.035,.3,0x536a90);
   }else if(/lidar|scan/i.test(name)){
     const bands=[[.41,.76,.19,0x152337],[.63,.72,.26,0x263956],[.76,.705,.13,0x1bcef0],[.96,.71,.30,0x1e2b42],[1.115,.729,.071,0x687da5],[1.153,.65,.045,0x8fa9cf]];
     for(const [y,r,h,color] of bands)cylinder(g,0,y,0,r,h,color,{glow:color===0x1bcef0});
   }else if(/robot_base/i.test(name)){
     housing(g,0,.62,0,1.64,.53,1.46,0xc79427,.11);
     housing(g,0,.42,0,1.62,.25,1.49,0x243246,.06);
     housing(g,0,.56,.75,1.4,.22,.24,0x15253c,.06);
     for(const side of [-1,1]){
       glowBox(g,side*.48,.59,.878,.22,.075,.025,0x69dfff);
       for(const z of [-.52,.52]){
         cylinder(g,side*.865,.47,z,.35,.30,0x242d3a,{axis:'x',roughness:.94,metalness:.03});
         cylinder(g,side*1.016,.47,z,.25,.065,0x63738d,{axis:'x'});
         cylinder(g,side*1.052,.47,z,.115,.055,0x263751,{axis:'x'});
         for(let i=0;i<12;i++){
           const angle=i*Math.PI/6;
           const tread=box(g,side*.88,.47+.345*Math.cos(angle),z+.345*Math.sin(angle),.29,.05,.080,0x323b47);
           tread.rotation.x=angle;
         }
       }
     }
     housing(g,0,1,-.06,1.12,.25,.78,0x556e96,.06);
     housing(g,0,1.02,.362,.90,.17,.10,0x202d44,.03);
     for(const side of [-1,1])cylinder(g,side*.24,1.02,.42,.063,.032,0x7a97be,{axis:'z'});
     cylinder(g,.28,1.39,-.28,.045,.58,0x6a819f);
     cylinder(g,.28,1.69,-.28,.055,.045,0xb1c5df);
   }else if(/nav|plan/i.test(name)){
     housing(g,0,.48,0,1.83,.35,1.52,0x264878,.085);
     housing(g,0,.665,0,1.62,.10,1.29,0x2c537d,.03);
     trace(g,[[-.73,.728,.35],[-.34,.728,.15],[-.13,.728,.32],[.16,.728,.20],[.32,.728,-.17],[.69,.728,-.40]],0x70c8f5);
     trace(g,[[-.62,.728,-.45],[-.27,.728,-.34],[0,.728,-.46],[.33,.728,-.22],[.72,.728,.23]],0x5c92c6);
     trace(g,[[-.46,.728,-.53],[-.31,.728,-.21],[-.4,.728,.15],[-.31,.728,.60]],0x4e83b3);
     const pin=new T.Shape();
     pin.moveTo(0,-.57);pin.bezierCurveTo(-.25,-.20,-.44,.04,-.44,.31);
     pin.bezierCurveTo(-.44,.91,.44,.91,.44,.31);pin.bezierCurveTo(.44,.04,.25,-.20,0,-.57);
     const hole=new T.Path();hole.absarc(0,.37,.16,0,Math.PI*2,true);pin.holes.push(hole);
     const geo=new T.ExtrudeGeometry(pin,{depth:.18,bevelThickness:.055,bevelSize:.055,bevelSegments:3});
     mesh(g,geo,material(0xaf88f6),0,1.30,-.08);
   }else if(/control/i.test(name)){
     housing(g,0,.67,0,1.58,.60,1.48,0x263752,.115);
     housing(g,0,.98,0,1.47,.10,1.38,0x3a5479,.034);
     for(let i=0;i<6;i++){
       const v=(i-2.5)*.235;
       for(const side of [-1,1]){
         housing(g,v,.62,side*.775,.095,.31,.24,0x647e9f,.027);
         housing(g,side*.814,.62,v,.24,.31,.095,0x647e9f,.027);
       }
     }
     const gear=new T.Shape();
     for(let i=0;i<40;i++){
       const angle=i*Math.PI/20,r=i%5===0||i%5===4?.39:.50;
       if(i===0)gear.moveTo(r,0);else gear.lineTo(r*Math.cos(angle),r*Math.sin(angle));
     }
     gear.closePath();
     const hole=new T.Path();hole.absarc(0,0,.145,0,Math.PI*2,true);gear.holes.push(hole);
     const geo=new T.ExtrudeGeometry(gear,{depth:.115,bevelSize:.036,bevelThickness:.035,bevelSegments:3});
     mesh(g,geo,material(0x81bae9),0,1.03,0).rotation.x=-Math.PI/2;
   }else{
     housing(g,0,.69,0,1.41,.75,1.20,0x557aa9,.10);
     housing(g,0,1.10,0,1.18,.08,1.02,0x709aca,.025);
     for(let i=-2;i<=2;i++)box(g,i*.22,.65,.618,.072,.31,.024,0x283c5b);
     glowBox(g,.39,.87,.631,.11,.08,.027,0x76deed);
   }
   return root;
 }
 function clear(){group.traverse(o=>{o.geometry?.dispose();if(o.material){o.material.map?.dispose();o.material.dispose()}});group.clear();targets=[];edges=[];labels=[];labelLayer.replaceChildren()}
 const center=new T.Vector3();
 let mode='orbit', top=false, bounds=9, signature='';
 const map=document.querySelector('#minimap');
 const demoLayout={
   camera_driver:[-6.75,-7.6],image_processing:[4.45,-6.6],
   lidar_driver:[-6.5,.85],navigation:[.18,2.12],control:[6.8,2.75],robot_base:[.3,7.35]
 };
 const layers={service:false,action:false};
 const demoRoutes={
   '/camera/image_raw':[[-4.3,-8.7],[1.6,-5.4]],
   '/camera/camera_info':[[-3.8,-3.55],[.2,-2.8]],
   '/perception/objects':[[4.3,-.65],[1.8,-.3]],
   '/lidar/scan':[[-4.8,.70],[-2.0,1.22]],
   '/cmd_vel':[[2.0,1.66],[5.4,3.35]],
   '/drive/command':[[6.52,5.50],[3.2,7.06]],
   '/odom':[[-1.24,5.35],[-.72,4.1]]
 };
 function fit(){
   const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
   center.set(0,0,aspect>=.9?1.6:0);
   const scale=aspect>=.9?.84:1;
   radius=Math.max(15,bounds*scale/Math.tan(Math.PI/8)/Math.min(1,aspect));
 }
 function control(action){
   if(action==='fit'){top=false;yaw=.07;pitch=.76;fit()}
   if(action==='pan'||action==='orbit')mode=action;
   if(action==='top')top=!top;
   if(action==='in')radius*=.82;
   if(action==='out')radius*=1.22;
 }
 function setLayer(name,visible){
   layers[name]=visible;
 }
 function update(graph,selected){
   const next=JSON.stringify([graph,selected,layers]);
   if(next===signature)return;
   const first=!signature || !targets.length;
   signature=next;clear();
   const nodes=graph.nodes.filter(n=>n.name!='/ros_graph_3d').sort((a,b)=>a.name.localeCompare(b.name));
   const positions=new Map();
   const span=Math.max(6.5,nodes.length*0.85);
   const isDemo=Object.keys(demoLayout).every(name=>nodes.some(node=>node.name==='/'+name));
   nodes.forEach((node,i)=>{
     const angle=i/nodes.length*Math.PI*2;
     const [x,z]=(isDemo&&demoLayout[node.name.slice(1)])||[Math.cos(angle)*span,Math.sin(angle)*span];
     const point=new T.Vector3(x,.18,z);
     positions.set(node.name,point);
     const icon=model(node.name);icon.position.copy(point);icon.userData={node};
     group.add(icon);targets.push(icon);
     label(node.name,true,'#506984',point.clone().add(new T.Vector3(0,.14,1.05)),()=>onNode(node),2);
   });
   bounds=Math.max(7,...[...positions.values()].map(p=>Math.hypot(p.x,p.z)+2));
   if(first)control('fit');
   const links=[];
   function connect(items,kind,source,target){
     for(const item of items)for(const a of nodes.filter(n=>source(n,item.name)))for(const b of nodes.filter(n=>target(n,item.name))){
       if(a!==b)links.push({a,b,item,kind});
     }
   }
   connect(graph.topics.filter(t=>!['/parameter_events','/rosout','/tf','/tf_static'].includes(t.name)&&!t.name.includes('/_action/')),'topic',(n,k)=>k in n.publishers,(n,k)=>k in n.subscribers);
   if(layers.service)connect(graph.services.filter(t=>!t.name.includes('/_action/')&&!/\/(list_parameters|get_parameters|describe_parameters|get_parameter_types|set_parameters|set_parameters_atomically)$/.test(t.name)),'service',(n,k)=>k in (n.clients||{}),(n,k)=>k in n.services);
   if(layers.action)connect(graph.actions.map(name=>({name})),'action',(n,k)=>k+'/_action/send_goal' in (n.clients||{}),(n,k)=>k+'/_action/send_goal' in n.services);
   for(const [index,{a,b,item,kind}] of links.entries()){
     const source=positions.get(a.name), destination=positions.get(b.name);
     const start=source.clone().lerp(destination,.13).add(new T.Vector3(0,.55,0));
     const end=destination.clone().lerp(source,.13).add(new T.Vector3(0,.55,0));
     const offset=kind==='action'?2.45:kind==='service'?1.2:1.25+(index%3)*.45;
     const sideways=new T.Vector3(end.z-start.z,0,start.x-end.x).normalize().multiplyScalar(offset);
     const first=start.clone().lerp(end,.28).addScaledVector(sideways,1.0);
     const second=start.clone().lerp(end,.73).addScaledVector(sideways,kind==='topic'?-.46:.68);
     first.y+=.52;second.y+=.24;
     if(isDemo&&kind==='topic'&&demoRoutes[item.name]){
       const [[x1,z1],[x2,z2]]=demoRoutes[item.name];
       first.set(x1,.82,z1);second.set(x2,.67,z2);
     }
     const curve=new T.CubicBezierCurve3(start,first,second,end);
     const active=selected?.name===item.name;
     const color=active?0x48f5ff:kind==='service'?0xf6bd75:kind==='action'?0x71dbe7:/cmd|control|drive/.test(item.name)?0x4ce6d2:0xb695ff;
     const wire=new T.Mesh(new T.TubeGeometry(curve,32,.17,7,false),new T.MeshBasicMaterial({visible:false}));
     wire.userData={item,kind};group.add(wire);targets.push(wire);
     if(kind==='topic'){
       if(active)for(const [width,opacity] of [[.23,.055],[.15,.095]]){
         const surface=new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending});
         group.add(new T.Mesh(new T.TubeGeometry(curve,36,width,8,false),surface));
       }
       group.add(new T.Mesh(new T.TubeGeometry(curve,40,active?.083:.037,8,false),new T.MeshBasicMaterial({color})));
     }else{
       const points=curve.getPoints(40);
       const line=new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineDashedMaterial({color,dashSize:.23,gapSize:.13}));
       line.computeLineDistances();group.add(line);
     }
     const arrow=new T.Mesh(new T.ConeGeometry(active?.19:.145,active?.57:.42,10),new T.MeshBasicMaterial({color}));
     group.add(arrow);edges.push({curve,arrow,active});
     const labelAt=curve.getPoint(item.name==='/demo/reset'?.37:item.name==='/demo/plan'?.68:.5);
     labelAt.y+=.68;
     label(item.name,false,'#'+color.toString(16).padStart(6,'0'),labelAt,()=>kind==='topic'?onTopic(item):onInterface(kind,item),active?3:1);

   }
   labels.sort((a,b)=>b.priority-a.priority);
   const coord=p=>[50+p.x*36/bounds,32+p.z*26/bounds];
   map.innerHTML='<svg viewBox="0 0 100 64" aria-hidden="true">'+links.map(({a,b})=>{
     const [x,y]=coord(positions.get(a.name)),[u,v]=coord(positions.get(b.name));
     return `<path d="M${x} ${y}L${u} ${v}" stroke="#a58cf5"/>`;
   }).join('')+[...positions.values()].map(p=>{
     const [x,y]=coord(p);return `<circle cx="${x}" cy="${y}" r="3" fill="#55d9ee"/>`;
   }).join('')+'</svg>';
 }
 let drag;
 canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{
   if(!drag)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.moved ||= Math.abs(dx)+Math.abs(dy)>2;
   if(mode==='pan'||e.shiftKey){
     const scale=radius*.0018;
     center.addScaledVector(new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),-dx*scale);
     center.addScaledVector(new T.Vector3(Math.sin(yaw),0,Math.cos(yaw)),-dy*scale);
   }else{top=false;yaw-=dx*.008;pitch=T.MathUtils.clamp(pitch+dy*.006,.15,1.47)}
   drag.x=e.clientX;drag.y=e.clientY;
 };
 canvas.onpointercancel=()=>{drag=null};
 canvas.onpointerup=e=>{
   if(drag&&!drag.moved){
     const rect=canvas.getBoundingClientRect();
     mouse.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
     ray.setFromCamera(mouse,camera);
     let object=ray.intersectObjects(targets,true)[0]?.object;
     while(object&&!object.userData.item&&!object.userData.node)object=object.parent;
     if(object?.userData.node)onNode(object.userData.node);
     else if(object?.userData.kind==='topic')onTopic(object.userData.item);
     else if(object?.userData.item)onInterface(object.userData.kind,object.userData.item);
   }
   drag=null;
 };
 canvas.onwheel=e=>{e.preventDefault();radius=T.MathUtils.clamp(radius*Math.exp(e.deltaY*.001),5,240)};
 let prevW=0,prevH=0;
 function frame(time){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(w&&h){
     if(w!==prevW||h!==prevH){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();if(prevW!==w)fit();prevW=w;prevH=h}
     const tilt=top?1.569:pitch;
     camera.position.set(Math.sin(yaw)*Math.cos(tilt)*radius,Math.sin(tilt)*radius,Math.cos(yaw)*Math.cos(tilt)*radius).add(center);
     camera.lookAt(center);
     edges.forEach((edge,i)=>{
       const t=edge.active?.86:.25+((time*.00018+i*.17)%1)*.57;
       edge.arrow.position.copy(edge.curve.getPoint(t));
       edge.arrow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),edge.curve.getTangent(t));
     });
     renderer.render(scene,camera);
     placeLabels(w,h);
   }
   requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
 return {update,control,setLayer};
}
