const esc = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function layout(title: string, paragraphs: string[], cta?: { label: string; url: string }, code?: string) {
  const p = paragraphs.map(x => `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#1d2433">${esc(x)}</p>`).join('')
  const codeBlock = code
    ? `<p style="margin:8px 0 24px;font:600 32px/1 ui-monospace,Menlo,monospace;letter-spacing:8px;color:#070b18">${esc(code)}</p>`
    : ''
  const button = cta
    ? `<p style="margin:24px 0"><a href="${esc(cta.url)}" style="background:#3d7bff;color:#fff;padding:14px 22px;border-radius:999px;text-decoration:none;font-weight:600">${esc(cta.label)}</a></p>
       <p style="font-size:13px;color:#5a6178">If the button doesn't work, paste this link into your browser:<br>${esc(cta.url)}</p>`
    : ''
  const html = `<!doctype html><html><body style="margin:0;background:#f3f4f7;font-family:Inter,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="560" style="max-width:560px;background:#fff;border-radius:16px;padding:32px">
<tr><td><p style="margin:0 0 24px;font-weight:700;font-size:20px;color:#070b18">SkillLens</p>
<h1 style="margin:0 0 16px;font-size:24px;color:#070b18">${esc(title)}</h1>${p}${codeBlock}${button}
<p style="margin:32px 0 0;font-size:12px;color:#8b93ab">You received this because an account action was taken on SkillLens with this email address.</p>
</td></tr></table></td></tr></table></body></html>`
  const text = [title, '', ...paragraphs, code ? `\nCode: ${code}` : '', cta ? `\n${cta.label}: ${cta.url}` : ''].join('\n')
  return { html, text }
}

export const templates = {
  verifyEmail: (name: string, url: string, otp: string) => ({
    subject: `${otp} is your SkillLens verification code`,
    ...layout('Verify your email', [`Hi ${name},`, 'Enter this code on the verification screen, or use the button below. Both expire in 30 minutes.'], { label: 'Verify email', url }, otp),
  }),
  welcome: (name: string, url: string) => ({
    subject: 'Welcome to SkillLens',
    ...layout(`Welcome, ${name}`, ['Your email is verified and your account is ready.', 'Finish setting up your profile so we can tailor practice to your board and exams.'], { label: 'Continue setup', url }),
  }),
  passwordReset: (name: string, url: string) => ({
    subject: 'Reset your SkillLens password',
    ...layout('Reset your password', [`Hi ${name},`, 'Someone asked to reset your password. The link expires in 30 minutes and can be used once.', "If this wasn't you, ignore this email: your password stays the same."], { label: 'Choose a new password', url }),
  }),
  passwordChanged: (name: string) => ({
    subject: 'Your SkillLens password was changed',
    ...layout('Password changed', [`Hi ${name},`, 'Your password was just changed and all other sessions were signed out.', 'If you did not do this, reset your password immediately and contact support.']),
  }),
  invitation: (name: string, institution: string, inviter: string, role: string, url: string) => ({
    subject: `${inviter} invited you to ${institution} on SkillLens`,
    ...layout(`Join ${institution} on SkillLens`, [
      `Hi${name ? ` ${name}` : ''},`,
      `${inviter} has invited you to join ${institution} as ${role === 'student' ? 'a student' : role === 'institution_admin' ? 'an administrator' : role === 'department_head' ? 'a department head' : 'a teacher'}.`,
      'Open the link to accept. If you don’t have a SkillLens account yet, you’ll create one with this email address. The link expires in 14 days.',
    ], { label: 'Accept invitation', url }),
  }),
  registrationComplete: (name: string, url: string) => ({
    subject: 'Your SkillLens profile is set up',
    ...layout('You’re all set', [`Hi ${name},`, 'Your academic profile is saved. Your dashboard is now tailored to your board and exams.'], { label: 'Open dashboard', url }),
  }),
}

export type TemplateName = keyof typeof templates
