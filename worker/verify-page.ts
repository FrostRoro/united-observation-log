const escapeHtml = (value: string): string =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')

type VerificationResult = 'verified' | 'expired' | 'invalid'

const content: Record<VerificationResult, { title: string; message: string; status: number }> = {
  verified: {
    title: '邮箱验证成功',
    message: '你的邮箱已经验证成功，现在可以返回联合观测日志继续使用。',
    status: 200,
  },
  expired: {
    title: '验证链接已过期',
    message: '这个验证链接已经过期。请返回联合观测日志并重新发送验证邮件。',
    status: 410,
  },
  invalid: {
    title: '验证链接无效',
    message: '这个验证链接无效或已经使用过。请返回联合观测日志并重新发送验证邮件。',
    status: 400,
  },
}

export function verificationPage(result: VerificationResult, appOrigin: string): Response {
  const { title, message, status } = content[result]
  const href = escapeHtml(`${appOrigin.replace(/\/$/, '')}/#profile`)
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>${title} · 联合观测日志</title>
</head>
<body style="margin:0;padding:0;background-color:#edf3fa;font-family:'Microsoft YaHei','PingFang SC',Arial,sans-serif;color:#102033;">
<main style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;">
<section style="width:100%;max-width:480px;background-color:#ffffff;border-radius:18px;padding:32px;box-sizing:border-box;box-shadow:0 24px 60px rgba(35,64,98,0.14);text-align:center;">
<p style="margin:0 0 6px;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:18px;letter-spacing:2px;color:#087ea4;">UNITED OBSERVATION LOG</p>
<h1 style="margin:0 0 14px;font-size:24px;line-height:34px;font-weight:700;color:#102033;">${title}</h1>
<p style="margin:0 0 26px;font-size:15px;line-height:26px;color:#33475f;">${message}</p>
<a href="${href}" style="display:inline-block;padding:12px 24px;border-radius:6px;background-color:#0b8db3;color:#ffffff;font-size:15px;line-height:20px;font-weight:700;text-decoration:none;">返回联合观测日志</a>
</section>
</main>
</body>
</html>`

  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
    },
  })
}
