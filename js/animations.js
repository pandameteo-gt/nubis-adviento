/**
 * Animaciones de revelación, partículas luminosas y celebración final.
 * Sólo CSS + canvas sobre las imágenes originales: nada se redibuja ni se genera.
 */

export const reduceMovimiento = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Luces navideñas de la cabecera ---------- */
export function crearLuces() {
  const g = document.querySelector('.luces__focos');
  if (!g) return;
  const colores = ['#f2c14e', '#c4202f', '#3fa56e', '#fff6e0'];
  const ns = 'http://www.w3.org/2000/svg';
  const total = 16;
  for (let i = 0; i < total; i++) {
    const x = 40 + i * (1120 / (total - 1));
    // aproximación de la curva del cable (ondas de 150 px)
    const fase = ((x % 150) / 150);
    const y = 14 + Math.sin(fase * Math.PI) * 17;
    const c = colores[i % colores.length];
    const foco = document.createElementNS(ns, 'g');
    foco.setAttribute('class', 'foco');
    foco.innerHTML = `<rect x="${x - 3}" y="${y - 2}" width="6" height="6" rx="1" fill="#0a2a1c"/>
      <ellipse cx="${x}" cy="${y + 11}" rx="6" ry="9" fill="${c}"/>
      <ellipse cx="${x}" cy="${y + 11}" rx="14" ry="16" fill="${c}" opacity=".18"/>`;
    g.appendChild(foco);
  }
}

/* ---------- Partículas en canvas ---------- */
const lienzo = { el: null, ctx: null, particulas: [], activo: false, dpr: 1 };

function prepararLienzo() {
  if (!lienzo.el) {
    lienzo.el = document.getElementById('particulas');
    lienzo.ctx = lienzo.el.getContext('2d');
    addEventListener('resize', ajustar);
  }
  ajustar();
}
function ajustar() {
  if (!lienzo.el) return;
  lienzo.dpr = Math.min(devicePixelRatio || 1, 2);
  lienzo.el.width = innerWidth * lienzo.dpr;
  lienzo.el.height = innerHeight * lienzo.dpr;
}

function bucle() {
  const { ctx, el, dpr } = lienzo;
  ctx.clearRect(0, 0, el.width, el.height);
  lienzo.particulas = lienzo.particulas.filter((p) => p.vida > 0);
  for (const p of lienzo.particulas) {
    p.vida -= 1;
    p.vx *= p.friccion; p.vy = p.vy * p.friccion + p.gravedad;
    p.x += p.vx; p.y += p.vy; p.giro += p.vgiro;
    const a = Math.max(0, Math.min(1, p.vida / p.vidaInicial * 1.6));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x * dpr, p.y * dpr);
    ctx.rotate(p.giro);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 12 * dpr;
    if (p.forma === 'estrella') {
      const r = p.r * dpr;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rr = i % 2 ? r * .4 : r;
        ctx.lineTo(Math.cos(i * Math.PI / 4) * rr, Math.sin(i * Math.PI / 4) * rr);
      }
      ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(0, 0, p.r * dpr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  if (lienzo.particulas.length) requestAnimationFrame(bucle);
  else { lienzo.activo = false; ctx.clearRect(0, 0, el.width, el.height); }
}

function lanzar(nuevas) {
  prepararLienzo();
  lienzo.particulas.push(...nuevas);
  if (!lienzo.activo) { lienzo.activo = true; requestAnimationFrame(bucle); }
}

const DORADOS = ['#ffe6a3', '#f2c14e', '#fff6e0', '#e0a52c', '#ffd36b'];

export function explosion(x, y, cantidad = 46) {
  if (reduceMovimiento()) return;
  const ps = [];
  for (let i = 0; i < cantidad; i++) {
    const ang = Math.random() * Math.PI * 2;
    const vel = 1.5 + Math.random() * 4.5;
    const vida = 50 + Math.random() * 45;
    ps.push({
      x, y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel - 1.2,
      friccion: .955, gravedad: .045, r: 1.4 + Math.random() * 2.6,
      color: DORADOS[i % DORADOS.length], vida, vidaInicial: vida,
      forma: Math.random() < .3 ? 'estrella' : 'punto', giro: 0, vgiro: (Math.random() - .5) * .2,
    });
  }
  lanzar(ps);
}

export function lluviaDorada(duracionMs = 3200) {
  if (reduceMovimiento()) return;
  const inicio = performance.now();
  const tanda = () => {
    const ps = [];
    for (let i = 0; i < 9; i++) {
      const vida = 140 + Math.random() * 80;
      ps.push({
        x: Math.random() * innerWidth, y: -10, vx: (Math.random() - .5) * 1.2, vy: 1.2 + Math.random() * 2.2,
        friccion: .995, gravedad: .012, r: 1.6 + Math.random() * 3, color: DORADOS[i % DORADOS.length],
        vida, vidaInicial: vida, forma: Math.random() < .5 ? 'estrella' : 'punto', giro: 0, vgiro: (Math.random() - .5) * .12,
      });
    }
    lanzar(ps);
    if (performance.now() - inicio < duracionMs) setTimeout(tanda, 90);
  };
  tanda();
  // estallidos desde los costados
  explosion(innerWidth * .2, innerHeight * .45, 60);
  setTimeout(() => explosion(innerWidth * .8, innerHeight * .4, 60), 450);
}

/**
 * Secuencia de apertura de una casilla:
 * resplandor → puertas → partículas → (callback abre el modal con máscara).
 * Devuelve una promesa que se resuelve cuando conviene abrir el modal.
 */
export async function abrirCasilla(boton) {
  if (reduceMovimiento()) return;
  boton.classList.add('abriendo');
  const r = boton.getBoundingClientRect();
  await espera(380);
  explosion(r.left + r.width / 2, r.top + r.height / 2);
  await espera(620);
}

export function limpiarCasilla(boton) {
  boton.classList.remove('abriendo');
}

export function negar(boton) {
  boton.classList.remove('negar');
  void boton.offsetWidth;
  boton.classList.add('negar');
  setTimeout(() => boton.classList.remove('negar'), 500);
}
