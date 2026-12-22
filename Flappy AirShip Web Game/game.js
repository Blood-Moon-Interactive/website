const canvas = document.querySelector("#game");
const context = canvas.getContext("2d", { alpha: false });
const errorPanel = document.querySelector("#load-error");

const imagePaths = {
  sky: "Background/Background-tileable.png",
  distant: "Columns%20Distant/DistantColumns_BG.png",
  cloud0: "Clouds/cloud01.png",
  cloud1: "Clouds/cloud02.png",
  cloud2: "Clouds/cloud03.png",
  cloud3: "Clouds/cloud04.png",
  cloud4: "Clouds/cloud05.png",
  titleLogo: "TitleScreen/TitleLogo.png",
  titleShip: "TitleScreen/TitleScreenShip.png",
  coin: "Coins/GoldCoinSilverStar64.png",
  column0: "Columns/Premade%20Columns/Column_01.png",
  column1: "Columns/Premade%20Columns/Column_02.png",
  column2: "Columns/Premade%20Columns/Column_03.png",
  column3: "Columns/Premade%20Columns/Column_04.png",
  start0: "Player/Start/Player00.png",
  start1: "Player/Start/Player01.png",
  start2: "Player/Start/Player02.png",
  start3: "Player/Start/Player03.png",
  loop0: "Player/Loop/Player04.png",
  loop1: "Player/Loop/Player05.png",
  loop2: "Player/Loop/Player06.png",
  loop3: "Player/Loop/Player07.png",
  loop4: "Player/Loop/Player08.png",
  loop5: "Player/Loop/Player09.png",
  loop6: "Player/Loop/Player10.png",
  loop7: "Player/Loop/Player11.png",
  stop0: "Player/Stop/Player12.png",
  stop1: "Player/Stop/Player13.png",
  stop2: "Player/Stop/Player14.png",
  stop3: "Player/Stop/Player15.png",
  stop4: "Player/Stop/Player16.png",
  font: "Font/Font01.png",
};

const startFrames = ["start0", "start1", "start2", "start3"];
const loopFrames = ["loop0", "loop1", "loop2", "loop3", "loop4", "loop5", "loop6", "loop7"];
const stopFrames = ["stop0", "stop1", "stop2", "stop3", "stop4"];
const cloudNames = ["cloud0", "cloud1", "cloud2", "cloud3", "cloud4"];
const columnNames = ["column0", "column1", "column2", "column3"];
const bestScoreKey = "flappyAirShipBest";

let images = {};
let glyphs = new Map();
let lineHeight = 74;
let width = 0;
let height = 0;
let pixelRatio = 1;
let loadingError = "";
let storageError = false;
let state = "ready";
let score = 0;
let bestScore = 0;
let lastFrameTime = 0;
let elapsed = 0;
let playerY = 0;
let playerVelocity = 0;
let animationTime = 0;
let startAnimationTime = 0;
let obstacles = [];
let clouds = [];

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  width = bounds.width;
  height = bounds.height;
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(width * pixelRatio));
  canvas.height = Math.max(1, Math.round(height * pixelRatio));
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
}

function loadImage(path) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load image: ${path}`));
    image.src = path;
  });
}

function parseBitmapFont(text) {
  const chars = new Map();
  const line = text.match(/^common .*lineHeight=(\d+)/m);
  if (line) lineHeight = Number(line[1]);

  for (const match of text.matchAll(/^char id=(\d+)\s+x=(\d+)\s+y=(\d+)\s+width=(\d+)\s+height=(\d+)\s+xoffset=(-?\d+)\s+yoffset=(-?\d+)\s+xadvance=(-?\d+)/gm)) {
    const [, id, x, y, glyphWidth, glyphHeight, xoffset, yoffset, xadvance] = match;
    chars.set(Number(id), {
      x: Number(x),
      y: Number(y),
      width: Number(glyphWidth),
      height: Number(glyphHeight),
      xoffset: Number(xoffset),
      yoffset: Number(yoffset),
      xadvance: Number(xadvance),
    });
  }

  if (chars.size < 90) {
    throw new Error("The included bitmap font descriptor is incomplete.");
  }
  return chars;
}

async function loadAssets() {
  const entries = await Promise.all(
    Object.entries(imagePaths).map(async ([name, path]) => [name, await loadImage(path)]),
  );
  images = Object.fromEntries(entries);

  const response = await fetch("Font/Font01.fnt");
  if (!response.ok) {
    throw new Error(`Unable to load bitmap font descriptor (HTTP ${response.status}).`);
  }
  glyphs = parseBitmapFont(await response.text());
}

function loadBestScore() {
  try {
    const saved = Number(window.localStorage.getItem(bestScoreKey));
    return Number.isFinite(saved) && saved > 0 ? Math.floor(saved) : 0;
  } catch {
    storageError = true;
    return 0;
  }
}

function saveBestScore() {
  try {
    window.localStorage.setItem(bestScoreKey, String(bestScore));
  } catch {
    storageError = true;
  }
}

function createCloudLayer() {
  clouds = [
    { image: "cloud0", x: 0.08, y: 0.24, size: 0.42, speed: 0.015 },
    { image: "cloud2", x: 0.72, y: 0.34, size: 0.56, speed: 0.021 },
    { image: "cloud4", x: 0.42, y: 0.69, size: 0.36, speed: 0.012 },
    { image: "cloud1", x: 1.1, y: 0.54, size: 0.48, speed: 0.018 },
  ];
}

function newRun() {
  score = 0;
  elapsed = 0;
  animationTime = 0;
  startAnimationTime = 0;
  playerY = height * 0.5;
  playerVelocity = -height * 0.72;
  obstacles = [];
  addObstacle(width + height * 0.42, true);
  state = "playing";
}

function addObstacle(x, openingGate = false) {
  const gap = openingGate ? height * 0.4 : height * Math.max(0.285, 0.355 - score * 0.0015);
  const margin = height * 0.13;
  const minCenter = margin + gap / 2;
  const maxCenter = height - margin - gap / 2;
  const center = openingGate
    ? height * 0.5
    : minCenter + Math.random() * Math.max(1, maxCenter - minCenter);
  const columnWidth = height * 0.17;
  obstacles.push({
    x,
    gapTop: center - gap / 2,
    gapBottom: center + gap / 2,
    width: columnWidth,
    column: columnNames[Math.floor(Math.random() * columnNames.length)],
    passed: false,
    coinY: center + (Math.random() - 0.5) * gap * 0.28,
    coinCollected: false,
    coinPhase: Math.random() * Math.PI * 2,
  });
}

function flap() {
  playerVelocity = -height * 0.72;
  startAnimationTime = 0.45;
}

function handleAction() {
  if (loadingError) return;
  if (state === "ready" || state === "over") {
    newRun();
    return;
  }
  flap();
}

function drawBitmapText(text, centerX, top, size) {
  const scale = size / lineHeight;
  const characters = Array.from(text);
  const totalWidth = characters.reduce((sum, character) => {
    const glyph = glyphs.get(character.codePointAt(0)) || glyphs.get(63);
    return sum + (glyph ? glyph.xadvance * scale : size * 0.35);
  }, 0);
  let cursor = centerX - totalWidth / 2;

  for (const character of characters) {
    const glyph = glyphs.get(character.codePointAt(0)) || glyphs.get(63);
    if (!glyph) continue;
    if (glyph.width > 0 && glyph.height > 0) {
      context.drawImage(
        images.font,
        glyph.x,
        glyph.y,
        glyph.width,
        glyph.height,
        cursor + glyph.xoffset * scale,
        top + glyph.yoffset * scale,
        glyph.width * scale,
        glyph.height * scale,
      );
    }
    cursor += glyph.xadvance * scale;
  }
}

function drawRoundedPanel(x, y, panelWidth, panelHeight, alpha = 0.72) {
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = "#182532";
  context.strokeStyle = "#d5bc83";
  context.lineWidth = Math.max(2, height * 0.004);
  const radius = Math.min(height * 0.025, panelHeight / 4);
  context.beginPath();
  context.roundRect(x, y, panelWidth, panelHeight, radius);
  context.fill();
  context.globalAlpha = 1;
  context.stroke();
  context.restore();
}

function drawClouds(delta = 0) {
  for (const cloud of clouds) {
    const image = images[cloud.image];
    cloud.x -= (cloud.speed * height * delta) / Math.max(1, width);
    if (cloud.x < -0.5) cloud.x = 1.12;
    const cloudWidth = image.width * cloud.size * (height / 768);
    const cloudHeight = image.height * cloud.size * (height / 768);
    context.save();
    context.globalAlpha = 0.36;
    context.drawImage(image, cloud.x * width, cloud.y * height, cloudWidth, cloudHeight);
    context.restore();
  }
}

function drawBackground(delta = 0) {
  context.drawImage(images.sky, 0, 0, width, height);
  context.globalAlpha = 0.76;
  context.drawImage(images.distant, 0, 0, width, height);
  context.globalAlpha = 1;
  drawClouds(delta);
}

function drawColumnRun(image, x, columnWidth, edge, extendsUp) {
  const tileHeight = (columnWidth * image.height) / image.width;
  context.save();
  context.beginPath();
  if (extendsUp) {
    context.rect(x, 0, columnWidth, edge);
  } else {
    context.rect(x, edge, columnWidth, height - edge);
  }
  context.clip();

  if (extendsUp) {
    for (let y = edge - tileHeight; y > -tileHeight; y -= tileHeight) {
      context.drawImage(image, x, y, columnWidth, tileHeight);
    }
  } else {
    for (let y = edge; y < height; y += tileHeight) {
      context.drawImage(image, x, y, columnWidth, tileHeight);
    }
  }
  context.restore();
}

function drawObstacles(now) {
  for (const obstacle of obstacles) {
    const image = images[obstacle.column];
    drawColumnRun(image, obstacle.x, obstacle.width, obstacle.gapTop, true);
    drawColumnRun(image, obstacle.x, obstacle.width, obstacle.gapBottom, false);

    if (!obstacle.coinCollected) {
      const coinSize = height * 0.075;
      const frame = Math.floor(now * 14 + obstacle.coinPhase) % 32;
      const coinX = obstacle.x + obstacle.width * 1.55;
      context.drawImage(
        images.coin,
        frame * 64,
        0,
        64,
        64,
        coinX - coinSize / 2,
        obstacle.coinY - coinSize / 2,
        coinSize,
        coinSize,
      );
    }
  }
}

function currentPlayerFrame() {
  if (startAnimationTime > 0) {
    const index = Math.min(3, Math.floor((0.45 - startAnimationTime) / 0.11));
    return images[startFrames[index]];
  }
  if (state === "over" && playerVelocity > 0) {
    const index = Math.min(stopFrames.length - 1, Math.floor(animationTime / 0.11));
    return images[stopFrames[index]];
  }
  return images[loopFrames[Math.floor(animationTime / 0.09) % loopFrames.length]];
}

function drawPlayer() {
  const size = height * 0.18;
  const tilt = Math.max(-0.2, Math.min(0.55, playerVelocity / height * 0.32));
  context.save();
  context.translate(width * 0.24, playerY);
  context.rotate(tilt);
  context.drawImage(currentPlayerFrame(), -size / 2, -size / 2, size, size);
  context.restore();
}

function drawHud() {
  const top = height * 0.025;
  const size = Math.min(height * 0.055, width < 500 ? width * 0.078 : height * 0.055);
  if (width < 500) {
    drawBitmapText(`SCORE ${score}`, width / 2, top, size);
    drawBitmapText(`BEST ${bestScore}`, width / 2, top + size * 0.9, size * 0.78);
  } else {
    drawBitmapText(`SCORE ${score}`, width * 0.24, top, size);
    drawBitmapText(`BEST ${bestScore}`, width * 0.76, top, size);
  }
}

function drawReadyScreen() {
  const logoWidth = Math.min(width * 0.82, height * 0.98);
  const logoHeight = logoWidth * (images.titleLogo.height / images.titleLogo.width);
  const shipHeight = Math.min(height * 0.49, width * 0.68);
  const shipWidth = shipHeight * (images.titleShip.width / images.titleShip.height);

  context.drawImage(images.titleLogo, (width - logoWidth) / 2, height * 0.035, logoWidth, logoHeight);
  context.drawImage(images.titleShip, (width - shipWidth) / 2, height * 0.31, shipWidth, shipHeight);

  const panelWidth = Math.min(width * 0.86, 540);
  const panelHeight = Math.min(height * 0.14, 108);
  const panelTop = height - panelHeight - height * 0.035;
  drawRoundedPanel((width - panelWidth) / 2, panelTop, panelWidth, panelHeight);
  drawBitmapText(
    "TAP OR PRESS SPACE TO FLY",
    width / 2,
    panelTop + panelHeight * 0.23,
    Math.min(height * 0.05, 32, panelWidth * 0.058),
  );
  drawBitmapText(
    `BEST ${bestScore}`,
    width / 2,
    panelTop + panelHeight * 0.64,
    Math.min(height * 0.035, 23, panelWidth * 0.05),
  );
}

function drawGameOver() {
  const panelWidth = Math.min(width * 0.82, 480);
  const panelHeight = Math.min(height * 0.31, 240);
  const panelTop = (height - panelHeight) / 2;
  drawRoundedPanel((width - panelWidth) / 2, panelTop, panelWidth, panelHeight, 0.86);
  drawBitmapText(
    "FLIGHT OVER",
    width / 2,
    panelTop + panelHeight * 0.13,
    Math.min(height * 0.065, 42, panelWidth * 0.075),
  );
  drawBitmapText(
    `SCORE ${score}`,
    width / 2,
    panelTop + panelHeight * 0.4,
    Math.min(height * 0.055, 34, panelWidth * 0.065),
  );
  drawBitmapText(
    `BEST ${bestScore}`,
    width / 2,
    panelTop + panelHeight * 0.62,
    Math.min(height * 0.045, 28, panelWidth * 0.06),
  );
  drawBitmapText(
    "TAP TO TRY AGAIN",
    width / 2,
    panelTop + panelHeight * 0.81,
    Math.min(height * 0.035, 22, panelWidth * 0.055),
  );
}

function endRun() {
  if (state !== "playing") return;
  state = "over";
  if (score > bestScore) {
    bestScore = score;
    saveBestScore();
  }
}

function update(delta) {
  if (state !== "playing") return;
  elapsed += delta;
  animationTime += delta;
  startAnimationTime = Math.max(0, startAnimationTime - delta);

  const gravity = height * 2.55;
  const speed = height * (0.38 + Math.min(score * 0.006, 0.12));
  playerVelocity = Math.min(height * 1.18, playerVelocity + gravity * delta);
  playerY += playerVelocity * delta;

  for (const obstacle of obstacles) {
    obstacle.x -= speed * delta;
    if (!obstacle.passed && obstacle.x + obstacle.width < width * 0.24) {
      obstacle.passed = true;
      score += 1;
    }

    if (!obstacle.coinCollected) {
      const coinX = obstacle.x + obstacle.width * 1.55;
      const playerSize = height * 0.18;
      const dx = (coinX - width * 0.24) / (playerSize * 0.43);
      const dy = (obstacle.coinY - playerY) / (playerSize * 0.43);
      if (dx * dx + dy * dy < 1) {
        obstacle.coinCollected = true;
        score += 3;
      }
    }

    const playerSize = height * 0.18;
    const playerLeft = width * 0.24 - playerSize * 0.29;
    const playerRight = width * 0.24 + playerSize * 0.29;
    const playerTop = playerY - playerSize * 0.24;
    const playerBottom = playerY + playerSize * 0.24;
    const overlapsColumn = playerRight > obstacle.x + obstacle.width * 0.08
      && playerLeft < obstacle.x + obstacle.width * 0.92;
    if (overlapsColumn && (playerTop < obstacle.gapTop || playerBottom > obstacle.gapBottom)) {
      endRun();
    }
  }

  obstacles = obstacles.filter((obstacle) => obstacle.x + obstacle.width > -height * 0.2);
  const lastObstacle = obstacles[obstacles.length - 1];
  if (!lastObstacle || lastObstacle.x < width - height * 0.58) {
    addObstacle(width + height * 0.35);
  }

  if (playerY - height * 0.09 < 0 || playerY + height * 0.09 > height) {
    endRun();
  }
}

function render(timestamp) {
  if (!width || !height) return;
  const delta = lastFrameTime ? Math.min((timestamp - lastFrameTime) / 1000, 0.04) : 0;
  lastFrameTime = timestamp;

  if (loadingError) {
    context.fillStyle = "#2a2730";
    context.fillRect(0, 0, width, height);
    return;
  }

  update(delta);
  drawBackground(delta);

  if (state === "ready") {
    drawReadyScreen();
  } else {
    drawObstacles(timestamp / 1000);
    drawPlayer();
    drawHud();
    if (state === "over") drawGameOver();
  }

  if (storageError) {
    context.save();
    context.fillStyle = "rgba(36, 27, 24, 0.72)";
    context.font = "13px system-ui, sans-serif";
    context.textAlign = "center";
    context.fillText("Best score storage is unavailable in this browser.", width / 2, height - 12);
    context.restore();
  }

  requestAnimationFrame(render);
}

function showLoadError(error) {
  loadingError = error instanceof Error ? error.message : String(error);
  errorPanel.textContent = `The game could not load its assets. ${loadingError}`;
  errorPanel.hidden = false;
  context.fillStyle = "#2a2730";
  context.fillRect(0, 0, width, height);
}

function onKeyDown(event) {
  if (["Space", "ArrowUp", "Enter"].includes(event.code)) {
    event.preventDefault();
    if (!event.repeat) handleAction();
  }
}

canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  handleAction();
});
window.addEventListener("keydown", onKeyDown);
window.addEventListener("resize", resizeCanvas);

resizeCanvas();
createCloudLayer();
bestScore = loadBestScore();
loadAssets()
  .then(() => requestAnimationFrame(render))
  .catch(showLoadError);
