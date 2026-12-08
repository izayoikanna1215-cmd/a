const socket = io();
const $ = id => document.getElementById(id);
let currentRoom = null, me = null, isHost = false, isReady = false;
function show(id){["home","lobby","game"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
function name(){return $("playerName").value.trim() || "プレイヤー";}
function error(id,msg=""){$(id).textContent=msg;}
function enterLobby(room){
  currentRoom=room; me=room.players.find(p=>p.id===socket.id); isHost=!!me?.isHost; isReady=!!me?.ready;
  $("codeDisplay").textContent=room.code; $("modeSelect").value=room.mode;
  $("modeSelect").disabled=!isHost; $("startBtn").classList.toggle("hidden",!isHost);
  $("readyBtn").classList.toggle("hidden",isHost);
  renderRoom(room); show("lobby");
}
function renderRoom(room){
  currentRoom=room; me=room.players.find(p=>p.id===socket.id); isHost=!!me?.isHost; isReady=!!me?.ready;
  $("playerCount").textContent=`${room.players.length} / 9`;
  $("modeSelect").value=room.mode; $("modeSelect").disabled=!isHost;
  $("startBtn").classList.toggle("hidden",!isHost);
  $("readyBtn").classList.toggle("hidden",isHost);
  $("readyBtn").textContent=isReady?"準備を取り消す":"準備完了にする";
  $("players").innerHTML=room.players.map((p,i)=>`<div class="player"><div class="avatar">${["✦","♜","♢","☽","♧","✧","♛","⚜","❖"][i]}</div><div class="pname">${escapeHtml(p.name)}${p.isHost?' <span class="tag">HOST</span>':''}</div><div class="tag ${p.ready?'ready':''}">${p.ready?'READY':'WAIT'}</div>${room.mode==='team'?`<button class="textbtn teambtn" data-id="${p.id}" ${p.id!==socket.id?'disabled':''}>${p.team}</button>`:''}</div>`).join("");
  document.querySelectorAll(".teambtn").forEach(b=>b.addEventListener("click",()=>socket.emit("player:team",me.team==="A"?"B":"A")));
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("createBtn").onclick=()=>socket.emit("room:create",{name:name(),mode:"free"},res=>{if(res.ok)enterLobby(res.room);});
$("joinBtn").onclick=()=>{error("homeError");socket.emit("room:join",{name:name(),code:$("roomCode").value},res=>{if(res.ok)enterLobby(res.room);else error("homeError",res.error);});};
$("roomCode").addEventListener("input",e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""));
$("readyBtn").onclick=()=>socket.emit("player:ready",!isReady);
$("modeSelect").onchange=()=>socket.emit("room:mode",$("modeSelect").value);
$("startBtn").onclick=()=>{error("lobbyError");socket.emit("game:start",res=>{if(!res.ok)error("lobbyError",res.error);});};
$("leaveBtn").onclick=()=>{location.reload();};
$("copyBtn").onclick=async()=>{try{await navigator.clipboard.writeText(currentRoom.code);$("copyBtn").textContent="コピー済み";setTimeout(()=>$("copyBtn").textContent="コピー",1300);}catch{error("lobbyError","合言葉："+currentRoom.code);}};
$("backLobby").onclick=()=>show("lobby");
socket.on("room:update",room=>{if(currentRoom?.code===room.code)renderRoom(room);});
socket.on("game:started",data=>{$("gameMessage").textContent=data.message;show("game");});
socket.on("connect_error",()=>error("homeError","サーバーに接続できません。ページを再読み込みしてね。"));
