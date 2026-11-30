// E-mails do painel (confirmação de conta e redefinição de senha) pela Hostinger Mail API,
// enviados de contato@swampchill.com.br. O token fica na variável MAIL_API_TOKEN e a caixa em MAIL_MAILBOX_ID.
"use strict";

function configurado() {
  return Boolean(process.env.MAIL_API_TOKEN && process.env.MAIL_MAILBOX_ID);
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function modelo(titulo, texto, botao, link) {
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#10351F">
  <div style="background:#10351F;color:#B09732;padding:16px 22px;font-size:12px;letter-spacing:3px">SWAMP CHILL · SWC CENTRAL</div>
  <div style="padding:24px 22px;border:1px solid #e6dfcf">
    <h2 style="margin:0 0 10px;font-family:Georgia,serif;font-weight:normal">${esc(titulo)}</h2>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#333">${esc(texto)}</p>
    <p style="margin:0 0 22px"><a href="${esc(link)}" style="display:inline-block;background:#B09732;color:#10351F;padding:12px 20px;text-decoration:none;font-weight:bold">${esc(botao)}</a></p>
    <p style="margin:0;font-size:12px;color:#777">O link vale por 1 hora e só pode ser usado uma vez. Se não foi você, ignore este e-mail.</p>
  </div></div>`;
}

async function enviar(para, assunto, titulo, texto, botao, link) {
  if (!configurado()) { const e = new Error("email_nao_configurado"); e.publico = true; throw e; }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const r = await fetch(`https://api.mail.hostinger.com/api/v1/mailboxes/${encodeURIComponent(process.env.MAIL_MAILBOX_ID)}/send`, {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.MAIL_API_TOKEN, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        to: [para], displayName: "Swamp Chill", subject: assunto,
        text: `${titulo}\n\n${texto}\n\n${botao}: ${link}\n\nO link vale por 1 hora. Se não foi você, ignore este e-mail.`,
        html: modelo(titulo, texto, botao, link)
      }),
      signal: controller.signal
    });
    if (!r.ok) { const e = new Error("email_falhou"); e.status = r.status; throw e; }
  } finally { clearTimeout(timer); }
}

module.exports = { enviar, configurado };
