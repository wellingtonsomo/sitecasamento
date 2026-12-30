/**
 * Convites individuais + confirmações do site Nadya & Wellington.
 *
 * A planilha tem duas abas:
 *   - "Convidados": uma linha por convite (Telefone, Nome 1 a Nome 4). O menu
 *     Convites → Gerar links cria o código, o link único e o link do WhatsApp.
 *   - "Respostas": histórico de cada confirmação, uma linha por pessoa.
 *
 * O código do link é derivado do telefone (SHA-256 com um segredo guardado nas
 * propriedades do script): o mesmo telefone sempre gera o mesmo link, e o número
 * não aparece no endereço. Só os nomes daquela linha podem ser confirmados.
 *
 * Como atualizar a implantação (a URL /exec continua a mesma):
 *   1. Cole este código no Apps Script e salve.
 *   2. Implantar → Gerenciar implantações → lápis → Versão: "Nova versão" → Implantar.
 *   3. Recarregue a planilha: aparece o menu "Convites".
 *   4. Convites → Preparar planilha (uma vez), cole a lista na aba Convidados
 *      e use Convites → Gerar links.
 */
const SITE_URL = "https://casamento.194-242-56-253.sslip.io/";
const ABA_CONVIDADOS = "Convidados";
const ABA_RESPOSTAS = "Respostas";
const CAB_CONVIDADOS = ["Telefone", "Nome 1", "Nome 2", "Nome 3", "Nome 4", "Código", "Link", "Enviar pelo WhatsApp", "Resposta", "Recado", "Respondido em"];
const CAB_RESPOSTAS = ["Respondido em", "Código", "Telefone", "Nome", "Presença", "Recado"];

/* ---------------- menu ---------------- */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Convites")
    .addItem("Preparar planilha", "prepararPlanilha")
    .addItem("Gerar links", "gerarLinks")
    .addToUi();
}

function prepararPlanilha() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  aba_(ss, ABA_CONVIDADOS, CAB_CONVIDADOS);
  aba_(ss, ABA_RESPOSTAS, CAB_RESPOSTAS);
  const conv = ss.getSheetByName(ABA_CONVIDADOS);
  conv.getRange("A:A").setNumberFormat("@"); // telefone como texto
  ss.setActiveSheet(conv);
  segredo_();
}

function gerarLinks() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_CONVIDADOS);
  if (!sh) throw new Error('Use antes "Convites → Preparar planilha".');
  const t = tabela_(sh);
  let novos = 0, semTelefone = 0;
  t.linhas.forEach((row, i) => {
    const tel = telefone_(row[t.col["Telefone"]]);
    const nomes = nomes_(t, row);
    if (!nomes.length) return;
    if (!tel) { semTelefone++; return; }
    const codigo = codigo_(tel);
    const link = SITE_URL + "?c=" + codigo;
    const saudacao = nomes.map(n => n.split(" ")[0]).join(" e ");
    const texto = "Olá, " + saudacao + "! 💍\n\nCom muita alegria, convidamos vocês para o nosso casamento em 17/07/2027.\n" +
      "Confirme sua presença pelo seu convite:\n" + link + "\n\nCom carinho,\nNadya & Wellington";
    const zap = "https://wa.me/" + tel + "?text=" + encodeURIComponent(texto);
    const r = i + 2;
    if (row[t.col["Código"]] !== codigo) novos++;
    sh.getRange(r, t.col["Código"] + 1).setValue(codigo);
    sh.getRange(r, t.col["Link"] + 1).setValue(link);
    sh.getRange(r, t.col["Enviar pelo WhatsApp"] + 1).setValue(zap);
  });
  SpreadsheetApp.getUi().alert(
    "Links prontos (" + novos + " novos)." + (semTelefone ? "\n" + semTelefone + " linha(s) sem telefone válido ficaram sem link." : "")
  );
}

/* ---------------- site ---------------- */
// GET ?convite=código → nomes do convite e a resposta já dada (se houver).
// (O Google responde 400 a qualquer chamada com um parâmetro chamado "c".)
function doGet(e) {
  const c = e && e.parameter && (e.parameter.convite || e.parameter.c);
  if (!c) return ContentService.createTextOutput("RSVP Nadya & Wellington: ok");
  const achado = buscar_(c);
  if (!achado) return json_({ ok: false, erro: "convite_nao_encontrado" });
  return json_({
    ok: true,
    nomes: achado.nomes,
    resposta: lerResposta_(achado.row[achado.t.col["Resposta"]]),
    recado: achado.row[achado.t.col["Recado"]] || "",
  });
}

// POST {c, respostas:[{nome, presenca:"Sim"|"Não"}], mensagem}
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse(e.postData.contents);
    const achado = buscar_(d.c);
    if (!achado) return json_({ ok: false, erro: "convite_nao_encontrado" });

    // só aceita os nomes que estão no convite
    const respostas = achado.nomes.map(nome => {
      const r = (d.respostas || []).find(x => x.nome === nome);
      return { nome: nome, presenca: r && (r.presenca === "Sim" || r.presenca === "Não") ? r.presenca : "" };
    });
    if (respostas.some(r => !r.presenca)) return json_({ ok: false, erro: "resposta_incompleta" });

    const recado = String(d.mensagem || "").slice(0, 2000);
    const agora = new Date();
    const { sh, t, indice, row } = achado;
    const linha = indice + 2;
    sh.getRange(linha, t.col["Resposta"] + 1).setValue(respostas.map(r => r.nome + ": " + r.presenca).join(" · "));
    sh.getRange(linha, t.col["Recado"] + 1).setValue(recado);
    sh.getRange(linha, t.col["Respondido em"] + 1).setValue(agora);

    const hist = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_RESPOSTAS) ||
      aba_(SpreadsheetApp.getActiveSpreadsheet(), ABA_RESPOSTAS, CAB_RESPOSTAS);
    const tel = "'" + telefone_(row[t.col["Telefone"]]);
    respostas.forEach(r => hist.appendRow([agora, d.c, tel, r.nome, r.presenca, recado]));

    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- apoio ---------------- */
function buscar_(codigo) {
  if (!codigo || !/^[A-Za-z0-9_-]{6,20}$/.test(codigo)) return null;
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_CONVIDADOS);
  if (!sh) return null;
  const t = tabela_(sh);
  const indice = t.linhas.findIndex(row => String(row[t.col["Código"]]) === codigo);
  if (indice < 0) return null;
  const row = t.linhas[indice];
  return { sh: sh, t: t, indice: indice, row: row, nomes: nomes_(t, row) };
}

function tabela_(sh) {
  const valores = sh.getDataRange().getValues();
  const cab = valores[0].map(String);
  // cabeçalhos comparados sem maiúsculas, acentos e espaços ("CODIGO" = "Código")
  const norm = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const porNome = {};
  cab.forEach((h, i) => { if (!(norm(h) in porNome)) porNome[norm(h)] = i; });
  const col = {};
  CAB_CONVIDADOS.forEach(h => {
    if (/^nome/i.test(h)) return; // colunas de nome são achadas abaixo, com qualquer número
    if (!(norm(h) in porNome)) throw new Error('A aba "' + sh.getName() + '" da planilha "' + sh.getParent().getName() +
      '" precisa da coluna "' + h + '". Cabeçalhos lidos na linha 1: ' + cab.join(" | "));
    col[h] = porNome[norm(h)];
  });
  // toda coluna cujo cabeçalho começa com "Nome" (Nome, Nome 1, Nome 2, NOME3...) é uma pessoa
  const colNomes = cab.map((h, i) => (/^nome/.test(norm(h)) ? i : -1)).filter(i => i >= 0);
  if (!colNomes.length) throw new Error('A aba Convidados precisa de ao menos uma coluna "Nome 1".');
  return { col: col, colNomes: colNomes, linhas: valores.slice(1) };
}

function nomes_(t, row) {
  return t.colNomes.map(i => String(row[i] || "").trim()).filter(Boolean);
}

// só dígitos, com DDI 55 quando vier só DDD + número
function telefone_(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return d.length >= 12 ? d : "";
}

function codigo_(tel) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, segredo_() + ":" + tel, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, "").slice(0, 10);
}

function segredo_() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty("SEGREDO_LINKS");
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty("SEGREDO_LINKS", s);
  }
  return s;
}

function lerResposta_(texto) {
  if (!texto) return null;
  return String(texto).split(" · ").map(p => {
    const i = p.lastIndexOf(": ");
    return { nome: p.slice(0, i), presenca: p.slice(i + 2) };
  });
}

function aba_(ss, nome, cabecalho) {
  let sh = ss.getSheetByName(nome);
  if (!sh) sh = ss.insertSheet(nome);
  if (sh.getLastRow() === 0) {
    sh.appendRow(cabecalho);
    sh.getRange(1, 1, 1, cabecalho.length).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
