/* =========================================================
   ATECEDOR — Design Editorial
   Os dados vêm de dados/catalogo.json (editado pelo painel admin.html)
   ========================================================= */
(async () => {
  let LOJA, GUIA_TAMANHOS, PECAS;
  try {
    ({ loja: LOJA, guiaTamanhos: GUIA_TAMANHOS, pecas: PECAS } = await carregarCatalogo());
  } catch (e) {
    console.error(e);
    document.getElementById("grid").innerHTML = '<div class="empty"><p>Não foi possível carregar as peças agora. Atualize a página em instantes.</p></div>';
    return;
  }
  const $  = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const waLink = msg => `https://wa.me/${LOJA.whatsapp}?text=${encodeURIComponent(msg)}`;
  const ORDEM = GUIA_TAMANHOS.map(g => g.letra);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const byCod = cod => PECAS.find(p => p.cod === cod);
  const disponiveis = PECAS.filter(p => !p.vendido);

  /* ---------- Mensagens de WhatsApp ---------- */
  const MSG = {
    geral:   "Olá, Atecedor! Vim pelo site e gostaria de fazer um pedido.",
    agendar: "Olá, Atecedor! Vim pelo site e gostaria de agendar um horário de atendimento.",
    duvida:  "Olá, Atecedor! Vim pelo site e tenho uma dúvida.",
    medidas: "Olá, Atecedor! Vim pelo site e gostaria de saber as medidas de uma peça."
  };
  const linhaPeca = p => `• ${p.nome}${p.cor ? ` (${p.cor})` : ""}, tam. ${p.tam}, cód. ${p.cod}${p.preco != null ? `, ${brl(p.preco)}` : ""}`;
  const msgPeca = (p, nome) =>
    `Olá, Atecedor! ${nome ? `Aqui é a ${nome}. ` : ""}Vi esta peça no site e quero fazer o pedido:\n\n${linhaPeca(p)}\n\nAinda está disponível?`;
  const msgSelecao = itens =>
    `Olá, Atecedor! Vim pelo site e quero fazer o pedido destas peças:\n\n${itens.map(linhaPeca).join("\n")}\n\nPodem confirmar a disponibilidade?`;

  const precoHTML = p => p.preco != null
    ? `<b>${brl(p.preco)}</b>${p.precoDe ? `<s>${brl(p.precoDe)}</s>` : ""}`
    : `<b>Consulte o valor</b>`;

  /* ---------- Textos e links gerais ---------- */
  $$("[data-wa]").forEach(a => a.href = waLink(MSG[a.dataset.wa] || MSG.geral));
  $$("#igBtn, .igLink").forEach(a => a.href = LOJA.instagram);
  $("#igUser").textContent = LOJA.instagramUser;
  $$(".igUserTxt").forEach(s => s.textContent = LOJA.instagramUser);
  $("#waLabel").textContent = LOJA.whatsapp.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");
  $("#cityLabel").textContent = LOJA.cidade;
  $("#year").textContent = new Date().getFullYear();

  /* ---------- Faixa de avisos ---------- */
  (() => {
    const el = $("#notice"); let i = 0;
    el.textContent = LOJA.avisos[0];
    if (reduce || LOJA.avisos.length < 2) return;
    setInterval(() => {
      el.classList.add("out");
      setTimeout(() => { i = (i + 1) % LOJA.avisos.length; el.textContent = LOJA.avisos[i]; el.classList.remove("out"); }, 400);
    }, 4200);
  })();

  /* ---------- Cabeçalho e menu ---------- */
  const header = $("#header");
  addEventListener("scroll", () => header.classList.toggle("is-scrolled", scrollY > 8), { passive: true });
  $("#menuBtn").addEventListener("click", e => {
    const open = $("#nav").classList.toggle("open");
    e.currentTarget.setAttribute("aria-expanded", open);
  });
  $$("#nav a").forEach(a => a.addEventListener("click", () => { $("#nav").classList.remove("open"); $("#menuBtn").setAttribute("aria-expanded", "false"); }));

  /* ---------- Toast ---------- */
  let toastT;
  const toast = msg => { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2400); };

  /* ---------- Minha seleção (favoritos) ---------- */
  const KEY = "atecedor-selecao";
  let selecao = [];
  try { selecao = JSON.parse(localStorage.getItem(KEY) || "[]").filter(byCod); } catch (_) {}
  const salvar = () => { try { localStorage.setItem(KEY, JSON.stringify(selecao)); } catch (_) {} };
  const naSelecao = cod => selecao.includes(cod);

  function alternarSelecao(cod) {
    const p = byCod(cod);
    if (naSelecao(cod)) { selecao = selecao.filter(c => c !== cod); toast("Removida da sua seleção"); }
    else { selecao.push(cod); toast(`${p.nome} adicionada à sua seleção`); }
    salvar(); atualizarSelecao();
  }
  function atualizarSelecao() {
    const n = selecao.length, c = $("#selCount");
    c.hidden = !n; c.textContent = n;
    c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump");
    $$(".heart").forEach(h => {
      const on = naSelecao(h.dataset.cod);
      h.setAttribute("aria-pressed", on);
      h.setAttribute("aria-label", on ? "Remover da minha seleção" : "Adicionar à minha seleção");
    });
    if (atual) atualizarBotaoSalvar();
    renderSelecao();
  }
  function renderSelecao() {
    const itens = selecao.map(byCod).filter(Boolean);
    const list = $("#selList"), foot = $("#selFoot");
    if (!itens.length) {
      list.innerHTML = `<div class="drawer__empty"><p>Sua seleção está vazia.</p><p>Toque no coração das peças que você gostar para pedir todas de uma vez.</p><a href="#vitrine" class="btn btn--line" data-close>Ver a vitrine</a></div>`;
      foot.innerHTML = ""; return;
    }
    list.innerHTML = itens.map(p => `
      <div class="sel-item">
        <img src="${p.fotos[0]}" alt="">
        <div><b>${p.nome}</b><span>${p.cor ? p.cor + " · " : ""}Tam. ${p.tam}${p.preco != null ? ` · ${brl(p.preco)}` : ""}</span></div>
        <button class="icon-btn" data-remove="${p.cod}" aria-label="Remover ${p.nome}">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>`).join("");
    const total = itens.reduce((s, p) => s + (p.preco || 0), 0);
    foot.innerHTML = `
      <div class="drawer__total"><span>${itens.length} ${itens.length > 1 ? "peças" : "peça"}</span><b>${brl(total)}</b></div>
      <a class="btn btn--primary btn--block" href="${waLink(msgSelecao(itens))}" target="_blank" rel="noopener">Pedir todas agora</a>
      <p class="note">A disponibilidade é confirmada pelo WhatsApp antes do pagamento.</p>`;
    $$("[data-remove]", list).forEach(b => b.addEventListener("click", () => alternarSelecao(b.dataset.remove)));
  }

  /* ---------- Overlays (modais e gaveta) ---------- */
  let ultimoFoco = null;
  function abrirOverlay(el) {
    ultimoFoco = document.activeElement;
    el.hidden = false; document.body.style.overflow = "hidden";
    const f = el.querySelector("[data-close]"); f && f.focus();
  }
  function fecharOverlay(el) {
    el.hidden = true;
    if (!$$(".overlay").some(o => !o.hidden)) document.body.style.overflow = "";
    if (el.id === "pieceModal") { atual = null; if (location.hash.startsWith("#peca=")) history.replaceState(null, "", location.pathname + location.search); }
    ultimoFoco && ultimoFoco.focus && ultimoFoco.focus();
  }
  $$(".overlay").forEach(o => {
    o.addEventListener("click", e => { if (e.target === o || e.target.closest("[data-close]")) fecharOverlay(o); });
  });
  document.addEventListener("keydown", e => {
    const aberto = $$(".overlay").reverse().find(o => !o.hidden);
    if (!aberto) return;
    if (e.key === "Escape") fecharOverlay(aberto);
    if (aberto.id === "pieceModal" && e.key === "ArrowRight") irFoto(foto + 1);
    if (aberto.id === "pieceModal" && e.key === "ArrowLeft") irFoto(foto - 1);
  });
  $("#openSelection").addEventListener("click", () => abrirOverlay($("#selectionDrawer")));
  document.addEventListener("click", e => {
    if (e.target.closest("[data-open-selection]")) abrirOverlay($("#selectionDrawer"));
    if (e.target.closest("[data-open-guide]")) abrirOverlay($("#guideModal"));
  });

  /* ---------- Guia de tamanhos ---------- */
  $("#guideBody").innerHTML = GUIA_TAMANHOS.map(g => `<tr><td>${g.letra}</td><td>${g.numero}</td></tr>`).join("");

  /* ---------- Lookbook (carrossel do topo) ---------- */
  (() => {
    const itens = disponiveis.slice(0, 7);
    if (!itens.length) { $("#lookbook").hidden = true; return; }
    const stage = $("#lookStage"), info = $("#lookInfo"), count = $("#lookCount"), bar = $("#lookProgress");
    const DUR = 5000; let i = 0, timer;
    stage.innerHTML = itens.map(p => `<div class="look" data-cod="${p.cod}"><img src="${p.fotos[0]}" alt="${p.nome} ${p.cor.toLowerCase()}"></div>`).join("");
    const looks = $$(".look", stage);
    looks.forEach(l => l.addEventListener("click", () => abrirPeca(l.dataset.cod)));
    function go(n) {
      i = (n + itens.length) % itens.length;
      looks.forEach((l, k) => {
        const d = (k - i + itens.length) % itens.length;
        l.dataset.pos = d <= 2 ? d : (d === itens.length - 1 ? "gone" : "out");
        l.setAttribute("aria-hidden", d !== 0);
      });
      const p = itens[i];
      info.innerHTML = `<b>${p.nome}</b><span>${p.cor ? p.cor + " · " : ""}Tam. ${p.tam} · ${p.preco != null ? brl(p.preco) : "Consulte"}</span><br><a class="link-btn" href="${waLink(msgPeca(p))}" target="_blank" rel="noopener">Pedir agora</a>`;
      count.textContent = `${String(i + 1).padStart(2, "0")} / ${String(itens.length).padStart(2, "0")}`;
      if (!reduce) { bar.classList.remove("run"); void bar.offsetWidth; bar.style.setProperty("--dur", DUR + "ms"); bar.classList.add("run"); }
    }
    const auto = () => { if (reduce) return; clearInterval(timer); timer = setInterval(() => go(i + 1), DUR); };
    $("#lookNext").addEventListener("click", () => { go(i + 1); auto(); });
    $("#lookPrev").addEventListener("click", () => { go(i - 1); auto(); });
    swipe($("#lookbook"), () => { go(i + 1); auto(); }, () => { go(i - 1); auto(); });
    const lb = $("#lookbook");
    lb.addEventListener("mouseenter", () => { clearInterval(timer); bar.style.animationPlayState = "paused"; });
    lb.addEventListener("mouseleave", () => { bar.style.animationPlayState = ""; go(i); auto(); });
    go(0); auto();
  })();

  /* ---------- Vitrine ---------- */
  const estado = { cat: "Todas", tam: "", q: "", ordem: "destaque" };
  const tamanhos = [...new Set(PECAS.map(p => p.tam))].sort((a, b) => ORDEM.indexOf(a) - ORDEM.indexOf(b));
  const categorias = [...new Set(PECAS.map(p => p.cat))];

  // chips de tamanho
  $("#sizeChips").innerHTML = GUIA_TAMANHOS.filter(g => tamanhos.includes(g.letra))
    .map(g => `<button class="chip" data-size="${g.letra}" aria-pressed="false"><span><b>${g.letra}</b><small>${g.numero.split(" ")[0]}</small></span></button>`).join("");
  $$("#sizeChips .chip").forEach(c => c.addEventListener("click", () => {
    estado.tam = estado.tam === c.dataset.size ? "" : c.dataset.size;
    $("#sizeSel").value = estado.tam; render(); sincronizar();
    $("#vitrine").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  }));

  // categorias (cards)
  $("#cats").innerHTML = categorias.map(cat => {
    const ps = PECAS.filter(p => p.cat === cat);
    const capa = (ps.find(p => p.novo) || ps[0]).fotos[0];
    return `<button class="cat" data-cat="${cat}"><img src="${capa}" alt="" loading="lazy"><span class="cat__label"><b>${cat}</b><span>${(n => `${n} ${n === 1 ? "peça" : "peças"}`)(ps.filter(p => !p.vendido).length)}</span></span></button>`;
  }).join("");
  $$("#cats .cat").forEach(b => b.addEventListener("click", () => {
    estado.cat = b.dataset.cat; render(); sincronizar();
    $("#vitrine").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  }));

  // filtros
  $("#catFilters").innerHTML = ["Todas", ...categorias].map(c => `<button data-f="${c}" aria-pressed="${c === estado.cat}">${c}</button>`).join("");
  $$("#catFilters button").forEach(b => b.addEventListener("click", () => { estado.cat = b.dataset.f; render(); sincronizar(); }));
  $("#sizeSel").innerHTML += tamanhos.map(t => `<option value="${t}">${t}</option>`).join("");
  $("#sizeSel").addEventListener("change", e => { estado.tam = e.target.value; render(); sincronizar(); });
  $("#sortSel").addEventListener("change", e => { estado.ordem = e.target.value; render(); });
  let qT; $("#q").addEventListener("input", e => { clearTimeout(qT); qT = setTimeout(() => { estado.q = e.target.value; render(); }, 150); });

  function sincronizar() {
    $$("#catFilters button").forEach(b => b.setAttribute("aria-pressed", b.dataset.f === estado.cat));
    $$("#sizeChips .chip").forEach(c => c.setAttribute("aria-pressed", c.dataset.size === estado.tam));
  }
  const norm = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  function render() {
    const q = norm(estado.q.trim());
    let lista = PECAS.filter(p =>
      (estado.cat === "Todas" || p.cat === estado.cat) &&
      (!estado.tam || p.tam === estado.tam) &&
      (!q || norm(`${p.nome} ${p.cor} ${p.cod} ${p.cat}`).includes(q)));
    const preco = p => p.preco ?? Infinity;
    if (estado.ordem === "menor") lista.sort((a, b) => preco(a) - preco(b));
    if (estado.ordem === "maior") lista.sort((a, b) => (b.preco ?? -1) - (a.preco ?? -1));
    if (estado.ordem === "novidades") lista.sort((a, b) => (b.novo ? 1 : 0) - (a.novo ? 1 : 0));
    lista.sort((a, b) => (a.vendido ? 1 : 0) - (b.vendido ? 1 : 0));

    const filtros = [estado.cat !== "Todas" && estado.cat, estado.tam && `tamanho ${estado.tam}`, q && `“${estado.q.trim()}”`].filter(Boolean);
    $("#result").textContent = `${lista.length} ${lista.length === 1 ? "peça" : "peças"}${filtros.length ? " em " + filtros.join(", ") : ""}`;

    $("#grid").innerHTML = lista.length ? lista.map(p => {
      const off = p.precoDe && p.preco ? Math.round((1 - p.preco / p.precoDe) * 100) : 0;
      return `
      <article class="card${p.vendido ? " is-sold" : ""}">
        <div class="card__media">
          <img src="${p.fotos[0]}" alt="${p.nome} ${p.cor.toLowerCase()}" loading="lazy" width="480" height="640">
          <button class="open" data-open="${p.cod}" aria-label="Ver detalhes de ${p.nome}"></button>
          <div class="card__tags">
            ${p.vendido ? `<span class="tag">Vendida</span>` : ""}
            ${!p.vendido && p.novo ? `<span class="tag tag--new">Chegou agora</span>` : ""}
            ${!p.vendido && off ? `<span class="tag tag--sale">−${off}%</span>` : ""}
          </div>
          ${p.vendido ? "" : `<button class="heart" data-cod="${p.cod}" aria-pressed="${naSelecao(p.cod)}" aria-label="Adicionar à minha seleção"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 20.5s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.6c0 5.7-7.5 10.3-7.5 10.3z"/></svg></button>`}
        </div>
        <div class="card__body">
          <p class="card__meta">${p.cor ? p.cor + " · " : ""}Tam. ${p.tam}</p>
          <h3 class="card__name"><button data-open="${p.cod}">${p.nome}</button></h3>
          <p class="price">${precoHTML(p)}</p>
          <div class="card__cta">
            ${p.vendido
              ? `<span class="btn btn--line" aria-disabled="true">Vendida</span>`
              : `<a class="btn btn--primary" href="${waLink(msgPeca(p))}" target="_blank" rel="noopener">Pedir agora</a>`}
          </div>
        </div>
      </article>`;
    }).join("") : `<div class="empty"><p>Nenhuma peça com esses filtros agora. Peça para a gente avisar quando chegar algo no seu tamanho.</p><a class="btn btn--line" href="${waLink("Olá, Atecedor! Podem me avisar quando chegarem peças" + (estado.tam ? " no tamanho " + estado.tam : "") + "?")}" target="_blank" rel="noopener">Quero ser avisada</a></div>`;

    $$("#grid [data-open]").forEach(b => b.addEventListener("click", () => abrirPeca(b.dataset.open)));
    $$("#grid .heart").forEach(h => h.addEventListener("click", () => alternarSelecao(h.dataset.cod)));
  }

  /* ---------- Detalhe da peça ---------- */
  let atual = null, foto = 0;
  function abrirPeca(cod) {
    const p = byCod(cod); if (!p) return;
    atual = p; foto = 0;
    $("#mMeta").textContent = `${p.cat} · Cód. ${p.cod}`;
    $("#mTitle").textContent = p.nome;
    $("#mPrice").innerHTML = precoHTML(p);
    $("#mDesc").textContent = p.desc || "";
    const numero = (GUIA_TAMANHOS.find(g => g.letra === p.tam) || {}).numero;
    $("#mSpec").innerHTML = `
      <dt>Cor</dt><dd>${p.cor}</dd>
      <dt>Tamanho</dt><dd>${p.tam}${numero ? ` (veste ${numero})` : ""}</dd>
      <dt>Estado</dt><dd>${p.estado || "—"}</dd>
      <dt>Disponível</dt><dd>${p.vendido ? "Vendida" : "1 unidade"}</dd>`;
    $("#mSlides").innerHTML = p.fotos.map(f => `<img src="${f}" alt="${p.nome} ${p.cor.toLowerCase()}">`).join("");
    const varias = p.fotos.length > 1;
    $("#mThumbs").innerHTML = varias ? p.fotos.map((f, i) => `<button data-i="${i}" aria-label="Foto ${i + 1}"><img src="${f}" alt=""></button>`).join("") : "";
    $$("#mThumbs button").forEach(b => b.addEventListener("click", () => irFoto(+b.dataset.i)));
    $("#mPrev").hidden = $("#mNext").hidden = !varias;
    const buy = $("#mBuy");
    buy.setAttribute("aria-disabled", !!p.vendido);
    buy.textContent = p.vendido ? "Peça vendida" : "Pedir agora";
    const link = () => buy.href = waLink(msgPeca(p, $("#mName").value.trim()));
    $("#mName").oninput = link; link();
    $("#mSave").hidden = !!p.vendido;
    atualizarBotaoSalvar();
    irFoto(0);
    history.replaceState(null, "", `#peca=${p.cod}`);
    if ($("#pieceModal").hidden) abrirOverlay($("#pieceModal"));
  }
  function atualizarBotaoSalvar() {
    const on = naSelecao(atual.cod), b = $("#mSave");
    b.textContent = on ? "Na sua seleção ✓" : "Adicionar à minha seleção";
    b.classList.toggle("is-on", on);
  }
  function irFoto(n) {
    if (!atual) return;
    foto = (n + atual.fotos.length) % atual.fotos.length;
    $("#mSlides").style.transform = `translateX(-${foto * 100}%)`;
    $$("#mThumbs button").forEach((b, i) => b.setAttribute("aria-current", i === foto));
  }
  $("#mPrev").addEventListener("click", () => irFoto(foto - 1));
  $("#mNext").addEventListener("click", () => irFoto(foto + 1));
  $("#mSave").addEventListener("click", () => atual && alternarSelecao(atual.cod));
  $("#mShare").addEventListener("click", async () => {
    const url = location.href.split("#")[0] + "#peca=" + atual.cod;
    try { await navigator.clipboard.writeText(url); toast("Link copiado"); }
    catch (_) { prompt("Copie o link da peça:", url); }
  });
  swipe($(".modal__gallery"), () => irFoto(foto + 1), () => irFoto(foto - 1));

  /* ---------- Instagram ---------- */
  $("#igGrid").innerHTML = PECAS.slice(0, 6).map(p => `<a href="${LOJA.instagram}" target="_blank" rel="noopener" aria-label="Ver ${p.nome} no Instagram"><img src="${p.fotos[0]}" alt="" loading="lazy"></a>`).join("");

  /* ---------- Swipe ---------- */
  function swipe(el, esquerda, direita) {
    let x0 = null, y0 = null;
    el.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener("touchend", e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) (dx < 0 ? esquerda : direita)();
      x0 = null;
    });
  }

  /* ---------- Início ---------- */
  render(); atualizarSelecao();
  const m = location.hash.match(/^#peca=(\w+)/);
  if (m) abrirPeca(m[1]);
})();
