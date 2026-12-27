import { writeFileSync } from 'node:fs'

// Strings follow the same Russian, Uzbek Latin, Uzbek Cyrillic order as src/i18n.ts.
const languages = ['ru', 'uz', 'uz-Cyrl']
const emails = {
  confirmation: {
    image: 'samarkand-day.webp',
    title: ['Подтвердите почту', 'Pochtangizni tasdiqlang', 'Почтангизни тасдиқланг'],
    message: [
      'Подтвердите адрес, чтобы сохранять результаты в AvtoLearn и продолжать занятия на любом устройстве.',
      'Natijalaringizni saqlash va istalgan qurilmada mashqlarni davom ettirish uchun elektron pochtangizni tasdiqlang.',
      'Натижаларингизни сақлаш ва исталган қурилмада машқларни давом эттириш учун электрон почтангизни тасдиқланг.',
    ],
    action: ['Подтвердить почту', 'Pochtani tasdiqlash', 'Почтани тасдиқлаш'],
    notice: [
      'Если вы не регистрировались в AvtoLearn, просто удалите это письмо.',
      'AvtoLearn’da ro‘yxatdan o‘tmagan bo‘lsangiz, bu xatni o‘chirib tashlang.',
      'AvtoLearn’да рўйхатдан ўтмаган бўлсангиз, бу хатни ўчириб ташланг.',
    ],
  },
  recovery: {
    image: 'password-reset.jpg',
    title: ['Сброс пароля', 'Parolni tiklash', 'Паролни тиклаш'],
    message: [
      'Мы получили запрос на сброс пароля. Чтобы создать новый пароль для входа в AvtoLearn, нажмите кнопку ниже.',
      'AvtoLearn hisobingiz parolini tiklash uchun so‘rov oldik. Yangi parol o‘rnatish uchun quyidagi tugmani bosing.',
      'AvtoLearn ҳисобингиз паролини тиклаш учун сўров олдик. Янги парол ўрнатиш учун қуйидаги тугмани босинг.',
    ],
    action: ['Задать новый пароль', 'Yangi parol o‘rnatish', 'Янги парол ўрнатиш'],
    notice: [
      'Если вы не запрашивали сброс, удалите это письмо. Ваш пароль останется прежним.',
      'So‘rov yubormagan bo‘lsangiz, bu xatni o‘chirib tashlang. Parolingiz o‘zgarmaydi.',
      'Сўров юбормаган бўлсангиз, бу хатни ўчириб ташланг. Паролингиз ўзгармайди.',
    ],
  },
  email_change: {
    image: 'samarkand-night.webp',
    title: ['Смена почты', 'Pochtani o‘zgartirish', 'Почтани ўзгартириш'],
    message: [
      'Мы получили запрос на смену адреса для входа в AvtoLearn. Подтвердите смену, только если сами отправили запрос.',
      'AvtoLearn hisobingizga bog‘langan pochta manzilini o‘zgartirish so‘raldi. Faqat o‘zingiz yuborgan so‘rovni tasdiqlang.',
      'AvtoLearn ҳисобингизга боғланган почта манзилини ўзгартириш сўралди. Фақат ўзингиз юборган сўровни тасдиқланг.',
    ],
    action: ['Подтвердить смену', 'O‘zgarishni tasdiqlash', 'Ўзгаришни тасдиқлаш'],
    notice: [
      'Если вы не меняли адрес, не нажимайте кнопку и проверьте безопасность аккаунта.',
      'Manzilni o‘zgartirmagan bo‘lsangiz, tugmani bosmang va hisobingiz xavfsizligini tekshiring.',
      'Манзилни ўзгартирмаган бўлсангиз, тугмани босманг ва ҳисобингиз хавфсизлигини текширинг.',
    ],
  },
}
const hint = [
  'Откройте ссылку на том же устройстве и в том же браузере, где отправили запрос.',
  'Havolani so‘rov yuborgan qurilma va brauzerda oching.',
  'Ҳаволани сўров юборган қурилма ва браузерда очинг.',
]
const localize = ([ru, uz, cyrl]) =>
  `{{ if eq .Data.language "uz" }}${uz}{{ else if eq .Data.language "uz-cyrl" }}${cyrl}{{ else }}${ru}{{ end }}`

function render(copy, t, link, assets) {
  const title = t(copy.title)
  const message = t(copy.message)
  const font = 'Arial,Helvetica,sans-serif'
  return `<!doctype html>
<html lang='${t(languages)}'>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${title} · AvtoLearn</title>
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table{border-spacing:0;mso-table-lspace:0;mso-table-rspace:0}
@media only screen and (max-width:560px){
  .outer{padding:24px 12px!important}
  .brand{padding-bottom:20px!important}
  .content{padding:24px 20px!important}
  .notice{padding:18px 20px!important}
  h1{font-size:26px!important;line-height:32px!important}
}
@media (prefers-color-scheme:dark){
  body,.page{background:#0f1724!important}
  .card{background:#172233!important;border-color:#3a4c63!important}
  .brand-name,h1{color:#e8edf5!important}
  .copy{color:#d4dfef!important}
  .action,.action a{background:#82aaff!important;color:#0f1724!important}
  .hint,.notice{color:#b8c7dc!important}
  .notice{background:#1d2b3f!important;border-color:#3a4c63!important}
}
</style>
</head>
<body style="margin:0;padding:0;background:#f0f4fa;font-family:${font}">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${message}</div>
<table class="page" role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f0f4fa">
<tr><td class="outer" align="center" style="padding:36px 16px">
<!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px">
<tr><td class="brand" align="center" style="padding:0 0 24px">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0">
  <tr><td width="36" valign="middle"><img src="${assets}email-logo.png" width="36" height="36" alt="" style="display:block;border:0"></td>
  <td class="brand-name" valign="middle" style="padding-left:10px;font:700 24px/32px ${font};letter-spacing:-1px;color:#011f51">AvtoLearn</td></tr>
  </table>
</td></tr>
<tr><td class="card" bgcolor="#ffffff" style="border:1px solid #dbe4ef;border-radius:20px;background:#ffffff">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
  <tr><td style="font-size:0;line-height:0">
    <img src="${assets}${copy.image}" width="558" alt="" style="display:block;width:100%;max-width:558px;height:auto;border:0;border-radius:19px 19px 0 0">
  </td></tr>
  <tr><td class="content" style="padding:32px 36px 28px;font-family:${font}">
    <h1 style="margin:0 0 12px;color:#102a43;font:700 30px/36px ${font};letter-spacing:-0.8px">${title}</h1>
    <p class="copy" style="margin:0 0 24px;color:#344f70;font:16px/25px ${font}">${message}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr><td class="action" bgcolor="#1559b5" align="center" style="border-radius:12px;mso-padding-alt:15px 12px">
      <a href="${link}" style="display:block;padding:15px 12px;background:#1559b5;border-radius:12px;color:#ffffff;font:700 16px/22px ${font};text-decoration:none">${t(copy.action)}&nbsp;&nbsp;&#8594;</a>
    </td></tr>
    </table>
    <p class="hint" style="margin:16px 0 0;color:#536981;font:14px/21px ${font}">${t(hint)}</p>
  </td></tr>
  <tr><td class="notice" bgcolor="#f7f9fc" style="padding:20px 36px;background:#f7f9fc;border-radius:0 0 19px 19px;border-top:1px solid #dbe4ef;color:#475e78;font:14px/21px ${font}">${t(copy.notice)}</td></tr>
  </table>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`
}

const write = (name, content) => writeFileSync(new URL('../supabase/templates/' + name, import.meta.url), content + '\n')
const previews = {}
for (const [name, copy] of Object.entries(emails)) {
  const html = render(copy, localize, '{{ .ConfirmationURL }}', 'https://avtolearn.vercel.app/')
  const subject = localize(copy.title) + ' · AvtoLearn'
  write(name + '.html', html)
  write(name + '.subject.txt', subject)
  previews[name] = {
    html,
    subject,
    examples: languages.map((_, i) => render(copy, values => values[i], '#preview', '../../public/')),
  }
}
write('preview.html', `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AvtoLearn email previews</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f0f4fa;font:14px Arial,Helvetica,sans-serif;color:#102a43}
header{display:flex;gap:10px;justify-content:center;align-items:center;flex-wrap:wrap;padding:16px;background:white;border-bottom:1px solid #dbe4ef}
strong{font-size:17px;margin-right:8px;letter-spacing:-.5px}
select,button{font:inherit;padding:10px 12px;border:1px solid #c6d4e4;border-radius:10px;background:white;color:inherit;cursor:pointer}
button{background:#1559b5;border-color:#1559b5;color:white;font-weight:bold}
button:hover{background:#104891}
iframe{display:block;border:0;width:100%;height:100vh}
@media(min-width:621px) and (max-width:900px){strong{width:100%;text-align:center}header{gap:8px}select,button{padding-inline:8px}}
@media(max-width:620px){header{display:grid;grid-template-columns:1fr 1fr;padding:12px;gap:8px}strong,#kind{grid-column:1/-1}select,button{min-width:0;width:100%}}
</style>
<header><strong>AvtoLearn emails</strong>
<select id="kind" aria-label="Email"><option value="recovery">Reset password</option><option value="confirmation">Confirm signup</option><option value="email_change">Change email address</option></select>
<select id="language" aria-label="Preview language"><option>Русский</option><option>O‘zbekcha</option><option>Ўзбекча</option></select>
<select id="theme" aria-label="Preview theme"><option value="light">Light</option><option value="dark">Dark</option></select>
<button data-key="subject">Copy subject</button><button data-key="html">Copy HTML</button>
</header>
<iframe title="Email preview" sandbox="allow-same-origin"></iframe>
<script>
const templates=${JSON.stringify(previews)}
const kind=document.querySelector('#kind'), language=document.querySelector('#language'), theme=document.querySelector('#theme')
const frame=document.querySelector('iframe')
function show(){
  const example=templates[kind.value].examples[language.selectedIndex]
  frame.srcdoc=example.replace('@media (prefers-color-scheme:dark)',theme.value==='dark'?'@media all':'@media not all')
}
kind.onchange=language.onchange=theme.onchange=show
show()
for(const b of document.querySelectorAll('button')) b.onclick=async()=>{
  const value=templates[kind.value][b.dataset.key]
  try{
    await navigator.clipboard.writeText(value)
    b.textContent='Copied'
    setTimeout(()=>b.textContent=b.dataset.key==='html'?'Copy HTML':'Copy subject',1400)
  }catch{prompt('Copy this template',value)}
}
</script></html>`)
