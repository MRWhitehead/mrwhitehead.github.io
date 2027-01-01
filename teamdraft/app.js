"use strict";

// The scheduled job saves results to the repo, which doesn't republish the site,
// so the page reads the newest file from GitHub and falls back to its own copy.
const LATEST_RESULTS = "https://raw.githubusercontent.com/MRWhitehead/mrwhitehead.github.io/main/teamdraft/results.json";
const GAMES_IN_SEASON = 82;

// ---------- Scoring (the same sums as _teamdraft/update_results.py) ----------

function parseDraft(csv) {
  return csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/).slice(1).map((line) => {
    const [pick, team, player, side] = line.split(",").map((cell) => cell.trim());
    return { pick: Number(pick), team, player, side };
  });
}

function score(draft, teams) {
  const picks = draft.map((pick) => {
    const { w, l } = teams[pick.team];
    const points = pick.side === "W" ? w : l;
    return { ...pick, w, l, points, rate: w + l ? points / (w + l) : 0 };
  });
  for (const pick of picks) {
    pick.value = pick.pick - 1 - picks.filter((other) => other.rate > pick.rate).length;
  }
  const names = [...new Set(picks.map((pick) => pick.player))];
  const players = names.map((name) => ({
    name,
    points: picks.filter((pick) => pick.player === name).reduce((sum, pick) => sum + pick.points, 0),
  }));
  players.sort((a, b) => b.points - a.points);
  for (const player of players) {
    player.place = 1 + players.filter((other) => other.points > player.points).length;
    player.behind = players[0].points - player.points;
  }
  return { picks, players };
}

function hottest(picks) {
  return picks.filter((pick) => pick.value > 0)
    .sort((a, b) => b.value - a.value || b.rate - a.rate).slice(0, 3);
}

function messages(picks, players) {
  if (picks.every((pick) => pick.w + pick.l === 0)) return ["Tip off soon"];
  const finished = picks.every((pick) => pick.w + pick.l === GAMES_IN_SEASON);
  const leaders = players.filter((player) => player.place === 1).map((player) => player.name);
  const chasers = players.filter((player) => player.place > 1);
  const list = [];
  if (leaders.length === 1) list.push(`${leaders[0]} ${finished ? "wins!" : "leads"}`);
  else list.push("Tied up", leaders.join(" + "));
  for (const player of chasers) list.push(`${player.name} ${player.behind} back`);
  const [best] = hottest(picks);
  if (best) list.push(`${best.team} on fire`);
  return list;
}

// ---------- Pixel art ----------

const INK = "#140c1c";

// Hair, jersey and number. Every player in draft.csv needs an entry here.
// "colour" is used on both scoreboards.
const LOOKS = {
  Jono: { colour: "#4aa8ff", jersey: ["#1d6fd0", "#124a94"], trim: "#ff8a1f", number: "2", hair: "shortCurls", hairColours: ["#6e4223", "#96602f", "#432613"] },
  Liam: { colour: "#35d469", jersey: ["#0f8a45", "#09602f"], trim: "#ffffff", number: "33", hair: "floppy", hairColours: ["#211d29", "#4b4760", "#0c0a11"] },
  Mike: { colour: "#ff9a2e", jersey: ["#5a2ca0", "#3b1a72"], trim: "#ff8a1f", number: "12", hair: "bigCurls", hairColours: ["#b88d4a", "#e0bd78", "#7f5a2a"] },
};
const SKIN = { s: "#f0b78e", h: "#ffd6b3", d: "#cf8c63", e: "#a5643f" };

// Faces look slightly to the right. s, h, d and e are skin from light to dark,
// B is eyebrow, W and K are eyes, T is teeth, R is lip, H, L and D are hair.
const FACE = [
  "....ssssssshhhhss...",
  "...dsssssshhhhhhss..",
  "...dsssssshhhhhhss..",
  "...dssssssshhhhsss..",
  "..ddsBBBBBssBBBBBs..",
  ".sddssssssssssssss..",
  "sdsdssWWKWssWWKWss..",
  "sedsssdWKdhhdWKdss..",
  "sdsdssssssshhdssss..",
  ".sddssshssshhhdsss..",
  "..ddsshhsssehedsss..",
  "...ddsssseeessedss..",
  "...ddsssRTTTTTRss...",
  "....ddsssRTTTRsss...",
  "....eddssssssssd....",
  ".....eddsshhssd.....",
  "......eeddddde......",
];
const HAIR = {
  shortCurls: [
    "......LH..LLH.......",
    "....HLHHDLHHHDLH....",
    "..LHDHLHHDHLHHDHHL..",
    "..HHLHHDLHHDLHHDHD..",
    ".LHDHHLHHDLHHDLHHDH.",
    ".HHLHDHHLHHDHLHHDHD.",
    "..DHHDLHDHHLDHHDHD..",
    ".LHDHHD.HD..HD.DHH..",
    ".HHD..............H.",
    "..HD................",
    "..DH................",
  ],
  floppy: [
    ".......HHLLHH.......",
    "..H..HHLLHHLLHHH....",
    "...HHHLLHHLLHHHHH.H.",
    "..HHLHHHHLLHHLLHHH..",
    ".HHLLHHHLLHHLLHHHHH.",
    ".HLLHHHLHHHLHHHHLHH.",
    "HHLHHHHHHDHHHDHHHLH.",
    ".HHHHDHHHDHH.DHHHHH.",
    "HHHHD.HHD.HHD.HHDHH.",
    ".HHD..HD...HD..HD.H.",
    "HHHD..H.....H...H...",
    ".HHD................",
    "HHD.................",
    ".HD.................",
    "..H.................",
  ],
  bigCurls: [
    "....LLH..LLH..LLH...",
    "..LLHHDLLHHDLLHHDH..",
    ".LHHDLHHHDLHHHDLHHD.",
    ".HHDLLHHDLLHHDLLHHD.",
    "LHDLHHHDLHHHDLHHHDLH",
    "HHDHHDDLHHDDLHHDDLHH",
    ".DLLHDLLHHDLLHHDLHHD",
    "LLHHDLHHHDLHHHDLHHD.",
    "LHHDDHHDD.HHD.LHDHHH",
    ".DDLLHD....D...D.HHD",
    "LLHHDD............D.",
    "HHHDD...............",
    ".DDLH...............",
    ".LHHD...............",
    "..DD................",
  ],
};
const DIGITS = { 1: ["XX.", ".X.", ".X.", ".X.", "XXX"], 2: ["XXX", "..X", "XXX", "X..", "XXX"], 3: ["XXX", "..X", ".XX", "..X", "XXX"] };

// Joints for each pose: shoulder, elbow, hand and hip, knee, foot. "back" is the far side.
const POSES = {
  stand: { backArm: [15, 30, 11, 36, 14, 42], arm: [29, 30, 33, 36, 35, 41], backLeg: [19, 45, 17, 53, 15, 60], leg: [25, 45, 27, 53, 27, 60] },
  runA: { backArm: [15, 30, 10, 35, 13, 41], arm: [29, 30, 33, 36, 38, 39], backLeg: [19, 45, 14, 51, 6, 53], leg: [25, 45, 31, 51, 31, 60] },
  runB: { backArm: [15, 30, 10, 34, 9, 41], arm: [29, 30, 33, 36, 38, 41], backLeg: [19, 45, 20, 53, 17, 60], leg: [25, 45, 26, 52, 20, 57] },
  dunk: { backArm: [15, 30, 9, 33, 5, 28], arm: [29, 30, 35, 23, 37, 10], backLeg: [19, 45, 13, 49, 6, 53], leg: [25, 45, 32, 48, 28, 55] },
};
const SPRITE = { width: 46, height: 66 };

function drawPixels(ctx, rows, x, y, colours, scale = 1) {
  rows.forEach((row, dy) => [...row].forEach((letter, dx) => {
    if (!colours[letter]) return;
    ctx.fillStyle = colours[letter];
    ctx.fillRect(x + dx * scale, y + dy * scale, scale, scale);
  }));
}

function drawLimb(ctx, x1, y1, x2, y2, width, colour) {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
  ctx.fillStyle = colour;
  for (let i = 0; i <= steps; i++) {
    ctx.fillRect(Math.round(x1 + ((x2 - x1) * i) / steps - width / 2), Math.round(y1 + ((y2 - y1) * i) / steps - 1), width, 3);
  }
}

function drawArm(ctx, [x1, y1, x2, y2, x3, y3], back) {
  const [light, dark] = back ? [SKIN.d, SKIN.e] : [SKIN.s, SKIN.d];
  drawLimb(ctx, x1, y1, x2, y2, 5, dark);
  drawLimb(ctx, x1 + 0.5, y1, x2 + 0.5, y2, 3, light);
  drawLimb(ctx, x2, y2, x3, y3, 4, dark);
  drawLimb(ctx, x2 + 0.5, y2, x3 + 0.5, y3, 2, light);
  ctx.fillStyle = light;
  ctx.fillRect(x3 - 2, y3 - 2, 4, 4);
}

function drawLeg(ctx, [x1, y1, x2, y2, x3, y3], look, back) {
  const [light, dark] = back ? [SKIN.d, SKIN.e] : [SKIN.s, SKIN.d];
  drawLimb(ctx, x2, y2, x3, y3, 4, dark);
  drawLimb(ctx, x2 + 0.5, y2, x3 + 0.5, y3, 2, light);
  // Shorts reach most of the way to the knee
  const hem = [x1 + (x2 - x1) * 0.75, y1 + (y2 - y1) * 0.75];
  drawLimb(ctx, x1, y1, x2, y2, 5, dark);
  drawLimb(ctx, x1, y1, ...hem, 8, look.jersey[back ? 1 : 0]);
  ctx.fillStyle = look.trim;
  ctx.fillRect(Math.round(hem[0]) - 4, Math.round(hem[1]) + 1, 8, 1);
  // Sock and high-top
  ctx.fillStyle = "#fff";
  ctx.fillRect(x3 - 2, y3 - 3, 4, 3);
  ctx.fillRect(x3 - 2, y3, 7, 3);
  ctx.fillStyle = look.jersey[0];
  ctx.fillRect(x3 - 2, y3, 3, 2);
  ctx.fillStyle = "#9a9ab0";
  ctx.fillRect(x3 - 2, y3 + 3, 7, 1);
}

function drawTorso(ctx, look) {
  const box = (colour, x, y, w, h) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };
  box(SKIN.d, 18, 26, 8, 4); // Neck
  box(SKIN.s, 14, 28, 17, 4); // Shoulders
  box(look.jersey[0], 16, 28, 13, 18);
  box(look.jersey[1], 16, 30, 2, 16);
  box(look.jersey[0], 15, 33, 15, 7);
  box(look.jersey[1], 15, 33, 2, 7);
  box(look.trim, 19, 28, 8, 2); // Collar
  box(SKIN.d, 20, 27, 6, 2);
  box(look.trim, 16, 28, 1, 5); // Armholes
  box(look.trim, 28, 28, 1, 5);
  box(look.trim, 16, 44, 13, 1); // Waistband
  const width = look.number.length * 4 - 1;
  [...look.number].forEach((digit, i) => {
    drawPixels(ctx, DIGITS[digit], 23 - Math.floor(width / 2) + i * 4, 34, { X: "#fff" });
  });
}

function drawHead(ctx, look) {
  const [H, L, D] = look.hairColours;
  const colours = { ...SKIN, B: D, W: "#fff", K: "#23344f", T: "#fff", R: "#b3574a", H, L, D };
  drawPixels(ctx, FACE, 13, 10, colours);
  drawPixels(ctx, HAIR[look.hair], 13, 4, colours);
}

// Each pose is drawn once per player, with a dark outline, then reused.
const sprites = new Map();
function playerSprite(look, pose) {
  const key = look.number + pose;
  if (!sprites.has(key)) {
    const plain = makeCanvas(SPRITE.width, SPRITE.height);
    const ctx = plain.getContext("2d");
    const joints = POSES[pose];
    drawArm(ctx, joints.backArm, true);
    drawLeg(ctx, joints.backLeg, look, true);
    drawLeg(ctx, joints.leg, look, false);
    drawTorso(ctx, look);
    drawArm(ctx, joints.arm, false);
    drawHead(ctx, look);

    const outline = makeCanvas(SPRITE.width, SPRITE.height);
    const edge = outline.getContext("2d");
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) edge.drawImage(plain, x, y);
    edge.globalCompositeOperation = "source-in";
    edge.fillStyle = INK;
    edge.fillRect(0, 0, SPRITE.width, SPRITE.height);
    edge.globalCompositeOperation = "source-over";
    edge.drawImage(plain, 0, 0);
    sprites.set(key, outline);
  }
  return sprites.get(key);
}

const BALL = [
  "..OOXOO..",
  ".OYOXOOO.",
  "OYOOXOOOO",
  "XOOOXOOOX",
  "OXXXXXXXO",
  "XOOOXOOOX",
  "OOOOXOOOO",
  ".OOOXOOO.",
  "..OOXOO..",
];
function drawBall(ctx, x, y) {
  drawPixels(ctx, BALL, x, y, { O: "#ee7a1c", Y: "#ffb765", X: "#7a3208" });
}

const FLAME = [
  ["...R....", "...RR...", ".R.RR...", ".RROR.R.", ".ROORRR.", "RROYOOR.", "ROYYYORR", "ROYWYYOR", ".ROYYOR.", "..RRRR.."],
  ["....R...", "..R.R...", "..RRR.R.", ".RRORRR.", ".ROOOR..", ".ROYOORR", "RROYYYOR", "ROYYWYOR", ".ROYYOR.", "..RRRR.."],
];
function drawFlame(ctx, x, y, frame, scale = 1) {
  drawPixels(ctx, FLAME[frame], x, y, { R: "#e0222b", O: "#ff8a00", Y: "#ffd800", W: "#fff" }, scale);
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// ---------- The court: the leader dunks while the others watch ----------

const RIM = { x: 322, y: 58 };
const GROUND = 74; // Top of a sprite whose feet are on the floor

function drawArena() {
  const canvas = makeCanvas(384, 144);
  const ctx = canvas.getContext("2d");
  const box = (colour, x, y, w, h) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };
  box("#0d0a2b", 0, 0, 384, 144);
  // Crowd
  const shirts = ["#5b2a86", "#2b4a9c", "#8a2346", "#3c3c74", "#1f6b62"];
  const faces = ["#d9a07a", "#8a5a3a", "#e6b592", "#6e432a"];
  for (let row = 0; row < 6; row++) {
    for (let i = -1; i < 36; i++) {
      const x = i * 11 + (row % 2) * 5;
      const y = 6 + row * 13;
      const pick = i * 7 + row * 13 + 20;
      box(shirts[pick % 5], x, y + 7, 10, 9);
      box(faces[pick % 4], x + 3, y + 1, 5, 6);
      box("#2b1a14", x + 3, y, 5, 2);
    }
  }
  box("rgb(13 10 43 / .5)", 0, 0, 384, 86); // Dim the crowd so the players stand out
  // Courtside boards
  box("#e0222b", 0, 84, 384, 14);
  box("#ffd800", 0, 84, 384, 1);
  for (let x = 6; x < 384; x += 24) box("#ffd800", x, 90, 12, 3);
  // Floor
  box("#c97a34", 0, 98, 384, 46);
  for (let y = 98, n = 0; y < 144; y += 7, n++) {
    box("#a85f24", 0, y + 6, 384, 1);
    for (let x = (n % 2) * 18; x < 384; x += 36) box("#a85f24", x, y, 1, 7);
  }
  box("#fff", 0, 140, 384, 1);
  box("#2340c8", 264, 111, 120, 29);
  box("#fff", 264, 111, 120, 1);
  box("#fff", 264, 111, 1, 29);
  // Hoop
  box("#55608f", 362, 46, 6, 90);
  box("#7c88bb", 362, 46, 2, 90);
  box("#55608f", 348, 52, 16, 4);
  box("#fff", 344, 20, 4, 46);
  box("#e0222b", 344, 38, 4, 16);
  box("#ff5a1f", RIM.x, RIM.y, 22, 3);
  return canvas;
}

function drawNet(ctx, swish) {
  ctx.fillStyle = "#fff";
  for (let y = 0; y < 14; y++) {
    const inset = Math.floor(y / 4) + 1;
    for (let x = inset; x < 21 - inset; x++) {
      if ((x + y) % 5 === 0 || (x - y + 40) % 5 === 0) ctx.fillRect(RIM.x + x + (swish && y > 5 ? 2 : 0), RIM.y + 3 + y, 1, 1);
    }
  }
}

function drawCourt(ctx, arena, looks, frame) {
  const run = 34, jump = 22, hang = 8, loop = 92;
  const t = frame % loop;
  ctx.drawImage(arena, 0, 0);
  const drawPlayer = (look, pose, x, y) => ctx.drawImage(playerSprite(look, pose), x, y);

  looks.slice(1).forEach((look, i) => {
    const hop = t > run + jump && Math.floor(t / 4 + i) % 2 ? 3 : 0;
    drawPlayer(look, "stand", 84 + i * 54, GROUND - 4 - hop);
  });

  let x, y = GROUND, pose, ball;
  if (t < run) {
    x = -46 + t * 6;
    pose = Math.floor(t / 3) % 2 ? "runA" : "runB";
    ball = [x + 36, y + 38 + [0, 7, 14, 7][Math.floor(t / 2) % 4]];
  } else if (t < run + jump + hang) {
    const p = Math.min((t - run) / jump, 1);
    x = Math.round(158 + p * 128);
    y = Math.round(GROUND - Math.sin(p * Math.PI * 0.62) * 38);
    pose = "dunk";
    ball = [x + 33, y];
  } else {
    const fall = t - run - jump - hang;
    x = 286;
    y = Math.min(Math.round(GROUND - 35 + fall * fall * 0.8), GROUND);
    pose = y < GROUND ? "dunk" : "stand";
    const drop = RIM.y + 5 + fall * 5;
    ball = [RIM.x + 7, drop < 127 ? drop : 127 - Math.round(Math.abs(Math.sin((fall - 13) / 5)) * 16)];
  }
  const swish = t >= run + jump + hang && t < run + jump + hang + 8;
  const airborne = pose === "dunk" && !swish;
  drawNet(ctx, swish);
  drawPlayer(looks[0], pose, x, y);
  if (airborne) drawFlame(ctx, ball[0] - 4, ball[1] - 11, Math.floor(t / 2) % 2, 2);
  drawBall(ctx, ball[0], ball[1]);
}

// ---------- Page ----------

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function showScores(players) {
  const top = players[0].points;
  const rows = players.map((player) => {
    const row = element("li", "player");
    row.style.setProperty("--colour", LOOKS[player.name].colour);
    const sprite = makeCanvas(40, 40); // Head and shoulders
    sprite.className = "sprite";
    sprite.setAttribute("aria-hidden", "true");
    sprite.getContext("2d").drawImage(playerSprite(LOOKS[player.name], "stand"), -3, -3);
    const bar = element("span", "bar");
    bar.setAttribute("aria-hidden", "true");
    const fill = element("i");
    fill.style.width = `${top ? (player.points / top) * 100 : 0}%`;
    bar.append(fill);
    const gap = player.behind ? `${player.behind} back` : top ? "Leader" : "";
    row.append(element("span", "place", player.place), sprite, element("span", "name", player.name), bar,
      element("span", "points", player.points), element("span", "gap", gap));
    return row;
  });
  document.getElementById("scores").replaceChildren(...rows);
}

function showDraft(picks) {
  const hot = new Set(hottest(picks));
  const rows = picks.map((pick) => {
    const row = element("tr");
    const who = element("td", "who", pick.player);
    who.style.setProperty("--colour", LOOKS[pick.player].colour);
    const side = element("td");
    side.append(element("span", `side side-${pick.side}`, pick.side));
    const played = pick.w + pick.l > 0;
    const sign = pick.value > 0 ? "plus" : pick.value < 0 ? "minus" : "";
    const value = element("td", played ? sign : "", played ? (pick.value > 0 ? "+" : "") + pick.value : "-");
    if (played && hot.has(pick)) {
      const flame = element("span", "flame");
      flame.setAttribute("role", "img");
      flame.setAttribute("aria-label", "Top three value");
      value.append(flame);
    }
    row.append(element("td", "", pick.pick), who, element("td", "key", pick.team), side,
      element("td", "record", `${pick.w}-${pick.l}`), element("td", "key", pick.points), value);
    return row;
  });
  document.getElementById("draft").replaceChildren(...rows);
}

let bannerTimer, courtTimer;

function show(draft, results) {
  const { picks, players } = score(draft, results.teams);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.getElementById("season").textContent = `${results.season} season`;
  const when = new Date(results.updated).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" });
  document.getElementById("updated").textContent = `Results last changed ${when}`;
  showScores(players);
  showDraft(picks);

  // Restarting the flash with each message keeps every message fully visible first.
  const list = messages(picks, players);
  const banner = document.getElementById("banner");
  let shown = 0;
  const next = () => banner.replaceChildren(element("span", "", list[shown++ % list.length]));
  clearInterval(bannerTimer);
  next();
  if (!still && list.length > 1) bannerTimer = setInterval(next, 3600);

  const ctx = document.getElementById("court").getContext("2d");
  const arena = drawArena();
  const order = players.map((player) => LOOKS[player.name]);
  let frame = 52;
  clearInterval(courtTimer);
  drawCourt(ctx, arena, order, frame);
  if (!still) courtTimer = setInterval(() => drawCourt(ctx, arena, order, ++frame), 70);
}

async function load(url, read) {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response[read]();
}

async function start() {
  const flames = makeCanvas(16, 10);
  drawFlame(flames.getContext("2d"), 0, 0, 0);
  drawFlame(flames.getContext("2d"), 8, 0, 1);
  document.documentElement.style.setProperty("--flame", `url(${flames.toDataURL()})`);

  try {
    const [draft, saved] = await Promise.all([load("draft.csv", "text").then(parseDraft), load("results.json", "json")]);
    show(draft, saved);
    const latest = await load(LATEST_RESULTS, "json").catch(() => saved);
    if (latest.season === saved.season && latest.updated > saved.updated) show(draft, latest);
  } catch (error) {
    console.error(error);
    document.getElementById("banner").replaceChildren(element("span", "", "Scores unavailable"));
  }
}

if (typeof module !== "undefined") module.exports = { parseDraft, score, messages };
else start();
