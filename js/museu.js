/* =====================================================================
   AAAGV — lógica da página Museu (museu.html)

   Duas partes, alimentadas por SITE_DATA:
     - museu    -> MOMENTOS (#museu-galeria) : texto sobre o momento + 3 fotos, alternando o lado
     - galeria  -> GALERIA  (#galeria-strip) : fotos soltas de gestões passadas,
                   tira arrastável; passando do limite, botão "Ver mais fotos"
                   abre o resto numa grade embaixo (#galeria-panel)

   Clicar em qualquer foto abre o visualizador (#modal-foto), que navega
   para os lados (setas / teclado / swipe) dentro do conjunto.
   ===================================================================== */

// Quantas fotos ficam na tira arrastável antes do "Ver mais fotos".
// Faixa confortável: 12–18. Mais que isso, arrastar cansa — o resto vai
// para a grade que abre embaixo.
const GALERIA_STRIP_MAX = 15;

/* ---------- 1) MOMENTOS ---------- */
function fotoTile(foto, extraClass, reveal = true) {
  const legenda = foto.legenda || '';
  return `
    <figure class="${extraClass}" tabindex="0" role="button"${reveal ? ' data-reveal' : ''}
            aria-label="Ampliar${legenda ? ': ' + escapeHtml(legenda) : ' imagem'}"
            data-src="${escapeHtml(foto.src || '')}" data-legenda="${escapeHtml(legenda)}">
      <div class="frame">
        <img src="${escapeHtml(foto.src || '')}" alt="${escapeHtml(legenda)}" data-fallback-text="Foto em breve">
      </div>
      ${legenda ? `<figcaption class="legenda">${escapeHtml(legenda)}</figcaption>` : ''}
    </figure>`;
}

function renderMuseuBloco(bloco, index) {
  const reverse = index % 2 === 1;
  const fotos = (bloco.fotos || []).slice(0, 3).map(f => fotoTile(f, 'museu-foto')).join('');
  const paragrafos = String(bloco.texto || '').split(/\n\n+/).map(p => p.trim()).filter(Boolean);

  return `
    <article class="museu-bloco ${reverse ? 'reverse' : ''}">
      <div class="museu-depoimento" data-reveal>
        ${bloco.momento ? `<div class="museu-era">${escapeHtml(bloco.momento)}</div>` : ''}
        ${bloco.titulo ? `<h2 class="museu-titulo">${escapeHtml(bloco.titulo)}</h2>` : ''}
        <div class="museu-texto">${paragrafos.map(p => `<p>${escapeHtml(p)}</p>`).join('')}</div>
      </div>

      <div class="museu-fotos">${fotos}</div>
    </article>`;
}

function renderMuseu() {
  const mount = document.getElementById('museu-galeria');
  if (!mount) return;
  const blocos = SITE_DATA.museu || [];
  mount.innerHTML = blocos.length
    ? blocos.map(renderMuseuBloco).join('')
    : `<p class="museu-vazio">Os momentos estão sendo selecionados.</p>`;
}

/* ---------- 2) GALERIA (gestões passadas) ---------- */
// src terminando em .mp4/.webm/.mov = vídeo (card com ícone de play)
function isVideo(src) { return /\.(mp4|webm|mov)(\?|#|$)/i.test(src || ''); }

function galeriaCard(foto, index, { grade = false } = {}) {
  const legenda = foto.legenda || '';
  const formato = (foto.formato || 'paisagem').toLowerCase();
  const cls = ['galeria-foto', `fmt-${formato}`];
  if (legenda) cls.push('com-legenda');
  if (grade) cls.push('na-grade');
  const video = isVideo(foto.src);
  if (video) cls.push('is-video');
  // #t=0.1 faz o navegador mostrar o primeiro quadro como capa
  const midia = video
    ? `<video src="${escapeHtml(foto.src)}#t=0.1" muted playsinline preload="metadata" draggable="false"></video>
        <span class="galeria-play" aria-hidden="true"></span>`
    : `<img src="${escapeHtml(foto.src || '')}" alt="${escapeHtml(legenda)}" data-fallback-text="" draggable="false">`;
  return `
    <figure class="${cls.join(' ')}" tabindex="0" role="button"${grade ? '' : ' data-reveal'}
            data-index="${index}"
            aria-label="${video ? 'Assistir vídeo' : 'Ampliar'}${legenda ? ': ' + escapeHtml(legenda) : (video ? '' : ' foto')}">
      <div class="frame">
        ${midia}
      </div>
      ${legenda ? `<figcaption class="legenda">${escapeHtml(legenda)}</figcaption>` : ''}
    </figure>`;
}

// A tira do início mostra uma mistura: agrupa as fotos pela legenda (na
// ordem em que aparecem no data.js) e vai pegando uma de cada grupo,
// revezando, até encher GALERIA_STRIP_MAX. Assim várias fotos do mesmo
// momento (ex.: 11 da quadra em 2002) não tomam a tira inteira.
// A grade do "Ver mais fotos" continua na ordem organizada do data.js.
// Devolve os índices originais (o zoom navega a lista completa).
function galeriaMisturada(fotos) {
  const grupos = new Map();
  fotos.forEach((f, i) => {
    const chave = f.legenda || `__sem-legenda-${i}`;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(i);
  });
  const filas = Array.from(grupos.values());
  const escolhidos = [];
  for (let rodada = 0; escolhidos.length < GALERIA_STRIP_MAX; rodada++) {
    let pegou = false;
    for (const fila of filas) {
      if (rodada < fila.length) {
        escolhidos.push(fila[rodada]);
        pegou = true;
        if (escolhidos.length >= GALERIA_STRIP_MAX) break;
      }
    }
    if (!pegou) break;
  }
  return espalhar(escolhidos);
}

// Embaralha de forma fixa (sempre a mesma ordem) espalhando o que estava
// vizinho no data.js: pula de "passo" em "passo" (~metade da lista). Assim
// as fotos novas, que costumam entrar juntas no começo (quadra, jornal...),
// ficam intercaladas com as antigas em vez de grudadas no início da tira.
function espalhar(lista) {
  const n = lista.length;
  if (n < 4) return lista;
  const mdc = (a, b) => (b ? mdc(b, a % b) : a);
  let passo = Math.floor(n / 2);
  while (passo > 1 && mdc(passo, n) !== 1) passo--;
  return lista.map((_, j) => lista[(j * passo) % n]);
}

let galeriaAberta = false;

function renderGaleria() {
  const strip = document.getElementById('galeria-strip');
  if (!strip) return;
  const fotos = SITE_DATA.galeria || [];

  strip.innerHTML = fotos.length
    ? galeriaMisturada(fotos).map(i => galeriaCard(fotos[i], i)).join('')
    : `<p class="museu-vazio">As fotos das gestões passadas estão sendo reunidas.</p>`;
  initImageFallback(strip);

  const btn = document.getElementById('galeria-mais');
  if (btn) btn.hidden = fotos.length <= GALERIA_STRIP_MAX;
}

function toggleGaleriaMais() {
  const panel = document.getElementById('galeria-panel');
  const grid = document.getElementById('galeria-grid');
  const btn = document.getElementById('galeria-mais');
  if (!panel || !grid || !btn) return;

  galeriaAberta = !galeriaAberta;

  if (galeriaAberta) {
    const fotos = SITE_DATA.galeria || [];
    grid.innerHTML = fotos.map((f, i) => galeriaCard(f, i, { grade: true })).join('');
    initImageFallback(grid);
    panel.hidden = false;
    btn.textContent = 'Ver menos';
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } else {
    panel.hidden = true;
    btn.textContent = 'Ver mais fotos';
  }
}

/* tira arrastável (mouse / touch) + setas + dica de "tem mais" */
function initGaleriaScroller() {
  const strip = document.getElementById('galeria-strip');
  const scroller = strip && strip.closest('.galeria-scroller');
  if (!strip || !scroller) return;

  let down = false, startX = 0, startLeft = 0, moved = false;

  strip.addEventListener('pointerdown', (e) => {
    down = true; moved = false;
    startX = e.clientX; startLeft = strip.scrollLeft;
    strip.classList.add('dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 4) moved = true;
    strip.scrollLeft = startLeft - dx;
  });
  window.addEventListener('pointerup', () => {
    down = false;
    strip.classList.remove('dragging');
  });
  // se arrastou, não abre o zoom no "click" que vem em seguida
  strip.addEventListener('click', (e) => {
    if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; }
  }, true);

  const step = () => Math.max(260, strip.clientWidth * 0.82);
  const prev = scroller.querySelector('.galeria-prev');
  const next = scroller.querySelector('.galeria-next');
  if (prev) prev.addEventListener('click', () => strip.scrollBy({ left: -step(), behavior: 'smooth' }));
  if (next) next.addEventListener('click', () => strip.scrollBy({ left: step(), behavior: 'smooth' }));

  const update = () => {
    const max = strip.scrollWidth - strip.clientWidth - 2;
    scroller.classList.toggle('no-scroll', strip.scrollWidth <= strip.clientWidth + 2);
    scroller.classList.toggle('at-start', strip.scrollLeft <= 2);
    scroller.classList.toggle('at-end', strip.scrollLeft >= max);
  };
  strip.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
}

/* ---------- Visualizador (lightbox) com navegação lateral ---------- */
let lbItems = [];
let lbIndex = 0;

function lbRender() {
  const overlay = document.getElementById('modal-foto');
  const item = lbItems[lbIndex];
  if (!overlay || !item) return;

  overlay.querySelector('.modal-box').classList.toggle('is-doc', item.doc === '1');

  const frame = overlay.querySelector('.foto-modal-frame');
  const placeholder = '<div class="foto-modal-ph" aria-hidden="true"></div>';
  if (item.src && isVideo(item.src)) {
    frame.innerHTML = `<video src="${escapeHtml(item.src)}" controls autoplay playsinline></video>`;
  } else if (item.src) {
    frame.innerHTML = `<img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.legenda)}">`;
    const img = frame.querySelector('img');
    // se a foto ainda não existe (placeholder), cai no ícone em vez de imagem quebrada
    img.addEventListener('error', () => { frame.innerHTML = placeholder; }, { once: true });
  } else {
    frame.innerHTML = placeholder;
  }

  const legendaEl = overlay.querySelector('.foto-modal-legenda');
  legendaEl.textContent = item.legenda || '';
  legendaEl.hidden = !item.legenda;

  const many = lbItems.length > 1;
  const countEl = overlay.querySelector('.foto-modal-count');
  countEl.textContent = many ? `${lbIndex + 1} / ${lbItems.length}` : '';
  countEl.hidden = !many;
  overlay.querySelectorAll('.lb-nav').forEach(b => { b.hidden = !many; });
}

function lbStep(dir) {
  if (lbItems.length < 2) return;
  lbIndex = (lbIndex + dir + lbItems.length) % lbItems.length;
  lbRender();
}

function openLightbox(items, index) {
  lbItems = items;
  lbIndex = Math.max(0, Math.min(index, items.length - 1));
  lbRender();
  openModal(document.getElementById('modal-foto'));
}

function openLightboxFromCard(card) {
  // Galeria: navega a lista inteira (mesmo as fotos que ainda não estão na tela)
  if (card.matches('.galeria-foto')) {
    const fotos = SITE_DATA.galeria || [];
    openLightbox(
      fotos.map(f => ({ src: f.src || '', legenda: f.legenda || '', doc: '', loaded: !!f.src })),
      Number(card.dataset.index) || 0
    );
    return;
  }

  // Momentos: navega as fotos daquele bloco
  const set = (card.closest('.museu-fotos') || document).querySelectorAll('.museu-foto');
  const cards = Array.from(set).length ? Array.from(set) : [card];
  openLightbox(
    cards.map(c => {
      const img = c.querySelector('.frame img');
      return {
        src: c.dataset.src || '',
        legenda: c.dataset.legenda || '',
        doc: c.dataset.doc || '',
        loaded: !!(img && img.complete && img.naturalWidth > 0)
      };
    }),
    cards.indexOf(card)
  );
}

function initMuseuLightbox() {
  const main = document.querySelector('.museu-main');
  const overlay = document.getElementById('modal-foto');
  if (!main || !overlay) return;
  const SEL = '.museu-foto, .galeria-foto';

  main.addEventListener('click', (e) => {
    const card = e.target.closest(SEL);
    if (card) openLightboxFromCard(card);
  });
  main.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest(SEL);
    if (!card) return;
    e.preventDefault();
    openLightboxFromCard(card);
  });

  // ao fechar o zoom, pausa o vídeo (o frame só é recriado ao trocar de item)
  new MutationObserver(() => {
    if (!overlay.classList.contains('open')) overlay.querySelectorAll('video').forEach(v => v.pause());
  }).observe(overlay, { attributes: true, attributeFilter: ['class'] });

  overlay.querySelector('.lb-prev').addEventListener('click', () => lbStep(-1));
  overlay.querySelector('.lb-next').addEventListener('click', () => lbStep(1));

  document.addEventListener('keydown', (e) => {
    if (!overlay.classList.contains('open')) return;
    if (e.key === 'ArrowLeft') lbStep(-1);
    else if (e.key === 'ArrowRight') lbStep(1);
  });

  // swipe (touch)
  let sx = null;
  const fr = overlay.querySelector('.foto-modal-frame');
  fr.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  fr.addEventListener('touchend', (e) => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 45) lbStep(dx < 0 ? 1 : -1);
    sx = null;
  }, { passive: true });
}

document.addEventListener('DOMContentLoaded', () => {
  renderMuseu();
  renderGaleria();
  initGaleriaScroller();
  initMuseuLightbox();

  const mais = document.getElementById('galeria-mais');
  if (mais) mais.addEventListener('click', toggleGaleriaMais);

  initReveal();
  initImageFallback();
});
