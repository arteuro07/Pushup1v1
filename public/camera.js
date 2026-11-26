import { FilesetResolver, PoseLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const $=s=>document.querySelector(s);
const video=$("#camera-video"), canvas=$("#pose-canvas"), ctx=canvas.getContext("2d");
let stream=null, landmarker=null, raf=0, lastVideoTime=-1, frames=0, fpsAt=performance.now(), fps=0, reps=0, phase="up", downAt=0, upFrames=0, downFrames=0, lastCountAt=0, busy=false;
const modelUrl="https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
function angle(a,b,c){const ab=[a.x-b.x,a.y-b.y],cb=[c.x-b.x,c.y-b.y];const dot=ab[0]*cb[0]+ab[1]*cb[1],m=Math.hypot(...ab)*Math.hypot(...cb);return Math.acos(Math.max(-1,Math.min(1,dot/(m||1))))*180/Math.PI}
function visible(p){return p&&((p.visibility??1)>.55)&&((p.presence??1)>.45)}
function reset(){reps=0;phase="up";downAt=0;upFrames=0;downFrames=0;lastCountAt=0;$("#rep-count").textContent="0";$("#rep-state").textContent="En attente d'une pompe";}
function drawPose(points){ctx.clearRect(0,0,canvas.width,canvas.height);if(!points)return;const links=[[11,13],[13,15],[12,14],[14,16],[11,12],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];ctx.lineWidth=3;ctx.strokeStyle="#c8ff38";ctx.fillStyle="#ffffff";for(const [a,b] of links){if(!points[a]||!points[b])continue;ctx.beginPath();ctx.moveTo(points[a].x*canvas.width,points[a].y*canvas.height);ctx.lineTo(points[b].x*canvas.width,points[b].y*canvas.height);ctx.stroke()}for(const i of [11,12,13,14,15,16,23,24,25,26,27,28]){const p=points[i];if(!p)continue;ctx.beginPath();ctx.arc(p.x*canvas.width,p.y*canvas.height,4,0,Math.PI*2);ctx.fill()}}
function processPose(points){
 const ids=[11,12,13,14,15,16,23,24,25,26,27,28];
 if(!ids.every(i=>visible(points[i]))){$("#posture-state").textContent="CORPS INCOMPLET";$("#rep-state").textContent="Montre les deux bras et le corps entier à la caméra";upFrames=0;downFrames=0;return}
 const left=angle(points[11],points[13],points[15]), right=angle(points[12],points[14],points[16]);
 const avg=(left+right)/2, symmetry=Math.abs(left-right);
 const shoulderY=(points[11].y+points[12].y)/2, hipY=(points[23].y+points[24].y)/2;
 const ankleY=(points[27].y+points[28].y)/2;
 const shoulderWidth=Math.abs(points[11].x-points[12].x);
 const hipWidth=Math.abs(points[23].x-points[24].x);
 const centered=shoulderWidth>.025&&hipWidth>.015;
 const armsBalanced=symmetry<55;
 const torsoProjection=Math.abs(shoulderY-hipY);
 const bodyVisible=centered&&Number.isFinite(ankleY);
 $("#elbow-angle").textContent=Math.round(left)+"° / "+Math.round(right)+"°";
 const postureOk=bodyVisible&&armsBalanced&&torsoProjection<.28;
 $("#posture-state").textContent=!bodyVisible?"CADRAGE":!armsBalanced?"BRAS DÉSÉQUILIBRÉS":postureOk?"FACE CAMÉRA":"REPOSITIONNE-TOI";
 if(!postureOk){$("#rep-state").textContent="Garde les deux bras visibles et face à la caméra";upFrames=0;downFrames=0;return}
 if(avg>145){upFrames++;downFrames=0;if(phase==="down"&&upFrames>=4&&performance.now()-downAt>450&&performance.now()-lastCountAt>700){reps++;lastCountAt=performance.now();phase="up";$("#rep-count").textContent=String(reps);$("#rep-state").textContent="Mouvement validé ✓"}else if(phase==="up")$("#rep-state").textContent="Position haute détectée"}
 else if(avg<105){downFrames++;upFrames=0;if(phase==="up"&&downFrames>=4){phase="down";downAt=performance.now();$("#rep-state").textContent="Descente détectée — remonte complètement"}}
 else{upFrames=0;downFrames=0;if(phase==="down")$("#rep-state").textContent="Continue la remontée"}
}
async function initModel(){if(landmarker)return landmarker;$("#camera-feedback").textContent="Chargement du modèle de détection…";const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");landmarker=await PoseLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:modelUrl},runningMode:"VIDEO",numPoses:1,minPoseDetectionConfidence:.55,minPosePresenceConfidence:.55,minTrackingConfidence:.55});return landmarker}
async function start(){try{if(!navigator.mediaDevices?.getUserMedia)throw new Error("Caméra indisponible. Ouvre le site en HTTPS dans Chrome.");$("#start-camera").disabled=true;await initModel();stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:$("#camera-facing").value},width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}}});video.srcObject=stream;await video.play();canvas.width=video.videoWidth;canvas.height=video.videoHeight;$("#camera-placeholder").hidden=true;$("#start-camera").disabled=true;$("#stop-camera").disabled=false;$("#vision-status").textContent="DÉTECTION ACTIVE";$("#camera-feedback").textContent="Recherche du corps… place-toi face à la caméra, les deux bras visibles.";reset();loop()}catch(e){$("#camera-feedback").textContent=e.message||"Impossible de démarrer la caméra.";$("#start-camera").disabled=false;stop()}}
function loop(){if(!stream)return;if(video.readyState>=2&&video.currentTime!==lastVideoTime&&!busy){lastVideoTime=video.currentTime;busy=true;try{const result=landmarker.detectForVideo(video,performance.now());const points=result.landmarks?.[0];drawPose(points);if(points){processPose(points);$("#camera-feedback").textContent="Analyse frontale active : les deux coudes doivent fléchir puis se tendre."}else{$("#rep-state").textContent="Aucun corps détecté";$("#posture-state").textContent="—"}}catch(e){$("#camera-feedback").textContent="Erreur de détection : "+e.message}finally{busy=false;frames++;const now=performance.now();if(now-fpsAt>=1000){fps=Math.round(frames*1000/(now-fpsAt));$("#fps-status").textContent=fps+" FPS";frames=0;fpsAt=now}}}raf=requestAnimationFrame(loop)}
function stop(){cancelAnimationFrame(raf);if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;ctx.clearRect(0,0,canvas.width,canvas.height);$("#camera-placeholder").hidden=false;$("#vision-status").textContent="CAMÉRA ARRÊTÉE";$("#start-camera").disabled=false;$("#stop-camera").disabled=true;$("#rep-state").textContent="Caméra arrêtée"}
$("#start-camera").addEventListener("click",start);$("#stop-camera").addEventListener("click",stop);$("#reset-count").addEventListener("click",reset);window.addEventListener("pagehide",stop);