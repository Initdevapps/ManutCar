// Envio transacional de e-mails via Resend REST API (zero dependencias)
// Requer secret RESEND_API_KEY e opcionalmente EMAIL_FROM no Cloudflare Workers.

const RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'ManutCar <contato@initdevbr.com.br>';

export async function enviarEmailResetSenha(env, { para, nome, link }) {
  const apiKey = env && typeof env.RESEND_API_KEY === 'string' ? env.RESEND_API_KEY.trim() : '';
  if (!apiKey) {
    return { ok: false, configured: false, error: 'RESEND_API_KEY ausente' };
  }

  const from =
    env && typeof env.EMAIL_FROM === 'string' && env.EMAIL_FROM.trim()
      ? env.EMAIL_FROM.trim()
      : DEFAULT_FROM;

  const saudacao = nome ? `Olá, ${escapeHtml(nome)}!` : 'Olá!';
  const html = `
<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#0b1120;color:#e2e8f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:480px;margin:0 auto;background:#162033;border:1px solid #26354d;border-radius:12px;padding:28px;">
    <div style="font-size:20px;font-weight:700;color:#10b981;margin-bottom:4px;">ManutCar</div>
    <div style="font-size:12px;color:#94a3b8;margin-bottom:20px;">&gt; init --dev</div>
    <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">${saudacao}</p>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.5;color:#cbd5e1;">
      Recebemos um pedido para redefinir a senha da sua conta no ManutCar. Clique no botão abaixo para criar uma nova senha:
    </p>
    <p style="margin:0 0 24px;text-align:center;">
      <a href="${escapeHtml(link)}" style="display:inline-block;background:#10b981;color:#0b1120;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:8px;font-size:15px;">
        Redefinir minha senha
      </a>
    </p>
    <p style="margin:0 0 12px;font-size:13px;color:#94a3b8;line-height:1.5;">
      Este link expira em <strong>30 minutos</strong> e pode ser usado apenas uma vez.
    </p>
    <p style="margin:0;font-size:12px;color:#64748b;line-height:1.5;">
      Se você não pediu esta alteração, pode ignorar este e-mail com segurança.
    </p>
  </div>
</body>
</html>`.trim();

  const text = [
    nome ? `Olá, ${nome}!` : 'Olá!',
    '',
    'Recebemos um pedido para redefinir a senha da sua conta no ManutCar.',
    `Acesse o link abaixo (válido por 30 minutos):`,
    link,
    '',
    'Se você não pediu esta alteração, ignore este e-mail.'
  ].join('\n');

  const resp = await fetch(RESEND_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: [para],
      subject: 'Redefinição de senha — ManutCar',
      html,
      text
    })
  });

  if (!resp.ok) {
    const detalhe = await resp.text().catch(() => '');
    console.error('Erro Resend:', resp.status, detalhe);
    return { ok: false, configured: true, error: `Resend HTTP ${resp.status}` };
  }

  return { ok: true, configured: true };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
