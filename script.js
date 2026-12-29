/* =========================================================
   CONFIGURAÇÃO — edite aqui
   ========================================================= */
const CONFIG = {
  data: "17 · 07 · 2027",
  local: "",                       // ex.: "Praia de ..., Fortaleza – CE" (vazio = não mostra)
  prazo: "",                       // ex.: "Confirme até 30 de maio" (vazio = não mostra)

  // Google Apps Script publicado como app da Web (ver google-apps-script.gs).
  // Ele guarda a lista de convidados: cada convite tem um link único ?c=código,
  // gerado a partir do telefone na aba "Convidados" da planilha.
  endpoint: "https://script.google.com/macros/s/AKfycbzVeDlHGwfF3hC1LwBUP0QBGDVQdMIDfSx_Bxr25jEQ9V-6VsliVycblhZW1D9bXQSM/exec",
};

/* ---------- elementos ---------- */
const $ = (id) => document.getElementById(id);
const capa = document.querySelector(".capa");
const rsvp = $("rsvp");
const form = $("form");
const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

$("data-evento").textContent = CONFIG.data;
$("local-evento").textContent = CONFIG.local;
$("prazo").textContent = CONFIG.prazo;

/* ---------- convite do link (?c=código) ---------- */
const codigo = new URLSearchParams(location.search).get("c")?.trim() || "";
let convite = null; // { nomes: [...], resposta: [{nome, presenca}] | null, recado }

// Já começa a buscar os nomes ao carregar, para estarem prontos no primeiro clique.
const carregarConvite = codigo
  ? fetch(`${CONFIG.endpoint}?convite=${encodeURIComponent(codigo)}`) // o Apps Script recusa um parâmetro chamado "c"
      .then((r) => r.json())
      .then((d) => (d.ok ? d : Promise.reject(d.erro || "erro")))
  : Promise.reject("sem_codigo");
carregarConvite.catch(() => {}); // evita aviso de promessa não tratada antes do clique

/* ---------- abrir o convite ---------- */
async function abrirConvite() {
  capa.classList.add("aberto");
  rsvp.hidden = false;
  $("carregando").hidden = false;
  setTimeout(() => rsvp.scrollIntoView({ behavior: reduzir ? "auto" : "smooth", block: "start" }), reduzir ? 0 : 700);

  try {
    convite = await carregarConvite;
    mostrarConvite();
  } catch (erro) {
    $("sem-convite-texto").textContent =
      erro === "sem_codigo" || erro === "convite_nao_encontrado"
        ? "Para confirmar presença, abra o link que você recebeu dos noivos pelo WhatsApp."
        : "Não conseguimos abrir seu convite agora. Verifique sua conexão e recarregue a página.";
    $("sem-convite").hidden = false;
  } finally {
    $("carregando").hidden = true;
  }
}
$("selo").addEventListener("click", abrirConvite, { once: true });

/* ---------- nomes em destaque + formulário ---------- */
function mostrarConvite() {
  const caixa = $("convidados-nomes");
  caixa.replaceChildren();
  convite.nomes.forEach((nome, i) => {
    if (i > 0) {
      const e = document.createElement("span");
      e.className = "e";
      e.textContent = "&";
      e.setAttribute("aria-label", "e");
      caixa.append(e);
    }
    const n = document.createElement("span");
    n.textContent = nome;
    caixa.append(n);
  });
  $("convidados").hidden = false;
  $("convidados").classList.add("destaque");

  const pessoas = $("pessoas");
  pessoas.replaceChildren();
  convite.nomes.forEach((nome, i) => {
    const anterior = convite.resposta?.find((r) => r.nome === nome)?.presenca;
    const fs = document.createElement("fieldset");
    fs.className = "campo pessoa";
    fs.dataset.nome = nome;
    fs.innerHTML = `
      <legend><strong></strong> vai?</legend>
      <div class="opcoes">
        <label><input type="radio" name="p${i}" value="sim" required><span>Sim, estarei lá</span></label>
        <label><input type="radio" name="p${i}" value="nao"><span>Não poderei ir</span></label>
      </div>
      <small class="erro">Escolha uma opção.</small>`;
    fs.querySelector("strong").textContent = nome;
    if (anterior === "Sim") fs.querySelector('[value="sim"]').checked = true;
    if (anterior === "Não") fs.querySelector('[value="nao"]').checked = true;
    pessoas.append(fs);
  });
  form.elements.mensagem.value = convite.recado || "";
  $("ja-respondeu").hidden = !convite.resposta;
  $("bloco-form").hidden = false;
}

form.addEventListener("change", (e) => e.target.closest(".pessoa")?.classList.remove("invalido"));

function coletar() {
  let primeiroErro = null;
  const respostas = [...form.querySelectorAll(".pessoa")].map((fs) => {
    const marcado = fs.querySelector("input:checked");
    fs.classList.toggle("invalido", !marcado);
    if (!marcado && !primeiroErro) primeiroErro = fs.querySelector("input");
    return { nome: fs.dataset.nome, presenca: marcado?.value === "sim" ? "Sim" : "Não" };
  });
  if (primeiroErro) {
    primeiroErro.focus();
    return null;
  }
  return { c: codigo, respostas, mensagem: form.elements.mensagem.value.trim() };
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const aviso = $("aviso");
  aviso.textContent = "";
  const dados = coletar();
  if (!dados) return;

  const botao = form.querySelector(".enviar");
  botao.disabled = true;
  botao.textContent = "Enviando…";
  try {
    // text/plain evita o "preflight" de CORS do Google Apps Script
    const r = await fetch(CONFIG.endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(dados),
    });
    const res = await r.json();
    if (!res.ok) throw new Error(res.erro);
    convite.resposta = dados.respostas;
    convite.recado = dados.mensagem;
    mostrarObrigado(dados.respostas);
  } catch (err) {
    aviso.textContent = "Não foi possível enviar agora. Verifique sua conexão e tente de novo.";
  } finally {
    botao.disabled = false;
    botao.textContent = "Confirmar";
  }
});

function juntar(nomes) {
  return nomes.length <= 1 ? nomes.join("") : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
}

function mostrarObrigado(respostas) {
  const primeiro = (n) => n.split(" ")[0];
  const vao = respostas.filter((r) => r.presenca === "Sim").map((r) => primeiro(r.nome));
  const naoVao = respostas.filter((r) => r.presenca === "Não").map((r) => primeiro(r.nome));
  let titulo, texto;
  if (!naoVao.length) {
    titulo = `Até lá, ${juntar(vao)}!`;
    texto = "Presença confirmada. Mal podemos esperar para celebrar com vocês.";
  } else if (!vao.length) {
    titulo = "Obrigado por avisar";
    texto = "Sentiremos a falta de vocês! Obrigado pelo carinho.";
  } else {
    titulo = `Até lá, ${juntar(vao)}!`;
    texto = `Presença confirmada. Sentiremos a falta de ${juntar(naoVao)}.`;
  }
  $("obrigado-titulo").textContent = titulo;
  $("obrigado-texto").textContent = texto;
  form.hidden = true;
  $("rsvp-titulo").hidden = true;
  $("ja-respondeu").hidden = true;
  $("obrigado").hidden = false;
  $("obrigado").focus();
}

$("editar").addEventListener("click", () => {
  $("obrigado").hidden = true;
  $("rsvp-titulo").hidden = false;
  form.hidden = false;
  form.querySelector(".pessoa input")?.focus();
});
