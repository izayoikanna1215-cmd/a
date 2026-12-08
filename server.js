const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
app.use(express.static("public"));

const rooms = new Map();
const MAX_PLAYERS = 9;

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from({length: 5}, () => chars[crypto.randomInt(chars.length)]).join("");
  } while (rooms.has(code));
  return code;
}
function publicRoom(room) {
  return {
    code: room.code,
    mode: room.mode,
    started: room.started,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, ready: p.ready, team: p.team,
      isHost: p.id === room.host
    }))
  };
}
function emitRoom(room) {
  io.to(room.code).emit("room:update", publicRoom(room));
}
function leaveRoom(socket) {
  const code = socket.data.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  socket.leave(code);
  socket.data.roomCode = null;
  if (!room) return;
  room.players.delete(socket.id);
  if (room.players.size === 0) {
    rooms.delete(code);
    return;
  }
  if (room.host === socket.id) room.host = room.players.keys().next().value;
  emitRoom(room);
}
io.on("connection", socket => {
  socket.on("room:create", ({name, mode}, cb) => {
    const cleanName = String(name || "プレイヤー").trim().slice(0, 12) || "プレイヤー";
    const code = makeCode();
    const room = {
      code, mode: mode === "team" ? "team" : "free",
      host: socket.id, started: false, players: new Map()
    };
    room.players.set(socket.id, {id: socket.id, name: cleanName, ready: true, team: "A"});
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    cb?.({ok: true, room: publicRoom(room)});
  });

  socket.on("room:join", ({code, name}, cb) => {
    const roomCode = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    const room = rooms.get(roomCode);
    if (!room) return cb?.({ok:false, error:"部屋が見つかりません。合言葉を確認してね。"});
    if (room.started) return cb?.({ok:false, error:"この部屋では対戦が始まっています。"});
    if (room.players.size >= MAX_PLAYERS) return cb?.({ok:false, error:"この部屋は満員です（最大9人）。"});
    leaveRoom(socket);
    const cleanName = String(name || "プレイヤー").trim().slice(0, 12) || "プレイヤー";
    const team = room.players.size % 2 === 0 ? "A" : "B";
    room.players.set(socket.id, {id:socket.id, name:cleanName, ready:false, team});
    socket.join(roomCode);
    socket.data.roomCode = roomCode;
    emitRoom(room);
    cb?.({ok:true, room:publicRoom(room)});
  });

  socket.on("player:ready", ready => {
    const room = rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.id);
    if (!player || room.started) return;
    player.ready = !!ready;
    emitRoom(room);
  });

  socket.on("player:team", team => {
    const room = rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.id);
    if (!player || room.started || room.mode !== "team") return;
    player.team = team === "B" ? "B" : "A";
    emitRoom(room);
  });

  socket.on("room:mode", mode => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.host !== socket.id || room.started) return;
    room.mode = mode === "team" ? "team" : "free";
    emitRoom(room);
  });

  socket.on("game:start", cb => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.host !== socket.id) return cb?.({ok:false, error:"部屋主だけが開始できます。"});
    if (room.players.size < 2) return cb?.({ok:false, error:"対戦には2人以上必要です。"});
    if ([...room.players.values()].some(p => !p.ready)) return cb?.({ok:false, error:"全員の準備完了を待ってね。"});
    room.started = true;
    emitRoom(room);
    io.to(room.code).emit("game:started", {message:"対戦ロビーの接続テストに成功！"});
    cb?.({ok:true});
  });

  socket.on("disconnect", () => leaveRoom(socket));
});
server.listen(PORT, () => console.log(`Godfield Friends running at http://localhost:${PORT}`));
