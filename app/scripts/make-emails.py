# Builds the bilingual Supabase email templates in app/supabase/emails (body .html + .subject.txt) from the texts below.
import sys, os
out = sys.argv[1]
IF_EN = '{{ if eq (printf "%v" .Data.language) "en" }}'
BTN = 'display:inline-block;background:#9a4f74;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 20px;border-radius:6px;'
def body(lang, h1, paras, button, note, box=None):
    brand = 'Home Budget Planner'
    foot = 'Questions? Write to <a href="mailto:hello@digitalstory.pl" style="color:#72696c;">hello@digitalstory.pl</a>.' if lang == 'en' else 'Pytania? Napisz na <a href="mailto:hello@digitalstory.pl" style="color:#72696c;">hello@digitalstory.pl</a>.'
    s = f'''<div lang="{lang}" style="background:#faf5f7;padding:32px 16px;font-family:Inter,Arial,Helvetica,sans-serif;color:#2a2526;">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #ddd7d9;border-radius:8px;padding:32px;">
    <p style="margin:0 0 24px;font-size:14px;font-weight:600;color:#9a4f74;">{brand}</p>
    <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;">{h1}</h1>
'''
    for p in paras:
        s += f'    <p style="margin:0 0 20px;font-size:15px;line-height:1.5;">{p}</p>\n'
    if box:
        s += f'''    <div style="margin:0 0 24px;background:#fef3f8;border-left:4px solid #9a4f74;border-radius:4px;padding:16px;">
      <p style="margin:0 0 8px;font-size:15px;line-height:1.4;font-weight:600;">{box[0]}</p>
      <p style="margin:0;font-size:14px;line-height:1.5;">{box[1]}</p>
    </div>
'''
    s += f'''    <p style="margin:0 0 24px;"><a href="{{{{ .ConfirmationURL }}}}" style="{BTN}">{button}</a></p>
    <p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#72696c;">{note}</p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:#72696c;">{foot}</p>
  </div>
</div>
'''
    return s
M = {
 'confirm-signup': dict(
   subject=('Confirm your email for Home Budget Planner', 'Potwierdź adres e-mail w Home Budget Planner'),
   en=dict(h1='Confirm your email', paras=['Thanks for creating an account. Click the button to confirm your email and open your budget.'], button='Confirm my email', note="The link works for 1 hour. If you didn't create an account, you can ignore this email."),
   pl=dict(h1='Potwierdź adres e-mail', paras=['Dziękujemy za założenie konta. Kliknij przycisk, żeby potwierdzić adres e-mail i otworzyć swój budżet.'], button='Potwierdzam adres', note='Link działa przez 1 godzinę. Jeśli to nie Ty zakładasz konto, zignoruj tę wiadomość.')),
 'reset-password': dict(
   subject=('Reset your Home Budget Planner password', 'Ustaw nowe hasło do Home Budget Planner'),
   en=dict(h1='Reset your password', paras=['We got a request to reset the password for {{ .Email }}. Click the button to set a new one.'], button='Set a new password', note="The link works for 1 hour. If you didn't ask for this, you can ignore this email: your password stays the same."),
   pl=dict(h1='Ustaw nowe hasło', paras=['Dostaliśmy prośbę o nowe hasło do konta {{ .Email }}. Kliknij przycisk, żeby je ustawić.'], button='Ustaw nowe hasło', note='Link działa przez 1 godzinę. Jeśli to nie Twoja prośba, zignoruj tę wiadomość: hasło się nie zmieni.')),
 'change-email': dict(
   subject=('Confirm your new email for Home Budget Planner', 'Potwierdź nowy adres e-mail w Home Budget Planner'),
   en=dict(h1='Confirm your new email', paras=['You asked to change your login email from <strong>{{ .Email }}</strong> to <strong>{{ .NewEmail }}</strong>.'], box=('Confirm on both addresses', 'We sent this email to your old and your new address. Click the button in <strong>both</strong> emails. Your login email changes only after both are confirmed.'), button='Confirm the change', note="The links work for 1 hour. If you didn't ask for this, don't click the button and change your password in Settings › Profile."),
   pl=dict(h1='Potwierdź nowy adres e-mail', paras=['Prosisz o zmianę adresu logowania z <strong>{{ .Email }}</strong> na <strong>{{ .NewEmail }}</strong>.'], box=('Potwierdź na obu adresach', 'Ta wiadomość trafiła na stary i na nowy adres. Kliknij przycisk w <strong>obu</strong> wiadomościach. Adres logowania zmieni się dopiero po obu potwierdzeniach.'), button='Potwierdzam zmianę', note='Linki działają przez 1 godzinę. Jeśli to nie Twoja prośba, nie klikaj przycisku i zmień hasło w Ustawienia › Profil.')),
}
for name, m in M.items():
    html = IF_EN + '\n' + body('en', **m['en']) + '{{ else }}\n' + body('pl', **m['pl']) + '{{ end }}\n'
    open(os.path.join(out, f'{name}.html'), 'w').write(html)
    open(os.path.join(out, f'{name}.subject.txt'), 'w').write(f'{IF_EN}{m["subject"][0]}{{{{ else }}}}{m["subject"][1]}{{{{ end }}}}\n')
print('ok')
