/**
 * Recebe as confirmações do site e grava numa Planilha Google.
 *
 * Como usar:
 * 1. Crie uma Planilha Google → Extensões → Apps Script.
 * 2. Apague o que estiver lá, cole este código e salve.
 * 3. Implantar → Nova implantação → engrenagem → "App da Web"
 *    - Executar como: Eu
 *    - Quem pode acessar: Qualquer pessoa
 * 4. Autorize o acesso com sua conta Google.
 * 5. Copie a URL do app da Web (termina em /exec) e cole em CONFIG.endpoint no script.js.
 *
 * Teste: abra a URL /exec no navegador; deve aparecer "RSVP Nadya & Wellington: ok".
 */
const CABECALHO = ["Enviado em", "Nome", "Presença", "Acompanhantes", "Nomes dos acompanhantes", "WhatsApp", "Recado"];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000); // evita duas respostas na mesma linha
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(CABECALHO);
      sheet.getRange(1, 1, 1, CABECALHO.length).setFontWeight("bold");
      sheet.setFrozenRows(1);
    }
    const d = JSON.parse(e.postData.contents);
    sheet.appendRow([
      new Date(d.enviado_em || Date.now()),
      d.nome || "",
      d.presenca || "",
      Number(d.acompanhantes) || 0,
      d.nomes_acompanhantes || "",
      d.telefone ? "'" + d.telefone : "", // apóstrofo mantém o número como texto
      d.mensagem || "",
    ]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService.createTextOutput("RSVP Nadya & Wellington: ok");
}
