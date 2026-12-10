/* =========================================================
   ATECEDOR — Carregador do catálogo (usado pelos dois designs)
   Os dados ficam em dados/catalogo.json e são editados pelo painel (admin.html).
   ========================================================= */
(function () {
  // Remove caracteres que poderiam virar código na página (proteção extra)
  const limparTexto = s => String(s)
    .replace(/[<>]/g, "")
    .replace(/"/g, "”")
    .replace(/'/g, "’")
    .replace(/`/g, "’");
  const fotoValida = f => typeof f === "string" && /^img\/[\w\-\/]+\.(jpe?g|png|webp)$/i.test(f);

  function limpar(data) {
    const loja = Object.assign({ avisos: [] }, data.loja || {});
    ["nome", "cidade", "instagramUser"].forEach(k => loja[k] = limparTexto(loja[k] || ""));
    loja.whatsapp = String(loja.whatsapp || "").replace(/\D/g, "");
    loja.instagram = /^https:\/\/(www\.)?instagram\.com\/[\w.]+\/?$/.test(loja.instagram || "") ? loja.instagram : "https://www.instagram.com/";
    loja.avisos = (loja.avisos || []).map(limparTexto).filter(Boolean);

    const guia = (data.guiaTamanhos || []).map(g => ({ letra: limparTexto(g.letra), numero: limparTexto(g.numero) }));

    const pecas = (data.pecas || []).map(p => ({
      cod: limparTexto(p.cod || ""),
      nome: limparTexto(p.nome || "Peça"),
      cor: limparTexto(p.cor || ""),
      cat: limparTexto(p.cat || "Outros"),
      tam: limparTexto(p.tam || ""),
      estado: limparTexto(p.estado || ""),
      desc: limparTexto(p.desc || ""),
      preco: typeof p.preco === "number" ? p.preco : null,
      precoDe: typeof p.precoDe === "number" ? p.precoDe : null,
      novo: !!p.novo,
      vendido: !!p.vendido,
      fotos: (p.fotos || []).filter(fotoValida)
    })).filter(p => p.cod && p.fotos.length);

    return { loja, guiaTamanhos: guia, pecas };
  }

  function carregarOffline() {
    return new Promise((ok, erro) => {
      if (window.CATALOGO_OFFLINE) return ok(window.CATALOGO_OFFLINE);
      const s = document.createElement("script");
      s.src = "dados/catalogo-offline.js";
      s.onload = () => window.CATALOGO_OFFLINE ? ok(window.CATALOGO_OFFLINE) : erro(new Error("catálogo vazio"));
      s.onerror = erro;
      document.head.appendChild(s);
    });
  }

  window.carregarCatalogo = async function () {
    let data;
    if (location.protocol === "file:") return limpar(await carregarOffline());
    try {
      // ?v= evita que o navegador mostre uma versão antiga depois de uma alteração no painel
      const r = await fetch("dados/catalogo.json?v=" + Date.now(), { cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      data = await r.json();
    } catch (e) {
      data = await carregarOffline(); // abrindo o arquivo direto do computador
    }
    return limpar(data);
  };
})();
