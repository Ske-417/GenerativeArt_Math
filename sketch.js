// 複素数 z = x + yi
// 反復：z_{n+1} = z_n^2 + c （2次）
// 発散速度を log で滑らかに色付け（対数）
// 画面は少しずつ走査してリアルタイム生成

let ui = {};
let paused = false;

let centerX = 0.0, centerY = 0.0;
let zoom = 2.4; // 表示範囲（小さいほど拡大）
let cx = -0.7, cy = 0.27015; // ジュリアの定数c

let scanY = 0;
let rowsPerFrame = 10;

function setup() {
  createCanvas(900, 900);
  pixelDensity(1); // フラクタルは重いので固定（必要なら2に）
  colorMode(HSL, 360, 100, 100, 255);
  bindUI();
  reseedC();
  fullRedraw();
}

function bindUI() {
  const $ = (id) => document.getElementById(id);

  ui.bgH = $('bgH'); ui.bgS = $('bgS'); ui.bgL = $('bgL');
  ui.lnH = $('lnH'); ui.lnS = $('lnS'); ui.lnL = $('lnL');
  ui.contrast = $('contrast');
  ui.iter = $('iter');
  ui.morph = $('morph');

  const updateLabels = () => {
    $('bgHVal').textContent = ui.bgH.value;
    $('bgSVal').textContent = ui.bgS.value;
    $('bgLVal').textContent = ui.bgL.value;

    $('lnHVal').textContent = ui.lnH.value;
    $('lnSVal').textContent = ui.lnS.value;
    $('lnLVal').textContent = ui.lnL.value;

    $('contrastVal').textContent = ui.contrast.value;
    $('iterVal').textContent = ui.iter.value;
    $('morphVal').textContent = ui.morph.value;
  };

  ['bgH','bgS','bgL','lnH','lnS','lnL','contrast','iter','morph'].forEach((id) => {
    $(id).addEventListener('input', () => { updateLabels(); fullRedraw(); });
  });

  $('rerollBtn').addEventListener('click', () => { reseedC(); fullRedraw(); });

  $('pauseBtn').addEventListener('click', () => {
    paused = !paused;
    $('pauseBtn').textContent = paused ? '再開' : '停止';
  });

  updateLabels();
}

function syncPageBackground() {
  const css = `hsl(${ui.bgH.value}, ${ui.bgS.value}%, ${ui.bgL.value}%)`;
  document.documentElement.style.backgroundColor = css;
  document.body.style.backgroundColor = css;
}

function fullRedraw() {
  syncPageBackground();
  scanY = 0;
  // 背景を完全一致で塗る
  background(getBGColor(255));
  loadPixels();
  updatePixels();
}

function reseedC() {
  // morph(0..100) で c をなめらかに動かして形を変える
  const t = (parseInt(ui.morph.value, 10) || 0) / 100;

  // いい感じに崩れる帯域をミックス（完全ランダムより安定して美しい）
  const a1 = -0.8 + 0.6 * t;
  const b1 = 0.15 + 0.55 * (1 - abs(2 * t - 1));

  // ちょいランダムで個体差
  cx = a1 + random(-0.08, 0.08);
  cy = b1 + random(-0.08, 0.08);
}

function draw() {
  if (paused) return;

  syncPageBackground();

  // 走査速度（ズームが深いほど少し抑える）
  rowsPerFrame = (zoom < 0.8) ? 6 : 10;

  renderRows(rowsPerFrame);

  // 全部描き終わったら、ゆっくり形を動かして「生きてる」感じに
  if (scanY >= height) {
    const t = (frameCount * 0.003) % 1;
    const m = (parseInt(ui.morph.value, 10) || 0) / 100;
    cx += 0.0006 * sin(TWO_PI * t) * (0.3 + 0.7 * m);
    cy += 0.0006 * cos(TWO_PI * t) * (0.3 + 0.7 * (1 - m));
    fullRedraw();
  }
}

function renderRows(nRows) {
  const maxIter = parseInt(ui.iter.value, 10) || 180;
  const contrast = (parseInt(ui.contrast.value, 10) || 120) / 100;

  loadPixels();

  const bg = getBGColor(255);

  for (let y = 0; y < nRows; y++) {
    const py = scanY + y;
    if (py >= height) break;

    for (let px = 0; px < width; px++) {
      // 画面座標 -> 複素平面
      const x0 = centerX + (px / (width - 1) - 0.5) * zoom;
      const y0 = centerY + (py / (height - 1) - 0.5) * zoom;

      // z を反復
      let zx = x0, zy = y0;
      let iter = 0;

      // escape radius（2で十分だが少し余裕）
      const R2 = 16.0;

      while (iter < maxIter) {
        // z^2 + c : (a+bi)^2 = (a^2-b^2) + 2abi
        const xx = zx * zx - zy * zy + cx;
        const yy = 2.0 * zx * zy + cy;
        zx = xx; zy = yy;

        if (zx * zx + zy * zy > R2) break;
        iter++;
      }

      const idx = 4 * (py * width + px);

      if (iter >= maxIter) {
        // 収束側：背景と同色（輪郭だけ光る設計）
        const c = bg;
        pixels[idx + 0] = red(c);
        pixels[idx + 1] = green(c);
        pixels[idx + 2] = blue(c);
        pixels[idx + 3] = 255;
      } else {
        // 対数で滑らかに（log log のスムージング）
        // nu = iter + 1 - log(log|z|)/log 2
        const mag = sqrt(zx * zx + zy * zy);
        const nu = iter + 1 - (log(log(mag)) / log(2));

        // 0..1 に正規化してコントラスト調整
        let t = constrain(nu / maxIter, 0, 1);
        t = pow(t, 1.0 / max(0.2, contrast));

        // 発光色：HSLで作って RGB に落とす
        const glow = getGlowColor(255 * t);

        pixels[idx + 0] = red(glow);
        pixels[idx + 1] = green(glow);
        pixels[idx + 2] = blue(glow);
        pixels[idx + 3] = 255;
      }
    }
  }

  updatePixels();
  scanY += nRows;
}

function getBGColor(alpha) {
  return color(
    int(ui.bgH.value),
    int(ui.bgS.value),
    int(ui.bgL.value),
    alpha
  );
}

function getGlowColor(alpha) {
  return color(
    int(ui.lnH.value),
    int(ui.lnS.value),
    int(ui.lnL.value),
    alpha
  );
}

// 操作：ドラッグで移動、ホイールでズーム
function mouseDragged() {
  if (mouseX < 0 || mouseX > width || mouseY < 0 || mouseY > height) return;
  const dx = (pmouseX - mouseX) / width * zoom;
  const dy = (pmouseY - mouseY) / height * zoom;
  centerX += dx;
  centerY += dy;
  fullRedraw();
}

function mouseWheel(event) {
  const factor = (event.delta > 0) ? 1.12 : 0.89;

  // マウス位置を基準にズーム（気持ちいいやつ）
  const mx = centerX + (mouseX / (width - 1) - 0.5) * zoom;
  const my = centerY + (mouseY / (height - 1) - 0.5) * zoom;

  zoom *= factor;
  zoom = constrain(zoom, 0.18, 4.0);

  centerX = mx - (mouseX / (width - 1) - 0.5) * zoom;
  centerY = my - (mouseY / (height - 1) - 0.5) * zoom;

  fullRedraw();
  return false;
}

function keyPressed() {
  if (key === 's' || key === 'S') saveCanvas('julia', 'png');
  if (key === 'r' || key === 'R') { reseedC(); fullRedraw(); }
}
