'use strict';

/* ================================================================
   MODEL FIZYCZNY — termiczne błądzenie losowe w dwóch wymiarach.
   Obserwowane kropki płynu są dekoracją, nie symulujemy ich zderzeń.
   ================================================================ */
const byId = (id) => document.getElementById(id);
const simulation = byId('simulation');
const graph = byId('graph');
const ctx = simulation.getContext('2d');
const graphCtx = graph.getContext('2d');
const BOLTZMANN = 1.380649e-23; // J/K — wartość dokładna w SI
const VIEW_SIZE = 24; // μm — szerokość pola widzenia
const PARTICLE_COUNT = 120;
const WATER_VISCOSITY = [
  [0, 1.790], [10, 1.307], [20, 1.002], [30, 0.797],
  [40, 0.653], [50, 0.547], [60, 0.467], [70, 0.404],
  [80, 0.355], [90, 0.315]
]; // T [°C], η [mPa·s] — przybliżona tablica wody
const parameters = { temperature: 20, multiplier: 1, radius: 1, speed: 1 };
let running = true;
let time = 0;
let previousFrame = 0;
let previousGraphDraw = 0;
let nextSampleTime = 0;
let observed = { x: 0, y: 0 };
let ensemble = [];
let samples = [];
let trail = [];
let molecules = [];
let graphDirty = true;
let comparison = { A: null, B: null };
let palette = {};
let latestEstimate = null;
let lastEstimateRefresh = 0;

function format(value, digits = 2) {
  return value.toLocaleString('pl-PL', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

// Liniowa interpolacja między punktami z tabeli. Nie ekstrapolujemy.
function waterViscosity(temp) {
  for (let i = 1; i < WATER_VISCOSITY.length; i++) {
    const [rightT, rightEta] = WATER_VISCOSITY[i];
    const [leftT, leftEta] = WATER_VISCOSITY[i - 1];
    if (temp <= rightT) {
      const fraction = (temp - leftT) / (rightT - leftT);
      return leftEta + fraction * (rightEta - leftEta);
    }
  }
  return WATER_VISCOSITY[WATER_VISCOSITY.length - 1][1];
}

function viscosity(params = parameters) {
  return waterViscosity(params.temperature) * params.multiplier;
}

// Wzór Stokesa–Einsteina; wynik zwracany w μm²/s.
function diffusion(params = parameters) {
  const kelvin = params.temperature + 273.15;
  const eta = viscosity(params) * 1e-3; // mPa·s -> Pa·s
  const radiusM = params.radius * 1e-6; // μm -> m
  return BOLTZMANN * kelvin / (6 * Math.PI * eta * radiusM) * 1e12;
}

// Metoda Boxa–Mullera: para jednostajnych losowań -> rozkład normalny N(0,1).
function normalRandom() {
  const u = 1 - Math.random();
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function resetSimulation() {
  time = 0;
  nextSampleTime = 0;
  observed = { x: 0, y: 0 };
  ensemble = Array.from({ length: PARTICLE_COUNT }, () => ({ x: 0, y: 0 }));
  samples = [{ time: 0, model: 0, measured: 0 }];
  trail = [{ x: 0, y: 0 }];
  latestEstimate = null;
  byId('estimateData').textContent = 'Rozpocznij symulację, aby zebrać dwa punkty pomiarowe.';
  byId('estimateResult').textContent = '';
  updateReadouts();
  graphDirty = true;
}

function integrate(dt) {
  // Każda współrzędna ma wariancję kroku równą 2 D dt.
  const standardDeviation = Math.sqrt(2 * diffusion() * dt);
  observed.x += standardDeviation * normalRandom();
  observed.y += standardDeviation * normalRandom();

  for (const particle of ensemble) {
    particle.x += standardDeviation * normalRandom();
    particle.y += standardDeviation * normalRandom();
  }
  time += dt;

  if (time >= nextSampleTime) {
    trail.push({ ...observed });
    if (trail.length > 1100) {
      trail.shift();
    }
    // MSD — średnia kwadratu przesunięć niezależnych wirtualnych cząstek.
    const measured = ensemble.reduce((sum, p) => sum + p.x ** 2 + p.y ** 2, 0) / PARTICLE_COUNT;
    samples.push({ time, model: 4 * diffusion() * time, measured });
    if (samples.length > 420) {
      samples.shift();
    }
    nextSampleTime = time + 0.12;
    graphDirty = true;
    latestEstimate = { time, measured };
  }
}

/* ================================================================
   CANVAS — bezpieczne skalowanie i kamera śledząca cząstkę.
   ================================================================ */
function sizeCanvas(canvas, context) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(rect.width * dpr);
  const height = Math.round(rect.height * dpr);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    graphDirty = true;
  }
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { width: rect.width, height: rect.height };
}

function colors() {
  // Odczyt zmiennych CSS tylko przy starcie i po zmianie motywu.
  const rules = getComputedStyle(document.body);
  const color = (name) => rules.getPropertyValue(name).trim();
  palette = {
    text: color('--text'), muted: color('--muted'), stroke: color('--stroke'),
    orange: color('--orange'), blue: color('--blue'), accent: color('--accent')
  };
  graphDirty = true;
}

function wrap(value, limit) {
  return ((value % limit) + limit) % limit;
}

function drawSimulation() {
  const dimension = sizeCanvas(simulation, ctx);
  if (!dimension) {
    return;
  }
  const { width, height } = dimension;
  const pixelsPerMicrometer = width / VIEW_SIZE;
  ctx.fillStyle = '#0a141c';
  ctx.fillRect(0, 0, width, height);

  // Kamera podąża za obserwowaną drobiną po opuszczeniu środka kadru.
  const cameraX = Math.abs(observed.x) > VIEW_SIZE * 0.34
    ? observed.x - Math.sign(observed.x) * VIEW_SIZE * 0.34 : 0;
  const cameraY = Math.abs(observed.y) > VIEW_SIZE * 0.25
    ? observed.y - Math.sign(observed.y) * VIEW_SIZE * 0.25 : 0;
  const point = (p) => ({
    x: width / 2 + (p.x - cameraX) * pixelsPerMicrometer,
    y: height / 2 + (p.y - cameraY) * pixelsPerMicrometer
  });

  const gridStep = 2 * pixelsPerMicrometer;
  ctx.strokeStyle = 'rgba(107,157,178,0.12)';
  ctx.lineWidth = 1;
  for (let x = wrap(width / 2 - cameraX * pixelsPerMicrometer, gridStep); x < width; x += gridStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = wrap(height / 2 - cameraY * pixelsPerMicrometer, gridStep); y < height; y += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Cząsteczki tła przesuwają się wraz z kamerą i zawijają na krawędziach.
  if (byId('moleculeToggle').checked) {
    for (const molecule of molecules) {
      const x = wrap(molecule.x * width - cameraX * pixelsPerMicrometer + 5 * Math.sin(time * 0.37 + molecule.phase), width);
      const y = wrap(molecule.y * height - cameraY * pixelsPerMicrometer + 5 * Math.cos(time * 0.26 + molecule.phase), height);
      ctx.beginPath();
      ctx.arc(x, y, molecule.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(87,170,213,0.38)';
      ctx.fill();
    }
  }

  if (byId('trailToggle').checked && trail.length > 1) {
    ctx.beginPath();
    trail.forEach((p, index) => {
      const position = point(p);
      if (index === 0) {
        ctx.moveTo(position.x, position.y);
      } else {
        ctx.lineTo(position.x, position.y);
      }
    });
    ctx.strokeStyle = 'rgba(169,242,117,0.75)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  const start = point({ x: 0, y: 0 });
  if (start.x >= 0 && start.x <= width && start.y >= 0 && start.y <= height) {
    ctx.beginPath();
    ctx.arc(start.x, start.y, 3, 0, 2 * Math.PI);
    ctx.fillStyle = '#91b9c9';
    ctx.fill();
  }
  const center = point(observed);
  const radiusPixels = 7 + parameters.radius * 2.7;
  ctx.beginPath();
  ctx.arc(center.x, center.y, radiusPixels + 9, 0, 2 * Math.PI);
  ctx.fillStyle = 'rgba(169,242,117,0.1)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(center.x, center.y, radiusPixels, 0, 2 * Math.PI);
  ctx.fillStyle = '#b8f58f';
  ctx.fill();

  // Prawdziwy pasek skali: dokładnie 10 μm * (px na μm).
  const scaleLength = 10 * pixelsPerMicrometer;
  const scaleStartX = Math.max(12, width - scaleLength - 18);
  const scaleY = height - 19;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(scaleStartX, scaleY);
  ctx.lineTo(scaleStartX + scaleLength, scaleY);
  ctx.moveTo(scaleStartX, scaleY - 5);
  ctx.lineTo(scaleStartX, scaleY + 5);
  ctx.moveTo(scaleStartX + scaleLength, scaleY - 5);
  ctx.lineTo(scaleStartX + scaleLength, scaleY + 5);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('10 μm', scaleStartX, scaleY - 8);
}

// Zaokrąglone podziałki osi: 1, 2, 2.5 lub 5 razy potęga dziesięciu.
function niceTick(raw) {
  if (!Number.isFinite(raw) || raw <= 0) {
    return 1;
  }
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  return factor * magnitude;
}

function tickLabel(value, step) {
  const places = step >= 1 ? 0 : Math.min(3, Math.max(1, Math.ceil(-Math.log10(step))));
  return format(value, places);
}

function drawGraph() {
  const dimension = sizeCanvas(graph, graphCtx);
  if (!dimension) {
    return;
  }
  const { width, height } = dimension;
  graphCtx.clearRect(0, 0, width, height);
  const margin = { left: 64, right: 16, top: 26, bottom: 52 };
  const plotWidth = Math.max(1, width - margin.left - margin.right);
  const plotHeight = Math.max(1, height - margin.top - margin.bottom);
  const maxRecordedTime = Math.max(time, 1);
  const stepT = niceTick(maxRecordedTime / 4);
  const maxT = Math.max(stepT, Math.ceil(maxRecordedTime / stepT) * stepT);
  const maxMeasured = Math.max(...samples.map((sample) => sample.measured), 0);
  const targetY = Math.max(4 * diffusion() * maxT, maxMeasured) * 1.12;
  const stepY = niceTick(Math.max(targetY, 0.01) / 4);
  const maxY = Math.max(stepY, Math.ceil(targetY / stepY) * stepY);
  const toX = (t) => margin.left + t / maxT * plotWidth;
  const toY = (value) => margin.top + plotHeight * (1 - value / maxY);

  graphCtx.font = '12px system-ui, sans-serif';
  graphCtx.fillStyle = palette.muted;
  graphCtx.strokeStyle = palette.stroke;
  graphCtx.lineWidth = 1;
  for (let tick = 0; tick <= maxY + stepY / 100; tick += stepY) {
    const y = toY(tick);
    graphCtx.beginPath();
    graphCtx.moveTo(margin.left, y);
    graphCtx.lineTo(width - margin.right, y);
    graphCtx.stroke();
    graphCtx.fillText(tickLabel(tick, stepY), 5, y + 4);
  }
  for (let tick = 0; tick <= maxT + stepT / 100; tick += stepT) {
    const x = toX(tick);
    graphCtx.fillText(tickLabel(tick, stepT), x - 9, height - 30);
  }
  graphCtx.fillText('t [s]', width / 2 - 12, height - 7);
  graphCtx.fillText('⟨r²⟩ [μm²]', margin.left, 13);

  graphCtx.save();
  graphCtx.beginPath();
  graphCtx.rect(margin.left, margin.top, plotWidth, plotHeight);
  graphCtx.clip();
  graphCtx.beginPath();
  graphCtx.moveTo(toX(0), toY(0));
  graphCtx.lineTo(toX(maxT), toY(4 * diffusion() * maxT));
  graphCtx.strokeStyle = palette.orange;
  graphCtx.lineWidth = 2.3;
  graphCtx.stroke();

  graphCtx.beginPath();
  samples.forEach((sample, index) => {
    if (index === 0) {
      graphCtx.moveTo(toX(sample.time), toY(sample.measured));
    } else {
      graphCtx.lineTo(toX(sample.time), toY(sample.measured));
    }
  });
  graphCtx.strokeStyle = palette.blue;
  graphCtx.lineWidth = 2;
  graphCtx.stroke();
  graphCtx.restore();
}

/* ================================================================
   INTERFEJS, WSKAZÓWKI, PORÓWNANIE A/B I EKSPORT.
   ================================================================ */
function setValueWithUnit(id, value) {
  const element = byId(id);
  const unit = element.querySelector('small');
  element.replaceChildren(document.createTextNode(value + ' '), unit);
}

function updateReadouts() {
  // Zachowujemy znacznik jednostki zapisany w kontrolowanym HTML.
  setValueWithUnit('timeOut', format(time, 1));
  setValueWithUnit('distanceOut', format(Math.hypot(observed.x, observed.y), 2));
  setValueWithUnit('diffusionOut', format(diffusion(), 3));
}

// Komunikat dla czytników ekranu wywołujemy tylko po działaniu użytkownika.
function updateAccessibility() {
  byId('simulationDescription').textContent =
    `Stan: ${running ? 'symulacja trwa' : 'symulacja zatrzymana'}. ` +
    `Czas ${format(time, 1)} sekund, przesunięcie ${format(Math.hypot(observed.x, observed.y), 2)} mikrometra, ` +
    `współczynnik dyfuzji ${format(diffusion(), 3)} mikrometra kwadratowego na sekundę.`;
}

function updateFormula() {
  const kelvin = parameters.temperature + 273.15;
  const eta = viscosity() * 1e-3;
  const radiusMeters = parameters.radius * 1e-6;
  const dSI = diffusion() * 1e-12;
  byId('formulaSubstitution').textContent =
    `D = (1,380649·10⁻²³ J/K × ${format(kelvin, 2)} K) / ` +
    `(6π × ${eta.toExponential(3).replace('.', ',')} Pa·s × ${radiusMeters.toExponential(2).replace('.', ',')} m)`;
  byId('formulaResult').textContent =
    `D = ${dSI.toExponential(3).replace('.', ',')} m²/s = ${format(diffusion(), 3)} μm²/s`;
}

function updateControls(changed = null) {
  const oldD = diffusion();
  parameters.temperature = Number(byId('temperature').value);
  parameters.multiplier = 100 ** (Number(byId('viscosity').value) / 100);
  parameters.radius = Number(byId('radius').value);
  parameters.speed = Number(byId('speed').value);
  const newD = diffusion();
  byId('tempValue').textContent = parameters.temperature + '°C';
  byId('viscValue').textContent = `${format(viscosity(), 2)} mPa·s (×${format(parameters.multiplier, 1)})`;
  byId('radiusValue').textContent = format(parameters.radius, 1) + ' μm';
  byId('speedValue').textContent = format(parameters.speed, 1) + '×';
  updateReadouts();
  updateFormula();
  graphDirty = true;

  if (changed && changed !== 'speed') {
    const percent = oldD > 0 ? (newD / oldD - 1) * 100 : 0;
    const label = { temperature: 'temperatury', viscosity: 'mnożnika lepkości', radius: 'promienia pyłku', preset: 'parametrów doświadczenia' }[changed];
    const direction = percent > 0 ? 'wzrosło' : percent < 0 ? 'zmalało' : 'nie zmieniło się';
    byId('insightText').textContent =
      `Po zmianie ${label} D ${direction} o ${format(Math.abs(percent), 1)}% ` +
      `(z ${format(oldD, 3)} do ${format(newD, 3)} μm²/s).`;
  }
}

function saveMeasurement(label) {
  comparison[label] = {
    ...parameters,
    eta: viscosity(),
    D: diffusion()
  };
  const body = byId('compareRows');
  body.replaceChildren();
  const rows = [
    ['Temperatura [°C]', 'temperature', 0],
    ['Lepkość [mPa·s]', 'eta', 2],
    ['Promień [μm]', 'radius', 1],
    ['D [μm²/s]', 'D', 3]
  ];
  for (const [title, key, digits] of rows) {
    const row = document.createElement('tr');
    const header = document.createElement('th');
    header.scope = 'row';
    header.textContent = title;
    row.append(header);
    for (const keyLabel of ['A', 'B']) {
      const cell = document.createElement('td');
      cell.textContent = comparison[keyLabel] ? format(comparison[keyLabel][key], digits) : '—';
      row.append(cell);
    }
    body.append(row);
  }
  if (comparison.A && comparison.B) {
    const ratio = comparison.B.D / comparison.A.D;
    byId('compareConclusion').textContent = Math.abs(ratio - 1) < 0.00001
      ? 'Oba pomiary mają taki sam współczynnik dyfuzji D.'
      : ratio > 1
        ? `B ma D większe ${format(ratio, 2)} razy niż A.`
        : `B ma D mniejsze ${format(1 / ratio, 2)} razy niż A.`;
  }
}

function setRunning(value) {
  running = value;
  byId('pauseBtn').textContent = running ? 'Ⅱ Pauza' : '▶ Wznów';
  const status = byId('status');
  // Pozostawiamy kropkę DOM i zmieniamy tylko napis statusu.
  let label = status.querySelector('.status-label');
  if (!label) {
    label = document.createElement('span');
    label.className = 'status-label';
    status.replaceChildren(status.querySelector('.live-dot') || document.createElement('span'), label);
  }
  label.textContent = running ? 'TRWA' : 'PAUZA';
  status.classList.toggle('paused', !running);
  updateAccessibility();
}

function setPreset(name) {
  const presets = {
    cold: { temperature: 10, viscosity: 0, radius: 1 },
    hot: { temperature: 80, viscosity: 0, radius: 1 },
    thick: { temperature: 20, viscosity: 75, radius: 1 },
    small: { temperature: 20, viscosity: 0, radius: 0.3 }
  };
  const settings = presets[name];
  if (!settings) {
    return;
  }
  for (const [key, value] of Object.entries(settings)) {
    byId(key).value = value;
  }
  updateControls('preset');
  resetSimulation();
  if (name === 'thick') {
    byId('insightText').textContent += ` Lepkość wynosi teraz około ${format(viscosity(), 1)} mPa·s (model cieczy o zwiększonej lepkości).`;
  }
  byId('laboratorium').scrollIntoView({ behavior: 'smooth' });
  updateAccessibility();
}

function downloadCsv() {
  const rows = [
    'czas_s;msd_model_um2;msd_pomiar_um2',
    ...samples.map((sample) => [sample.time, sample.model, sample.measured]
      .map((value) => value.toFixed(5).replace('.', ',')).join(';'))
  ];
  const blob = new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'pomiary_ruchow_browna.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Dwa punkty wybrano z tej samej serii, więc różnica usuwa punkt początkowy.
function estimatePoints() {
  const points = samples.filter((point) => point.time > 0);
  if (points.length < 2) {
    return null;
  }
  return [points[Math.floor((points.length - 1) / 4)], points[points.length - 1]];
}

function describeEstimatePoints() {
  const points = estimatePoints();
  if (!points) {
    return 'Rozpocznij symulację, aby zebrać dwa punkty pomiarowe.';
  }
  const [a, b] = points;
  return `Punkt 1: t₁ = ${format(a.time, 2)} s, MSD₁ = ${format(a.measured, 3)} μm². ` +
    `Punkt 2: t₂ = ${format(b.time, 2)} s, MSD₂ = ${format(b.measured, 3)} μm².`;
}

function showEstimate() {
  const points = estimatePoints();
  if (!points) {
    byId('estimateResult').textContent = 'Uruchom symulację, aby uzyskać dwa punkty.';
    return;
  }
  const [a, b] = points;
  const deltaT = b.time - a.time;
  const deltaMsd = b.measured - a.measured;
  const fromMeasurement = deltaMsd / (4 * deltaT);
  const theoretical = diffusion();
  const relativeError = Math.abs(fromMeasurement - theoretical) / theoretical * 100;
  const raw = byId('estimateAnswer').value.trim().replace(',', '.');
  const guess = Number(raw);
  const entered = raw !== '' && Number.isFinite(guess) && guess >= 0;
  const userError = entered ? Math.abs(guess - theoretical) / theoretical * 100 : null;
  byId('estimateResult').textContent =
    `D z dwóch punktów = (${format(b.measured, 3)} − ${format(a.measured, 3)}) / ` +
    `[4 × (${format(b.time, 2)} − ${format(a.time, 2)})] = ${format(fromMeasurement, 3)} μm²/s. ` +
    `D teoretyczne = ${format(theoretical, 3)} μm²/s. ` +
    `Błąd względny pomiaru: ${format(relativeError, 1)}%.` +
    (entered ? ` Błąd Twojego oszacowania względem teorii: ${format(userError, 1)}%.` : '') +
    ' Przy krótkiej serii nachylenie pomiarowe może być nawet ujemne wskutek wahań losowych.';
}

/* ================================================================
   QUIZ — odpowiedzi losowane osobno przy każdym nowym podejściu.
   ================================================================ */
const QUESTIONS = [
  {
    question: 'Co przede wszystkim wywołuje ruchy Browna?',
    answers: ['Losowe zderzenia cząsteczek', 'Przepływ wywołany ogrzewaniem', 'Stała siła działająca na pyłek'],
    correct: 0,
    why: 'Niezrównoważone chwilowo uderzenia cząsteczek o pyłek powodują ruch losowy.'
  },
  {
    question: 'Promień pyłku rośnie dwa razy przy stałych T i η. Co dzieje się z D?',
    answers: ['D spada do połowy', 'D rośnie dwukrotnie', 'D pozostaje takie samo'],
    correct: 0,
    why: 'Z równania Stokesa–Einsteina wynika D ∝ 1/r.'
  },
  {
    question: 'Jak zależy MSD od czasu w swobodnej dyfuzji 2D?',
    answers: ['MSD rośnie jak t', 'MSD rośnie jak √t', 'MSD rośnie jak t²'],
    correct: 0,
    why: 'Dla niezależnych kroków wariancje się sumują, stąd MSD = 4Dt.'
  },
  {
    question: 'Przy stałych T i r podwajasz lepkość. Jak zmienia się D?',
    answers: ['Maleje dwa razy', 'Rośnie dwa razy', 'Rośnie cztery razy'],
    correct: 0,
    why: 'Współczynnik D jest odwrotnie proporcjonalny do lepkości η.'
  },
  {
    question: 'D wzrosło czterokrotnie. Jak zmieni się typowe przesunięcie?',
    answers: ['Wzrośnie dwa razy', 'Wzrośnie cztery razy', 'Wzrośnie osiem razy'],
    correct: 0,
    why: 'Typowa odległość jest proporcjonalna do √D, zatem √4 = 2.'
  },
  {
    question: 'Dlaczego dwa uruchomienia symulacji mają inne tory?',
    answers: ['Losowane są nowe kroki', 'Zmienia się stała kB', 'Zmienia się wzór na D'],
    correct: 0,
    why: 'Tor jest losowy, choć jego własności statystyczne da się przewidzieć.'
  },
  {
    question: 'Dlaczego D wody zwykle rośnie przy ogrzewaniu?',
    answers: ['T rośnie, a η maleje', 'T maleje, a η rośnie', 'T i η zawsze rosną'],
    correct: 0,
    why: 'Temperatura bezwzględna rośnie, a lepkość wody maleje.'
  },
  {
    question: 'Nachylenie MSD(t) to 0,8 μm²/s. Ile wynosi D?',
    answers: ['0,2 μm²/s', '0,8 μm²/s', '3,2 μm²/s'],
    correct: 0,
    why: 'D = nachylenie / 4 = 0,8 / 4 = 0,2 μm²/s.'
  },
  {
    question: 'Dla t = 5 s i D = 0,3 μm²/s oblicz MSD.',
    answers: ['6 μm²', '1,5 μm²', '20 μm²'],
    correct: 0,
    why: 'MSD = 4 × 0,3 × 5 = 6 μm².'
  },
  {
    question: 'Wykres A ma nachylenie 1,2, a B 0,4 μm²/s. Który ma większe D?',
    answers: ['A, trzykrotnie', 'B, trzykrotnie', 'Oba jednakowe'],
    correct: 0,
    why: 'D = nachylenie / 4; zatem D_A/D_B = 1,2/0,4 = 3.'
  }
];
let quizQuestions = [];
let quizIndex = 0;
let score = 0;
let selected = -1;
let checked = false;

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function beginQuiz() {
  quizQuestions = shuffle(QUESTIONS.map((question) => {
    const options = shuffle(question.answers.map((text, index) => ({ text, correct: index === question.correct })));
    return { question: question.question, options, why: question.why };
  }));
  quizIndex = 0;
  score = 0;
  renderQuiz();
}

function renderQuiz() {
  selected = -1;
  checked = false;
  byId('quizNext').disabled = true;
  byId('quizNext').textContent = 'Sprawdź odpowiedź →';
  byId('quizProgress').textContent = `PYTANIE ${quizIndex + 1} / ${quizQuestions.length}`;
  byId('quizScore').textContent = `${score} ${score === 1 ? 'punkt' : 'punktów'}`;
  byId('progressFill').style.width = `${100 * (quizIndex + 1) / quizQuestions.length}%`;
  document.querySelector('#quiz h2').textContent = `Miniquiz: ${quizQuestions.length} pytań`;
  const current = quizQuestions[quizIndex];
  const heading = document.createElement('h3');
  heading.textContent = current.question;
  const answers = document.createElement('div');
  answers.className = 'answers';
  const feedback = document.createElement('p');
  feedback.className = 'feedback';
  feedback.id = 'feedback';
  feedback.setAttribute('aria-live', 'polite');
  current.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.className = 'answer';
    button.type = 'button';
    button.textContent = `${String.fromCharCode(65 + index)}. ${option.text}`;
    button.addEventListener('click', () => {
      if (checked) {
        return;
      }
      selected = index;
      answers.querySelectorAll('button').forEach((item) => item.classList.remove('selected'));
      button.classList.add('selected');
      byId('quizNext').disabled = false;
    });
    answers.append(button);
  });
  byId('quizContent').replaceChildren(heading, answers, feedback);
}

function nextQuiz() {
  if (quizIndex >= quizQuestions.length) {
    beginQuiz();
    return;
  }
  if (!checked) {
    const current = quizQuestions[quizIndex];
    const isCorrect = current.options[selected].correct;
    if (isCorrect) {
      score++;
    }
    checked = true;
    byId('quizContent').querySelectorAll('button.answer').forEach((button, index) => {
      button.disabled = true;
      if (current.options[index].correct) {
        button.classList.add('correct');
      } else if (index === selected) {
        button.classList.add('wrong');
      }
    });
    byId('feedback').textContent = (isCorrect ? '✓ Poprawnie! ' : '✕ Nie tym razem. ') + current.why;
    byId('quizScore').textContent = `${score} ${score === 1 ? 'punkt' : 'punktów'}`;
    byId('quizNext').textContent = quizIndex === quizQuestions.length - 1 ? 'Zobacz wynik →' : 'Następne pytanie →';
  } else if (quizIndex === quizQuestions.length - 1) {
    quizIndex = quizQuestions.length;
    const container = document.createElement('div');
    container.className = 'quiz-end';
    const result = document.createElement('strong');
    result.textContent = `${score} / ${quizQuestions.length}`;
    const heading = document.createElement('h3');
    heading.textContent = score === quizQuestions.length ? 'Świetnie!' : score >= quizQuestions.length * 0.6 ? 'Dobra robota!' : 'Spróbuj jeszcze raz!';
    const info = document.createElement('p');
    info.textContent = 'Możesz wrócić do symulacji i sprawdzić, dlaczego odpowiedzi są poprawne.';
    container.append(result, heading, info);
    byId('quizContent').replaceChildren(container);
    byId('quizProgress').textContent = 'WYNIK';
    byId('progressFill').style.width = '100%';
    byId('quizNext').textContent = '↺ Rozwiąż ponownie';
  } else {
    quizIndex++;
    renderQuiz();
  }
}

/* ================================================================
   URUCHOMIENIE I ZDARZENIA.
   ================================================================ */
function animate(stamp) {
  if (!previousFrame) {
    previousFrame = stamp;
  }
  const frameTime = Math.min((stamp - previousFrame) / 1000, 0.065);
  previousFrame = stamp;
  if (running) {
    const duration = frameTime * parameters.speed;
    const steps = Math.max(1, Math.ceil(duration / 0.025));
    for (let i = 0; i < steps; i++) {
      integrate(duration / steps);
    }
  }
  updateReadouts();
  drawSimulation();
  // Wykres maksymalnie co 120 ms i tylko po zmianie danych lub rozmiaru.
  if (graphDirty && stamp - previousGraphDraw > 120) {
    drawGraph();
    graphDirty = false;
    previousGraphDraw = stamp;
  }
  if (latestEstimate && graphDirty === false && stamp - lastEstimateRefresh > 1000) {
    lastEstimateRefresh = stamp;
    byId('estimateData').textContent = describeEstimatePoints();
  }
  requestAnimationFrame(animate);
}

for (const name of ['temperature', 'viscosity', 'radius']) {
  byId(name).addEventListener('input', () => {
    updateControls(name);
    resetSimulation();
    updateAccessibility();
  });
}
byId('speed').addEventListener('input', () => {
  updateControls('speed');
  updateAccessibility();
});
byId('pauseBtn').addEventListener('click', () => setRunning(!running));
byId('resetBtn').addEventListener('click', () => {
  resetSimulation();
  updateAccessibility();
});
byId('clearBtn').addEventListener('click', () => {
  trail = [{ ...observed }];
  updateAccessibility();
});
byId('csvBtn').addEventListener('click', downloadCsv);
byId('saveA').addEventListener('click', () => saveMeasurement('A'));
byId('saveB').addEventListener('click', () => saveMeasurement('B'));
byId('estimateShow').addEventListener('click', showEstimate);
byId('quizNext').addEventListener('click', nextQuiz);
for (const preset of document.querySelectorAll('.preset')) {
  preset.addEventListener('click', () => setPreset(preset.dataset.preset));
}
byId('themeBtn').addEventListener('click', () => {
  const light = document.body.classList.toggle('light');
  byId('themeBtn').textContent = light ? '☾' : '☼';
  try {
    localStorage.setItem('mikrolab-theme', light ? 'light' : 'dark');
  } catch (_) {
    // Safari w trybie prywatnym może blokować magazyn danych.
  }
  colors();
});
byId('menuBtn').addEventListener('click', () => {
  const expanded = byId('nav').classList.toggle('open');
  byId('menuBtn').setAttribute('aria-expanded', String(expanded));
});
for (const link of byId('nav').querySelectorAll('a')) {
  link.addEventListener('click', () => {
    byId('nav').classList.remove('open');
    byId('menuBtn').setAttribute('aria-expanded', 'false');
  });
}
// Klawisz P włącza lub wyłącza pauzę; spacja przewija stronę normalnie.
document.addEventListener('keydown', (event) => {
  const target = event.target;
  const interactive = target.closest('button, a, input, textarea, select, [contenteditable="true"]');
  if (event.code === 'KeyP' && !event.altKey && !event.ctrlKey && !event.metaKey && !interactive && !event.repeat) {
    event.preventDefault();
    setRunning(!running);
  }
});
window.addEventListener('resize', () => {
  graphDirty = true;
});

let theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
try {
  theme = localStorage.getItem('mikrolab-theme') || theme;
} catch (_) {
  // Brak localStorage nie blokuje działania strony.
}
document.body.classList.toggle('light', theme === 'light');
byId('themeBtn').textContent = theme === 'light' ? '☾' : '☼';
colors();
for (let i = 0; i < 170; i++) {
  molecules.push({
    x: Math.random(), y: Math.random(), phase: Math.random() * 30,
    radius: Math.random() * 1.5 + 0.55
  });
}
updateControls();
resetSimulation();
beginQuiz();
requestAnimationFrame(animate);
