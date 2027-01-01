"use strict";

// The scheduled job saves results to the repo, which doesn't republish the site,
// so the page reads the newest file from GitHub and falls back to its own copy.
const LATEST_RESULTS = "https://raw.githubusercontent.com/MRWhitehead/mrwhitehead.github.io/main/teamdraft/results.json";
const GAMES_IN_SEASON = 82;
const COLOURS = ["#ff4b40", "#2fa8ff", "#3ddc4b"];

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

const INK = "#120a1e";
const SKIN = "#d9965b";
const SHADE = "#a9683a";

// One big head, three hair styles. Letters are colours: see drawHead.
const FACE = [
  ".HSSSSSSSSS.",
  ".HSSKWSSKWS.",
  "DDSSKWSSKWS.",
  ".DSSSSSSDSS.",
  ".DSSSSSDDSS.",
  "..SSWWWWWS..",
  "..DSSSSSS...",
  "....DDD.....",
];
const HAIR = [
  ["............", "...HHHHHH...", ".HHHHHHHHHH.", ".TTTTTTTTTT."], // headband
  ["..HHHHHHHHH.", "..HHHHHHHHH.", "..HHHHHHHHH.", ".HHHHHHHHHH."], // flat top
  ["...H.HH.H...", "..HHHHHHHH..", ".HHHHHHHHHH.", ".HHHHHSHSHS."], // spikes
];
const HAIR_COLOURS = ["#2b1a10", "#4a2c14", "#6b4420"];

function drawHead(ctx, x, y, look) {
  const colours = { H: HAIR_COLOURS[look.style], S: SKIN, D: SHADE, K: INK, W: "#fff", T: look.colour };
  [...HAIR[look.style], ...FACE].forEach((row, dy) => {
    [...row].forEach((letter, dx) => {
      if (letter === ".") return;
      ctx.fillStyle = colours[letter];
      ctx.fillRect(x + dx, y + dy, 1, 1);
    });
  });
}

// Draws a 20 x 30 player. Pose is "stand", "runA", "runB" or "dunk".
function drawPlayer(ctx, x, y, look, pose) {
  const box = (colour, dx, dy, w, h) => { ctx.fillStyle = colour; ctx.fillRect(x + dx, y + dy, w, h); };
  const shoe = (dx, dy) => { box("#fff", dx, dy, 4, 1); box(INK, dx, dy + 1, 4, 1); };
  if (pose === "dunk") {
    box(SKIN, 13, 1, 2, 13);
    box(SKIN, 3, 14, 2, 4);
  } else {
    box(SHADE, 4, 14, 2, 6);
    box(SKIN, 13, 15, 4, 2);
    box(SKIN, 16, 16, 2, 2);
  }
  box(look.colour, 5, 12, 9, 8);
  box("#fff", 8, 14, 1, 4);
  box("#fff", 10, 14, 1, 4);
  box("#fff", 5, 19, 9, 1);
  box(look.colour, 5, 20, 9, 3);
  if (pose === "runA") {
    box(SKIN, 3, 22, 3, 3); box(SKIN, 1, 24, 3, 2); shoe(0, 26);
    box(SKIN, 12, 23, 3, 3); box(SKIN, 13, 25, 2, 3); shoe(13, 28);
  } else if (pose === "dunk") {
    box(SKIN, 4, 23, 3, 2); box(SKIN, 1, 24, 3, 2); shoe(0, 26);
    box(SKIN, 12, 22, 4, 2); box(SKIN, 14, 23, 2, 3); shoe(14, 26);
  } else {
    const spread = pose === "stand" ? 2 : 0;
    box(SKIN, 7 - spread, 23, 2, 5); shoe(7 - spread, 28);
    box(SKIN, 10 + spread / 2, 23, 2, 5); shoe(10 + spread / 2, 28);
  }
  drawHead(ctx, x + 3, y, look);
}

function drawBall(ctx, x, y) {
  ctx.fillStyle = "#ff8a00";
  ctx.fillRect(x + 1, y, 4, 6);
  ctx.fillRect(x, y + 1, 6, 4);
  ctx.fillStyle = "#8a3c00";
  ctx.fillRect(x, y + 3, 6, 1);
  ctx.fillRect(x + 3, y, 1, 6);
}

const FLAME = [
  ["...R....", "...RR...", ".R.RR...", ".RROR.R.", ".ROORRR.", "RROYOOR.", "ROYYYORR", "ROYWYYOR", ".ROYYOR.", "..RRRR.."],
  ["....R...", "..R.R...", "..RRR.R.", ".RRORRR.", ".ROOOR..", ".ROYOORR", "RROYYYOR", "ROYYWYOR", ".ROYYOR.", "..RRRR.."],
];

function drawFlame(ctx, x, y, frame) {
  const colours = { R: "#e0222b", O: "#ff8a00", Y: "#ffd800", W: "#fff" };
  FLAME[frame].forEach((row, dy) => {
    [...row].forEach((letter, dx) => {
      if (letter === ".") return;
      ctx.fillStyle = colours[letter];
      ctx.fillRect(x + dx, y + dy, 1, 1);
    });
  });
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// ---------- The court: the leader dunks while the others watch ----------

const FLOOR = 88;
const RIM = { x: 214, y: 38 };

function drawArena() {
  const canvas = makeCanvas(256, 96);
  const ctx = canvas.getContext("2d");
  const box = (colour, x, y, w, h) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };
  box("#0d0a2b", 0, 0, 256, 96);
  // Crowd
  const shirts = ["#5b2a86", "#2b4a9c", "#8a2346", "#3c3c74", "#1f6b62"];
  for (let row = 0; row < 5; row++) {
    for (let i = -1; i < 33; i++) {
      const x = i * 8 + (row % 2) * 4;
      const pick = (i * 7 + row * 13 + 20) % 5;
      box(shirts[pick], x, 11 + row * 10, 7, 7);
      box(pick % 2 ? "#a9683a" : "#7d4b2c", x + 2, 6 + row * 10, 4, 5);
    }
  }
  box("rgb(13 10 43 / .45)", 0, 0, 256, 56); // Dim the crowd so the players stand out
  // Courtside boards
  box("#e0222b", 0, 56, 256, 9);
  box("#ffd800", 0, 56, 256, 1);
  for (let x = 4; x < 256; x += 16) box("#ffd800", x, 60, 8, 2);
  // Floor
  box("#c97a34", 0, 65, 256, 31);
  for (let y = 69; y < 96; y += 5) box("#a85f24", 0, y, 256, 1);
  for (let y = 65, n = 0; y < 96; y += 5, n++) for (let x = (n % 2) * 12; x < 256; x += 24) box("#a85f24", x, y, 1, 5);
  box("#fff", 0, 92, 256, 1);
  box("#2340c8", 176, 74, 80, 18);
  box("#fff", 176, 74, 80, 1);
  box("#fff", 176, 74, 1, 18);
  // Hoop
  box("#55608f", 240, 30, 4, 60);
  box("#55608f", 232, 34, 10, 3);
  box("#fff", 229, 14, 3, 30);
  box("#e0222b", 229, 26, 3, 10);
  box("#ff5a1f", RIM.x, RIM.y, 15, 2);
  return canvas;
}

function drawNet(ctx, swish) {
  ctx.fillStyle = "#fff";
  for (let y = 0; y < 9; y++) {
    const inset = Math.floor(y / 3) + 1;
    for (let x = inset; x < 14 - inset; x++) {
      if ((x + y) % 4 === 0 || (x - y + 40) % 4 === 0) ctx.fillRect(RIM.x + x + (swish && y > 3 ? 1 : 0), RIM.y + 2 + y, 1, 1);
    }
  }
}

function drawCourt(ctx, arena, looks, frame) {
  const run = 34, jump = 22, hang = 8, loop = 92;
  const t = frame % loop;
  const ground = FLOOR - 30;
  ctx.drawImage(arena, 0, 0);

  looks.slice(1).forEach((look, i) => {
    const hop = t > run + jump && Math.floor(t / 4 + i) % 2 ? 2 : 0;
    drawPlayer(ctx, 62 + i * 34, ground + 2 - hop, look, "stand");
  });

  let x, y = ground + 4, pose, ball;
  if (t < run) {
    x = -20 + t * 4;
    pose = Math.floor(t / 3) % 2 ? "runA" : "runB";
    ball = [x + 18, y + 16 + [0, 4, 8, 4][Math.floor(t / 2) % 4]];
  } else if (t < run + jump + hang) {
    const p = Math.min((t - run) / jump, 1);
    x = Math.round(116 + p * 86);
    y = Math.round(ground + 4 - Math.sin(p * Math.PI * 0.62) * 34);
    pose = "dunk";
    ball = [x + 11, y - 5];
  } else {
    const fall = t - run - jump - hang;
    x = 202;
    y = Math.min(Math.round(ground - 28 + fall * fall * 0.6), ground + 4);
    pose = y < ground + 4 ? "dunk" : "stand";
    const drop = RIM.y + 4 + fall * 3;
    ball = [RIM.x + 4, drop < 84 ? drop : 84 - Math.round(Math.abs(Math.sin((fall - 14) / 5)) * 12)];
  }
  const airborne = t >= run && t < run + jump + hang;
  drawNet(ctx, t >= run + jump + hang && t < run + jump + hang + 8);
  drawPlayer(ctx, x, y, looks[0], pose);
  if (airborne) drawFlame(ctx, ball[0] - 1, ball[1] - 6, Math.floor(t / 2) % 2);
  drawBall(ctx, ball[0], ball[1]);
}

// ---------- Page ----------

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function showScores(players, looks) {
  const top = players[0].points;
  const rows = players.map((player) => {
    const row = element("li", "player");
    row.style.setProperty("--colour", looks[player.name].colour);
    const sprite = makeCanvas(20, 20);
    sprite.className = "sprite";
    sprite.setAttribute("aria-hidden", "true");
    drawPlayer(sprite.getContext("2d"), 1, 2, looks[player.name], "stand");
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

function showDraft(picks, looks) {
  const hot = new Set(hottest(picks));
  const rows = picks.map((pick) => {
    const row = element("tr");
    const who = element("td", "who", pick.player);
    who.style.setProperty("--colour", looks[pick.player].colour);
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

  // Colours and sprites follow draft order, so they never change with the scores.
  const looks = {};
  [...new Set(draft.map((pick) => pick.player))].forEach((name, i) => {
    looks[name] = { colour: COLOURS[(i + 1) % 3], style: i % 3 };
  });

  document.getElementById("season").textContent = `${results.season} season`;
  const when = new Date(results.updated).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" });
  document.getElementById("updated").textContent = `Results last changed ${when}`;
  showScores(players, looks);
  showDraft(picks, looks);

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
  const order = players.map((player) => looks[player.name]);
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
