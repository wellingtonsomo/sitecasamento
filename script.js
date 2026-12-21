/* =========================================================
   CONFIGURAÇÃO — edite aqui
   ========================================================= */
const CONFIG = {
  data: "17 · 07 · 2027",          // data do casamento (lida na bandana do cachorro — confira!)
  local: "",                       // ex.: "Praia de ..., Fortaleza – CE" (vazio = não mostra)
  prazo: "",                       // ex.: "Confirme até 30 de maio" (vazio = não mostra)

  // Para onde vão as respostas (use um, ou os dois):
  // 1) URL do Google Apps Script publicado como app da Web (ver google-apps-script.gs)
  endpoint: "https://script.google.com/macros/s/AKfycbw5TT76eAtngnVJc8g9icguH1InKn31VsUT8JeYXsURhZd84kDaQnfGoZTXlTFpJLze/exec",
  // 2) WhatsApp dos noivos, só números com DDI e DDD, ex.: "5585999999999"
  whatsapp: "",

  maxAcompanhantes: 5,
};

/* ---------- raminho do selo ---------- */
(function desenharRamo() {
  const NS = "http://www.w3.org/2000/svg";
  const grupos = [document.getElementById("ramo-luz"), document.getElementById("ramo")];
  const galhos = [
    { b: [100, 128], t: [74, 58], c: [-6, 4] },
    { b: [100, 128], t: [127, 58], c: [6, 4] },
  ];
  const partes = [];
  for (const g of galhos) {
    const [bx, by] = g.b, [tx, ty] = g.t;
    const mx = (bx + tx) / 2 + g.c[0], my = (by + ty) / 2 + g.c[1];
    partes.push(["path", { class: "st", d: `M${bx} ${by} Q${mx} ${my} ${tx} ${ty}` }]);
    const n = 11;
    for (let i = 1; i <= n; i++) {
      const t = 0.12 + (0.86 * i) / n;
      const x = (1 - t) ** 2 * bx + 2 * (1 - t) * t * mx + t * t * tx;
      const y = (1 - t) ** 2 * by + 2 * (1 - t) * t * my + t * t * ty;
      const dx = 2 * (1 - t) * (mx - bx) + 2 * t * (tx - mx);
      const dy = 2 * (1 - t) * (my - by) + 2 * t * (ty - my);
      const a = (Math.atan2(dy, dx) * 180) / Math.PI;
      const s = 1.05 - 0.55 * t;
      for (const lado of [-1, 1]) {
        partes.push(["use", { href: "#lf", transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a + lado * 42).toFixed(0)}) scale(${s.toFixed(2)})` }]);
      }
    }
    const ap = (Math.atan2(ty - my, tx - mx) * 180) / Math.PI;
    partes.push(["use", { href: "#lf", transform: `translate(${tx} ${ty}) rotate(${ap.toFixed(0)}) scale(.5)` }]);
  }
  partes.push(["path", { class: "st", d: "M100 128 L100 146" }]);

  for (const grupo of grupos) {
    for (const [tag, attrs] of partes) {
      const el = document.createElementNS(NS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      grupo.appendChild(el);
    }
  }
})();

/* ---------- textos do evento ---------- */
document.getElementById("data-evento").textContent = CONFIG.data;
document.getElementById("local-evento").textContent = CONFIG.local;
document.getElementById("prazo").textContent = CONFIG.prazo;

/* ---------- abrir o convite ---------- */
const capa = document.querySelector(".capa");
const rsvp = document.getElementById("rsvp");
const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function abrirConvite() {
  capa.classList.add("aberto");
  rsvp.hidden = false;
  setTimeout(() => {
    rsvp.scrollIntoView({ behavior: reduzir ? "auto" : "smooth", block: "start" });
  }, reduzir ? 0 : 700);
}
document.getElementById("selo").addEventListener("click", abrirConvite);

/* ---------- formulário ---------- */
const form = document.getElementById("form");
const seSim = document.getElementById("se-sim");
const campoNomes = document.getElementById("campo-nomes");
const acompValor = document.getElementById("acomp-valor");
const acompInput = form.elements.acompanhantes;
const aviso = document.getElementById("aviso");
const obrigado = document.getElementById("obrigado");

form.addEventListener("change", (e) => {
  if (e.target.name === "presenca") {
    seSim.hidden = e.target.value !== "sim";
    e.target.closest(".campo").classList.remove("invalido");
  }
});
form.elements.nome.addEventListener("input", (e) => e.target.closest(".campo").classList.remove("invalido"));

form.querySelectorAll("[data-passo]").forEach((btn) =>
  btn.addEventListener("click", () => {
    const v = Math.min(CONFIG.maxAcompanhantes, Math.max(0, +acompInput.value + +btn.dataset.passo));
    acompInput.value = v;
    acompValor.textContent = v;
    campoNomes.hidden = v === 0;
  })
);

function validar() {
  let ok = true;
  const nome = form.elements.nome;
  const presenca = form.elements.presenca.value;
  nome.closest(".campo").classList.toggle("invalido", !nome.value.trim());
  form.querySelector(".escolha").classList.toggle("invalido", !presenca);
  if (!nome.value.trim()) { ok = false; nome.focus(); }
  else if (!presenca) { ok = false; form.querySelector('input[name="presenca"]').focus(); }
  return ok;
}

function coletar() {
  const f = form.elements;
  const vai = f.presenca.value === "sim";
  return {
    nome: f.nome.value.trim(),
    presenca: vai ? "Sim" : "Não",
    acompanhantes: vai ? +f.acompanhantes.value : 0,
    nomes_acompanhantes: vai ? f.nomes_acompanhantes.value.trim() : "",
    telefone: f.telefone.value.trim(),
    mensagem: f.mensagem.value.trim(),
    enviado_em: new Date().toISOString(),
  };
}

function mensagemWhatsApp(d) {
  const linhas = [
    `Olá, Nadya e Wellington! 💚`,
    `Confirmação de presença — ${d.nome}`,
    `Vou ao casamento: ${d.presenca}`,
  ];
  if (d.presenca === "Sim") {
    linhas.push(`Acompanhantes: ${d.acompanhantes}`);
    if (d.nomes_acompanhantes) linhas.push(`Nomes: ${d.nomes_acompanhantes.replace(/\n+/g, ", ")}`);
  }
  if (d.mensagem) linhas.push(``, `Recado: ${d.mensagem}`);
  return linhas.join("\n");
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  aviso.textContent = "";
  if (!validar()) return;

  const dados = coletar();
  const botao = form.querySelector(".enviar");
  botao.disabled = true;
  botao.textContent = "Enviando…";

  try {
    if (CONFIG.endpoint) {
      // text/plain evita o "preflight" de CORS do Google Apps Script
      await fetch(CONFIG.endpoint, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(dados),
      });
    }
    localStorage.setItem("rsvp-nadya-wellington", JSON.stringify(dados));

    if (CONFIG.whatsapp) {
      const url = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(mensagemWhatsApp(dados))}`;
      window.open(url, "_blank", "noopener");
    }
    if (!CONFIG.endpoint && !CONFIG.whatsapp) {
      console.warn("RSVP: nenhum destino configurado (CONFIG.endpoint / CONFIG.whatsapp). Resposta salva só neste aparelho.", dados);
    }
    mostrarObrigado(dados);
  } catch (err) {
    aviso.textContent = "Não foi possível enviar agora. Verifique sua conexão e tente de novo.";
  } finally {
    botao.disabled = false;
    botao.textContent = "Confirmar";
  }
});

function mostrarObrigado(d) {
  const primeiro = d.nome.split(" ")[0];
  document.getElementById("obrigado-titulo").textContent =
    d.presenca === "Sim" ? `Até lá, ${primeiro}!` : `Obrigado, ${primeiro}`;
  document.getElementById("obrigado-texto").textContent =
    d.presenca === "Sim"
      ? `Sua presença está confirmada${d.acompanhantes ? ` com ${d.acompanhantes} acompanhante${d.acompanhantes > 1 ? "s" : ""}` : ""}. Mal podemos esperar para celebrar com você.`
      : "Sentiremos sua falta! Obrigado por nos avisar com carinho.";
  form.hidden = true;
  obrigado.hidden = false;
  obrigado.focus();
}

document.getElementById("editar").addEventListener("click", () => {
  obrigado.hidden = true;
  form.hidden = false;
  form.elements.nome.focus();
});
