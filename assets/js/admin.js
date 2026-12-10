/* =========================================================
   ATECEDOR — Painel da loja
   - A chave do GitHub fica guardada só neste aparelho, criptografada
     com a senha (PBKDF2 + AES-GCM). A senha nunca sai do aparelho.
   - Cada alteração vira um "commit" no repositório; o GitHub Pages
     publica o site atualizado em cerca de 1 minuto.
   ========================================================= */
(() => {
  "use strict";

  const $  = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const CHAVE_LOCAL = "atecedor-painel";
  const ITERACOES = 310000;
  const BLOQUEIO_MIN = 20;          // bloqueia após 20 min sem uso
  const API = "https://api.github.com";
  const OFFLINE_CAB = "/* Cópia automática do catalogo.json — usada só ao abrir o site direto do computador (sem servidor). Não edite. */\nwindow.CATALOGO_OFFLINE = ";

  /* ================== Criptografia ================== */
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  async function derivar(senha, salt) {
    const base = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITERACOES, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function cifrar(texto, senha) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await derivar(senha, salt);
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(texto));
    return { salt: b64(salt), iv: b64(iv), ct: b64(ct) };
  }
  async function decifrar(cofre, senha) {
    const k = await derivar(senha, unb64(cofre.salt));
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(cofre.iv) }, k, unb64(cofre.ct));
    return dec.decode(pt);
  }

  const lerLocal = () => { try { return JSON.parse(localStorage.getItem(CHAVE_LOCAL)); } catch (_) { return null; } };
  const gravarLocal = v => localStorage.setItem(CHAVE_LOCAL, JSON.stringify(v));
  const apagarLocal = () => localStorage.removeItem(CHAVE_LOCAL);

  /* ================== Sessão ================== */
  let sessao = null;       // { token, repo:{owner,repo,branch} } — só na memória
  let catalogo = null;     // dados atuais
  let headSha = null;      // commit atual (para mostrar fotos recém-enviadas)

  /* ================== GitHub ================== */
  async function gh(caminho, { method = "GET", body, raw = false } = {}) {
    const { owner, repo } = sessao.repo;
    const r = await fetch(`${API}/repos/${owner}/${repo}${caminho}`, {
      method,
      headers: {
        Authorization: `Bearer ${sessao.token}`,
        Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store"
    });
    if (!r.ok) {
      const e = new Error(`GitHub ${r.status}`); e.status = r.status;
      try { e.detalhe = (await r.json()).message; } catch (_) {}
      throw e;
    }
    if (r.status === 204) return null;
    return raw ? r.text() : r.json();
  }
  const refAtual = async () => (await gh(`/git/ref/heads/${encodeURIComponent(sessao.repo.branch)}`)).object.sha;
  const lerCatalogoEm = async sha => JSON.parse(await gh(`/contents/dados/catalogo.json?ref=${sha}`, { raw: true }));

  /**
   * Publica uma alteração em um único commit.
   * mutar(dados) recebe o catálogo MAIS RECENTE do repositório e o altera.
   * novasFotos: [{ path, base64 }]   apagar: [path]
   */
  async function publicar(mensagem, mutar, novasFotos = [], apagar = []) {
    const blobs = [];
    for (const f of novasFotos) {
      const b = await gh("/git/blobs", { method: "POST", body: { content: f.base64, encoding: "base64" } });
      blobs.push({ path: f.path, mode: "100644", type: "blob", sha: b.sha });
    }
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const head = await refAtual();
      const commit = await gh(`/git/commits/${head}`);
      const dados = await lerCatalogoEm(head);
      mutar(dados);
      dados.atualizadoEm = new Date().toISOString();
      const arvore = [
        ...blobs,
        { path: "dados/catalogo.json", mode: "100644", type: "blob", content: JSON.stringify(dados, null, 2) + "\n" },
        { path: "dados/catalogo-offline.js", mode: "100644", type: "blob", content: OFFLINE_CAB + JSON.stringify(dados) + ";\n" },
        ...apagar.map(path => ({ path, mode: "100644", type: "blob", sha: null }))
      ];
      let tree;
      try { tree = await gh("/git/trees", { method: "POST", body: { base_tree: commit.tree.sha, tree: arvore } }); }
      catch (e) {
        if (e.status === 422 && apagar.length) { apagar = []; tentativa--; continue; } // foto já não existia
        throw e;
      }
      const novo = await gh("/git/commits", { method: "POST", body: { message: mensagem, tree: tree.sha, parents: [head] } });
      try {
        await gh(`/git/refs/heads/${encodeURIComponent(sessao.repo.branch)}`, { method: "PATCH", body: { sha: novo.sha } });
        catalogo = dados; headSha = novo.sha;
        return dados;
      } catch (e) {
        if (e.status === 422 || e.status === 409) continue; // alguém salvou ao mesmo tempo: tenta de novo
        throw e;
      }
    }
    throw new Error("Não foi possível salvar agora. Tente de novo.");
  }

  function urlFoto(path) {
    if (!path) return "";
    if (path.startsWith("data:")) return path;
    const { owner, repo } = sessao.repo;
    return `https://raw.githubusercontent.com/${owner}/${repo}/${headSha}/${path.split("/").map(encodeURIComponent).join("/")}`;
  }

  function mensagemErro(e) {
    if (e.status === 401) return "A chave de acesso não é válida ou venceu. Peça para ativar o aparelho de novo com uma chave nova.";
    if (e.status === 403) return "A chave não tem permissão para alterar o site (precisa de “Contents: Read and write”).";
    if (e.status === 404) return "Repositório ou catálogo não encontrado. Confira a conta, o nome do repositório e se a chave tem acesso a ele.";
    if (!navigator.onLine) return "Sem internet. Confira a conexão e tente de novo.";
    return e.message || "Algo deu errado. Tente de novo.";
  }

  /* ================== Interface: utilidades ================== */
  let toastT;
  function toast(msg, erro = false) {
    const t = $("#toast"); t.textContent = msg; t.classList.toggle("erro", erro); t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), erro ? 6000 : 3500);
  }
  function ocupado(txt) { $("#busyTxt").textContent = txt; $("#busy").hidden = !txt; }
  function confirmar(titulo, texto, rotulo = "Confirmar") {
    return new Promise(ok => {
      $("#cfTitulo").textContent = titulo; $("#cfTexto").textContent = texto; $("#cfSim").textContent = rotulo;
      const m = $("#modalConfirma"); m.hidden = false; $("#cfNao").focus();
      const fim = v => { m.hidden = true; $("#cfSim").onclick = $("#cfNao").onclick = null; ok(v); };
      $("#cfSim").onclick = () => fim(true); $("#cfNao").onclick = () => fim(false);
    });
  }
  function mostrar(tela) {
    ["telaAtivar", "telaEntrar", "telaPainel"].forEach(id => $("#" + id).hidden = id !== tela);
    const foco = { telaAtivar: "#atToken", telaEntrar: "#enSenha" }[tela];
    if (foco) setTimeout(() => $(foco).focus(), 50);
  }
  const paraNumero = s => {
    const t = String(s || "").trim().replace(/[R$\s]/g, "");
    if (!t) return null;
    const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
  };
  const paraTexto = n => n == null ? "" : n.toFixed(2).replace(".", ",");

  /* ================== Ativar aparelho ================== */
  $("#formAtivar").addEventListener("submit", async e => {
    e.preventDefault();
    const erro = $("#atErro"); erro.textContent = "";
    const token = $("#atToken").value.trim();
    const repo = { owner: $("#atOwner").value.trim(), repo: $("#atRepo").value.trim(), branch: $("#atBranch").value.trim() || "main" };
    const s1 = $("#atSenha").value, s2 = $("#atSenha2").value;
    if (!token) return erro.textContent = "Cole a chave de acesso do GitHub.";
    if (!repo.owner || !repo.repo) return erro.textContent = "Informe a conta e o repositório.";
    if (s1.length < 8) return erro.textContent = "A senha precisa ter pelo menos 8 caracteres.";
    if (s1 !== s2) return erro.textContent = "As senhas não são iguais.";
    ocupado("Verificando a chave…");
    try {
      sessao = { token, repo };
      headSha = await refAtual();
      catalogo = await lerCatalogoEm(headSha);
      ocupado("Protegendo com a sua senha…");
      gravarLocal({ v: 1, repo, cofre: await cifrar(JSON.stringify({ token }), s1) });
      $("#formAtivar").reset();
      entrarNoPainel();
      toast("Aparelho ativado. Pronto para usar!");
    } catch (err) {
      sessao = null;
      erro.textContent = mensagemErro(err);
    } finally { ocupado(""); }
  });

  /* ================== Entrar ================== */
  let falhas = 0;
  $("#formEntrar").addEventListener("submit", async e => {
    e.preventDefault();
    const erro = $("#enErro"); erro.textContent = "";
    const local = lerLocal(); if (!local) return mostrar("telaAtivar");
    const senha = $("#enSenha").value;
    if (!senha) return erro.textContent = "Digite a senha.";
    ocupado("Entrando…");
    try {
      const { token } = JSON.parse(await decifrar(local.cofre, senha));
      sessao = { token, repo: local.repo };
      falhas = 0;
    } catch (_) {
      falhas++;
      const espera = Math.min(30, 2 ** falhas);   // atrasa tentativas seguidas
      ocupado("");
      erro.textContent = `Senha incorreta. Aguarde ${espera}s para tentar de novo.`;
      const b = $("#formEntrar button"); b.disabled = true; setTimeout(() => b.disabled = false, espera * 1000);
      return;
    }
    try {
      ocupado("Carregando peças…");
      headSha = await refAtual();
      catalogo = await lerCatalogoEm(headSha);
      $("#formEntrar").reset();
      entrarNoPainel();
    } catch (err) {
      erro.textContent = mensagemErro(err);
      sessao = null;
    } finally { ocupado(""); }
  });

  $("#btnResetar").addEventListener("click", async () => {
    if (await confirmar("Desconectar este aparelho?", "A chave guardada aqui será apagada. Para usar o painel de novo, será preciso ativar o aparelho com a chave do GitHub. Nenhuma peça do site é apagada.", "Desconectar")) {
      apagarLocal(); sessao = null; mostrar("telaAtivar");
    }
  });

  /* ================== Bloqueio por inatividade ================== */
  let inativoT;
  function marcarAtividade() {
    clearTimeout(inativoT);
    if (sessao) inativoT = setTimeout(() => bloquear("Painel bloqueado por inatividade."), BLOQUEIO_MIN * 60000);
  }
  ["click", "keydown", "touchstart"].forEach(ev => addEventListener(ev, marcarAtividade, { passive: true }));
  function bloquear(msg) {
    sessao = null; catalogo = null; headSha = null;
    $$(".sheet").forEach(s => s.hidden = true);
    mostrar(lerLocal() ? "telaEntrar" : "telaAtivar");
    if (msg) toast(msg);
  }

  /* ================== Painel ================== */
  let filtro = "todas";
  function entrarNoPainel() {
    mostrar("telaPainel");
    preencherLoja();
    renderLista();
    marcarAtividade();
  }

  // Abas
  $$(".tabs button").forEach(b => b.addEventListener("click", () => {
    $$(".tabs button").forEach(x => x.setAttribute("aria-selected", x === b));
    $("#abaPecas").hidden = b.dataset.tab !== "pecas";
    $("#abaLoja").hidden = b.dataset.tab !== "loja";
  }));

  // Menu
  $("#btnMenu").addEventListener("click", e => {
    e.stopPropagation();
    const m = $("#menu"); m.hidden = !m.hidden; $("#btnMenu").setAttribute("aria-expanded", !m.hidden);
  });
  document.addEventListener("click", () => { $("#menu").hidden = true; $("#btnMenu").setAttribute("aria-expanded", "false"); });
  $("#menu").addEventListener("click", async e => {
    const acao = e.target.closest("[data-acao]")?.dataset.acao; if (!acao) return;
    if (acao === "senha") { $("#formSenha").reset(); $("#snErro").textContent = ""; $("#modalSenha").hidden = false; $("#snAtual").focus(); }
    if (acao === "bloquear") bloquear("Painel bloqueado.");
    if (acao === "recarregar") {
      ocupado("Carregando…");
      try { headSha = await refAtual(); catalogo = await lerCatalogoEm(headSha); preencherLoja(); renderLista(); toast("Dados atualizados."); }
      catch (err) { toast(mensagemErro(err), true); } finally { ocupado(""); }
    }
    if (acao === "desconectar" && await confirmar("Desconectar este aparelho?", "A chave guardada aqui será apagada e o painel vai pedir uma nova ativação. Nenhuma peça do site é apagada.", "Desconectar")) {
      apagarLocal(); bloquear("Aparelho desconectado.");
    }
  });

  // Lista de peças
  $("#busca").addEventListener("input", renderLista);
  $$(".seg button").forEach(b => b.addEventListener("click", () => {
    filtro = b.dataset.f; $$(".seg button").forEach(x => x.setAttribute("aria-pressed", x === b)); renderLista();
  }));

  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  function renderLista() {
    const pecas = catalogo.pecas || [];
    const disp = pecas.filter(p => !p.vendido).length;
    $("#resumo").textContent = `${pecas.length} ${pecas.length === 1 ? "peça" : "peças"} · ${disp} ${disp === 1 ? "disponível" : "disponíveis"}`;
    const q = norm($("#busca").value);
    const lista = pecas.filter(p =>
      (filtro === "todas" || (filtro === "vendidas" ? p.vendido : !p.vendido)) &&
      (!q || norm(`${p.nome} ${p.cor} ${p.cod} ${p.cat}`).includes(q)));
    if (!lista.length) {
      $("#lista").innerHTML = `<li class="vazio">${pecas.length ? "Nenhuma peça encontrada." : "Nenhuma peça cadastrada ainda. Toque em “Nova peça” para começar."}</li>`;
      return;
    }
    $("#lista").innerHTML = lista.map(p => `
      <li class="item${p.vendido ? " is-sold" : ""}">
        <img src="${esc(urlFoto(p.fotos?.[0]))}" alt="" loading="lazy">
        <div>
          <p class="item__name">${esc(p.nome)}</p>
          <p class="item__meta">${esc(p.cod)} · ${esc(p.cat)} · Tam. ${esc(p.tam)}${p.cor ? " · " + esc(p.cor) : ""}</p>
          <p class="item__price">${p.preco != null ? brl(p.preco) : "Consulte o valor"}${p.precoDe ? `<s>${brl(p.precoDe)}</s>` : ""}</p>
          <div class="badges">${p.vendido ? '<span class="badge badge--sold">Vendida</span>' : ""}${p.novo && !p.vendido ? '<span class="badge badge--new">Chegou agora</span>' : ""}</div>
        </div>
        <div class="item__actions">
          <button class="btn btn--line" data-vender="${esc(p.cod)}">${p.vendido ? "Voltar à venda" : "Marcar vendida"}</button>
          <button class="btn btn--primary" data-editar="${esc(p.cod)}">Editar</button>
          <button class="icon-btn" data-excluir="${esc(p.cod)}" aria-label="Excluir ${esc(p.nome)}">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>
          </button>
        </div>
      </li>`).join("");
  }

  $("#lista").addEventListener("click", async e => {
    const ed = e.target.closest("[data-editar]"), vd = e.target.closest("[data-vender]"), ex = e.target.closest("[data-excluir]");
    if (ed) abrirEditor(ed.dataset.editar);
    if (vd) {
      const cod = vd.dataset.vender, p = catalogo.pecas.find(x => x.cod === cod); const vender = !p.vendido;
      ocupado(vender ? "Marcando como vendida…" : "Voltando para a vitrine…");
      try {
        await publicar(`${vender ? "Vendida" : "De volta à venda"}: ${p.nome} (${cod})`, d => {
          const x = d.pecas.find(y => y.cod === cod); if (x) x.vendido = vender;
        });
        renderLista(); toast("Salvo! O site atualiza em cerca de 1 minuto.");
      } catch (err) { toast(mensagemErro(err), true); } finally { ocupado(""); }
    }
    if (ex) {
      const cod = ex.dataset.excluir, p = catalogo.pecas.find(x => x.cod === cod);
      if (!await confirmar("Excluir esta peça?", `“${p.nome}” sai do site, junto com as fotos. Se a peça só foi vendida, prefira “Marcar vendida”.`, "Excluir")) return;
      ocupado("Excluindo…");
      try {
        const usadasPorOutras = new Set(catalogo.pecas.filter(x => x.cod !== cod).flatMap(x => x.fotos || []));
        const apagar = (p.fotos || []).filter(f => f.startsWith("img/pecas/") && !usadasPorOutras.has(f));
        await publicar(`Excluída: ${p.nome} (${cod})`, d => { d.pecas = d.pecas.filter(y => y.cod !== cod); }, [], apagar);
        renderLista(); toast("Peça excluída. O site atualiza em cerca de 1 minuto.");
      } catch (err) { toast(mensagemErro(err), true); } finally { ocupado(""); }
    }
  });

  /* ================== Editor de peça ================== */
  let editando = null;    // cod ou null (nova)
  let fotosEd = [];       // [{ path } | { nova:true, base64, preview }]

  function abrirEditor(cod) {
    editando = cod || null;
    const p = cod ? catalogo.pecas.find(x => x.cod === cod) : null;
    $("#edTitulo").textContent = p ? `Editar ${p.cod}` : "Nova peça";
    $("#edErro").textContent = "";
    const guia = catalogo.guiaTamanhos || [];
    $("#edTam").innerHTML = `<option value="">Escolha</option>` + guia.map(g => `<option value="${esc(g.letra)}">${esc(g.letra)} (${esc(g.numero)})</option>`).join("");
    $("#listaCats").innerHTML = [...new Set(catalogo.pecas.map(x => x.cat))].map(c => `<option value="${esc(c)}">`).join("");
    $("#edNome").value = p?.nome || "";
    $("#edCor").value = p?.cor || "";
    $("#edCat").value = p?.cat || "";
    $("#edTam").value = p?.tam || "";
    $("#edEstado").value = p?.estado || "Seminovo";
    $("#edPreco").value = paraTexto(p?.preco);
    $("#edPrecoDe").value = paraTexto(p?.precoDe);
    $("#edDesc").value = p?.desc || "";
    $("#edNovo").checked = p ? !!p.novo : true;
    $("#edVendido").checked = !!p?.vendido;
    fotosEd = (p?.fotos || []).map(path => ({ path }));
    renderFotos();
    $("#editor").hidden = false;
    $("#edNome").focus();
  }
  $("#btnNova").addEventListener("click", () => abrirEditor(null));
  function fecharEditor() { $("#editor").hidden = true; editando = null; fotosEd = []; }
  $$("#editor [data-fechar]").forEach(b => b.addEventListener("click", fecharEditor));

  function renderFotos() {
    $("#edFotos").innerHTML = fotosEd.map((f, i) => `
      <div class="foto">
        <img src="${esc(f.nova ? f.preview : urlFoto(f.path))}" alt="Foto ${i + 1}">
        ${i === 0 ? '<span class="foto__capa">Capa</span>' : ""}
        <div class="foto__acoes">
          ${i > 0 ? `<button type="button" data-capa="${i}" aria-label="Usar como capa" title="Usar como capa"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg></button>` : "<span></span>"}
          <button type="button" data-tirar="${i}" aria-label="Remover foto" title="Remover foto"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </div>
      </div>`).join("");
  }
  $("#edFotos").addEventListener("click", e => {
    const c = e.target.closest("[data-capa]"), t = e.target.closest("[data-tirar]");
    if (c) { const [f] = fotosEd.splice(+c.dataset.capa, 1); fotosEd.unshift(f); renderFotos(); }
    if (t) { fotosEd.splice(+t.dataset.tirar, 1); renderFotos(); }
  });

  // Reduz a foto no próprio aparelho antes de enviar (máx. 1400px, JPEG)
  async function comprimir(arquivo) {
    const url = URL.createObjectURL(arquivo);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const max = 1400, s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL("image/jpeg", 0.82);
      return { nova: true, preview: dataUrl, base64: dataUrl.split(",")[1] };
    } finally { URL.revokeObjectURL(url); }
  }
  $("#edArquivo").addEventListener("change", async e => {
    const arquivos = [...e.target.files]; e.target.value = "";
    if (!arquivos.length) return;
    ocupado("Preparando fotos…");
    try {
      for (const a of arquivos) {
        try { fotosEd.push(await comprimir(a)); }
        catch (_) { toast(`Não foi possível abrir “${a.name}”. Tente outra foto (JPG ou PNG).`, true); }
      }
      renderFotos();
    } finally { ocupado(""); }
  });

  function proximoCodigo(pecas) {
    const n = pecas.map(p => parseInt(String(p.cod).replace(/\D/g, ""), 10) || 0);
    return "AT" + String(Math.max(0, ...n) + 1).padStart(3, "0");
  }

  $("#formPeca").addEventListener("submit", async e => {
    e.preventDefault();
    const erro = $("#edErro"); erro.textContent = "";
    const nome = $("#edNome").value.trim(), cat = $("#edCat").value.trim(), tam = $("#edTam").value;
    const preco = paraNumero($("#edPreco").value), precoDe = paraNumero($("#edPrecoDe").value);
    if (!fotosEd.length) return erro.textContent = "Adicione pelo menos uma foto.";
    if (!nome) return erro.textContent = "Dê um nome para a peça.";
    if (!cat) return erro.textContent = "Escolha ou escreva uma categoria.";
    if (!tam) return erro.textContent = "Escolha o tamanho.";
    if (Number.isNaN(preco) || Number.isNaN(precoDe)) return erro.textContent = "Confira os preços. Use só números, por exemplo 79,90.";
    if (preco != null && precoDe != null && precoDe <= preco) return erro.textContent = "O preço antigo precisa ser maior que o preço atual (ou deixe vazio).";

    const original = editando ? catalogo.pecas.find(x => x.cod === editando) : null;
    const cod = editando || proximoCodigo(catalogo.pecas);
    const carimbo = Date.now().toString(36);
    const novas = [];
    const fotos = fotosEd.map((f, i) => {
      if (!f.nova) return f.path;
      const path = `img/pecas/${cod.toLowerCase()}-${carimbo}-${i + 1}.jpg`;
      novas.push({ path, base64: f.base64 });
      return path;
    });
    const usadasPorOutras = new Set(catalogo.pecas.filter(x => x.cod !== cod).flatMap(x => x.fotos || []));
    const apagar = (original?.fotos || []).filter(f => !fotos.includes(f) && f.startsWith("img/pecas/") && !usadasPorOutras.has(f));

    const peca = {
      cod, nome, cor: $("#edCor").value.trim(), cat, tam,
      precoDe: precoDe ?? null, preco: preco ?? null,
      novo: $("#edNovo").checked, vendido: $("#edVendido").checked,
      fotos, estado: $("#edEstado").value, desc: $("#edDesc").value.trim()
    };

    ocupado(novas.length ? `Enviando ${novas.length} ${novas.length === 1 ? "foto" : "fotos"}…` : "Salvando…");
    try {
      await publicar(`${editando ? "Editada" : "Nova peça"}: ${nome} (${cod})`, d => {
        d.pecas = d.pecas || [];
        if (!editando && d.pecas.some(x => x.cod === cod)) peca.cod = proximoCodigo(d.pecas); // código ocupado em outro aparelho
        const i = d.pecas.findIndex(x => x.cod === peca.cod);
        if (i >= 0) d.pecas[i] = peca; else d.pecas.unshift(peca);
      }, novas, apagar);
      fecharEditor(); renderLista();
      toast(`${editando ? "Peça atualizada" : "Peça publicada"}! O site atualiza em cerca de 1 minuto.`);
    } catch (err) { erro.textContent = mensagemErro(err); }
    finally { ocupado(""); }
  });

  /* ================== Dados da loja ================== */
  function preencherLoja() {
    const l = catalogo.loja || {};
    const w = String(l.whatsapp || "").replace(/^55/, "");
    $("#ljWhats").value = w.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");
    $("#ljInsta").value = l.instagram || "";
    $("#ljInstaUser").value = l.instagramUser || "";
    $("#ljCidade").value = l.cidade || "";
    $("#ljAvisos").value = (l.avisos || []).join("\n");
  }
  $("#formLoja").addEventListener("submit", async e => {
    e.preventDefault();
    const erro = $("#ljErro"); erro.textContent = "";
    let w = $("#ljWhats").value.replace(/\D/g, "");
    if (w.length === 10 || w.length === 11) w = "55" + w;
    if (!/^55\d{10,11}$/.test(w)) return erro.textContent = "Confira o WhatsApp: DDD + número, por exemplo (13) 99999-9999.";
    const insta = $("#ljInsta").value.trim();
    if (insta && !/^https:\/\/(www\.)?instagram\.com\/[\w.]+\/?$/.test(insta)) return erro.textContent = "O link do Instagram deve ser como https://www.instagram.com/atecedor.store/";
    const novo = {
      whatsapp: w, instagram: insta, instagramUser: $("#ljInstaUser").value.trim(),
      cidade: $("#ljCidade").value.trim(),
      avisos: $("#ljAvisos").value.split("\n").map(s => s.trim()).filter(Boolean)
    };
    ocupado("Salvando…");
    try {
      await publicar("Dados da loja atualizados", d => { d.loja = Object.assign({}, d.loja, novo); });
      preencherLoja(); toast("Dados salvos! O site atualiza em cerca de 1 minuto.");
    } catch (err) { erro.textContent = mensagemErro(err); }
    finally { ocupado(""); }
  });

  /* ================== Trocar senha ================== */
  $$("#modalSenha [data-fechar]").forEach(b => b.addEventListener("click", () => $("#modalSenha").hidden = true));
  $("#formSenha").addEventListener("submit", async e => {
    e.preventDefault();
    const erro = $("#snErro"); erro.textContent = "";
    const atual = $("#snAtual").value, n1 = $("#snNova").value, n2 = $("#snNova2").value;
    if (n1.length < 8) return erro.textContent = "A nova senha precisa ter pelo menos 8 caracteres.";
    if (n1 !== n2) return erro.textContent = "As novas senhas não são iguais.";
    const local = lerLocal();
    ocupado("Trocando a senha…");
    try {
      const conteudo = await decifrar(local.cofre, atual);
      local.cofre = await cifrar(conteudo, n1);
      gravarLocal(local);
      $("#modalSenha").hidden = true;
      toast("Senha trocada neste aparelho.");
    } catch (_) { erro.textContent = "A senha atual está incorreta."; }
    finally { ocupado(""); }
  });

  /* ================== Teclado ================== */
  addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (!$("#modalConfirma").hidden) return $("#cfNao").click();
    if (!$("#modalSenha").hidden) return $("#modalSenha").hidden = true;
    if (!$("#editor").hidden) return fecharEditor();
  });
  addEventListener("beforeunload", e => { if (!$("#editor").hidden) { e.preventDefault(); e.returnValue = ""; } });

  /* ================== Início ================== */
  if (!window.crypto?.subtle) {
    document.body.innerHTML = '<p style="padding:2rem;font-family:sans-serif">Abra o painel pelo endereço do site (https). Este navegador não permite a criptografia necessária aqui.</p>';
    return;
  }
  mostrar(lerLocal() ? "telaEntrar" : "telaAtivar");
})();
