import { writeFileSync } from 'node:fs'

const emails = {
  confirmation: [
    ['Подтвердите почту', 'Остался один шаг до начала занятий. Подтвердите адрес, чтобы сохранять результаты и продолжать подготовку на любом устройстве.', 'Подтвердить почту', 'Если вы не регистрировались в AvtoLearn, просто удалите это письмо.'],
    ['Pochtangizni tasdiqlang', 'Natijalaringizni saqlash va istalgan qurilmada mashqlarni davom ettirish uchun elektron pochta manzilingizni tasdiqlang.', 'Pochtani tasdiqlash', 'AvtoLearn’da ro‘yxatdan o‘tmagan bo‘lsangiz, bu xatni o‘chirib tashlang.'],
    ['Почтангизни тасдиқланг', 'Натижаларингизни сақлаш ва исталган қурилмада машқларни давом эттириш учун электрон почта манзилингизни тасдиқланг.', 'Почтани тасдиқлаш', 'AvtoLearn’да рўйхатдан ўтмаган бўлсангиз, бу хатни ўчириб ташланг.'],
  ],
  recovery: [
    ['Смена пароля', 'Вы запросили смену пароля в AvtoLearn. Нажмите кнопку, чтобы задать новый пароль для входа.', 'Задать новый пароль', 'Если вы не отправляли запрос, удалите письмо. Ваш пароль останется прежним.'],
    ['Parolni yangilash', 'AvtoLearn hisobingiz parolini yangilash uchun so‘rov oldik. Yangi parol o‘rnatish uchun tugmani bosing.', 'Yangi parol o‘rnatish', 'So‘rov yubormagan bo‘lsangiz, xatni o‘chirib tashlang. Parolingiz o‘zgarmaydi.'],
    ['Паролни янгилаш', 'AvtoLearn ҳисобингиз паролини янгилаш учун сўров олдик. Янги парол ўрнатиш учун тугмани босинг.', 'Янги парол ўрнатиш', 'Сўров юбормаган бўлсангиз, хатни ўчириб ташланг. Паролингиз ўзгармайди.'],
  ],
  email_change: [
    ['Смена адреса почты', 'Вы запросили смену адреса для входа в AvtoLearn. Подтвердите запрос, только если вы сами начали смену адреса.', 'Подтвердить смену', 'Если вы не меняли адрес, не нажимайте кнопку и проверьте безопасность аккаунта.'],
    ['Pochta manzilini o‘zgartirish', 'AvtoLearn hisobingizga kirish uchun yangi pochta manzili so‘raldi. So‘rovni faqat o‘zingiz yuborgan bo‘lsangiz, tasdiqlang.', 'O‘zgarishni tasdiqlash', 'Manzilni o‘zgartirmagan bo‘lsangiz, tugmani bosmang va hisobingiz xavfsizligini tekshiring.'],
    ['Почта манзилини ўзгартириш', 'AvtoLearn ҳисобингизга кириш учун янги почта манзили сўралди. Сўровни фақат ўзингиз юборган бўлсангиз, тасдиқланг.', 'Ўзгаришни тасдиқлаш', 'Манзилни ўзгартирмаган бўлсангиз, тугмани босманг ва ҳисобингиз хавфсизлигини текширинг.'],
  ],
}
const hint = [
  'Откройте ссылку в том же браузере и на том же устройстве, где отправили запрос.',
  'Havolani so‘rov yuborgan qurilma va brauzerda oching.',
  'Ҳаволани сўров юборган қурилма ва браузерда очинг.',
]
const languages = ['ru', 'uz', 'uz-Cyrl']
const localize = ([ru, uz, cyrl]) => `{{ if eq .Data.language "uz" }}${uz}{{ else if eq .Data.language "uz-cyrl" }}${cyrl}{{ else }}${ru}{{ end }}`

function render(copy, translate, link, image) {
  const [title, message, action, notice] = copy[0].map((_, i) => translate(copy.map(row => row[i])))
  return `<!doctype html>
<html lang='${translate(languages)}'>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · AvtoLearn</title>
<style>
@media only screen and (max-width:520px){
  .outer{padding:12px 8px!important}
  .content{padding:26px 20px 24px!important}
  h1{font-size:27px!important;line-height:32px!important}
  .action{width:100%!important}
}
</style>
</head>
<body style="margin:0;padding:0;background:#eff4fb;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${message}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#eff4fb">
<tr><td class="outer" align="center" style="padding:36px 14px">
<!--[if mso]><table role="presentation" width="560"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="max-width:560px;border-radius:22px">
<tr><td class="content" style="padding:36px 42px 30px;font-family:Arial,Helvetica,sans-serif;color:#011f51">
<div style="font-size:24px;line-height:30px;letter-spacing:-1px;font-weight:700">Avto<span style="color:#1559b5">Learn</span></div>
<h1 style="margin:32px 0 12px;font-size:34px;line-height:40px;letter-spacing:-1px">${title}</h1>
<p style="margin:0 0 24px;color:#344f70;font-size:17px;line-height:26px">${message}</p>
<table class="action" role="presentation" cellspacing="0" cellpadding="0" border="0">
<tr><td align="center" bgcolor="#1559b5" style="border-radius:12px;mso-padding-alt:15px 22px">
<a href="${link}" style="display:block;padding:15px 22px;color:#ffffff;font:bold 16px/22px Arial,Helvetica,sans-serif;text-decoration:none">${action}</a>
</td></tr></table>
<p style="margin:16px 0 0;color:#536981;font-size:14px;line-height:21px">${translate(hint)}</p>
</td></tr>
<tr><td><img src="${image}" width="560" alt="" style="display:block;width:100%;max-width:560px;height:auto;border:0;border-radius:0 0 22px 22px"></td></tr>
</table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px">
<tr><td align="center" style="padding:20px 14px 0;color:#536981;font:14px/21px Arial,Helvetica,sans-serif">${notice}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`
}

const write = (name, content) => writeFileSync(new URL('../supabase/templates/' + name, import.meta.url), content + '\n')
const previews = {}
for (const [name, copy] of Object.entries(emails)) {
  const image = name === 'recovery' ? 'password-reset.jpg' : 'samarkand-day.webp'
  const html = render(copy, localize, '{{ .ConfirmationURL }}', 'https://avtolearn.vercel.app/' + image)
  const subject = localize(copy.map(row => row[0])) + ' · AvtoLearn'
  write(name + '.html', html)
  write(name + '.subject.txt', subject)
  previews[name] = {html, subject, examples: languages.map((_, i) => render(copy, values => values[i], '#preview', '../../public/' + image))}
}
write('preview.html', `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AvtoLearn email previews</title>
<style>body{margin:0;background:#eff4fb;font:16px Arial;color:#011f51}header{display:flex;gap:10px;justify-content:center;align-items:center;flex-wrap:wrap;padding:16px;background:white}select,button{font:inherit;padding:10px;border:1px solid #dbe4ef;border-radius:10px;background:white;color:inherit}button{background:#1559b5;color:white;cursor:pointer}iframe{display:block;border:0;width:100%;height:100vh}</style>
<header><strong>AvtoLearn</strong>
<select id="kind" aria-label="Email"><option value="confirmation">Confirm signup</option><option value="recovery">Reset password</option><option value="email_change">Change email address</option></select>
<select id="language" aria-label="Preview language"><option>Русский</option><option>O‘zbekcha</option><option>Ўзбекча</option></select>
<button data-key="subject">Copy subject</button><button data-key="html">Copy HTML</button>
</header><iframe title="Email preview" sandbox="allow-same-origin"></iframe>
<script>
const templates=${JSON.stringify(previews)}
const kind=document.querySelector('#kind'), language=document.querySelector('#language')
function show(){document.querySelector('iframe').srcdoc=templates[kind.value].examples[language.selectedIndex]}
kind.onchange=language.onchange=show
show()
for(const b of document.querySelectorAll('button')) b.onclick=async()=>{
const value=templates[kind.value][b.dataset.key]
try{await navigator.clipboard.writeText(value);const label=b.dataset.key==='html'?'Copy HTML':'Copy subject';b.textContent='Copied';setTimeout(()=>b.textContent=label,1400)}
catch{prompt('Copy this template',value)}
}
</script></html>`)
