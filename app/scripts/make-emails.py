# Builds the bilingual Supabase email templates in app/supabase/emails (body .html + .subject.txt) from the texts below.
import sys, os
out = sys.argv[1]
# Polish only when the account's language is Polish; no language (or any other): English (owner, 14 Dec 2026)
IF_PL = '{{ if eq (printf "%v" .Data.language) "pl" }}'
BTN = 'display:inline-block;background:#9a4f74;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 20px;border-radius:6px;'
def body(lang, h1, paras, button, note, box=None, link='{{ .ConfirmationURL }}'):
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
    s += f'''    <p style="margin:0 0 24px;"><a href="{link}" style="{BTN}">{button}</a></p>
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
    html = IF_PL + '\n' + body('pl', **m['pl']) + '{{ else }}\n' + body('en', **m['en']) + '{{ end }}\n'
    open(os.path.join(out, f'{name}.html'), 'w').write(html)
    open(os.path.join(out, f'{name}.subject.txt'), 'w').write(f'{IF_PL}{m["subject"][1]}{{{{ else }}}}{m["subject"][0]}{{{{ end }}}}\n')
print('ok')

# Our own emails (step 13 part 3): sent by our function, which picks the language block itself (<!-- en --> / <!-- pl -->)
# and fills {{name}}, {{date}} (the day it is removed for good, in the email's language) and {{loginUrl}}.
OWN = {
 'account-deleted': dict(
   note_top='Sent by our own function right after a person deletes their account.',
   subject=('Your Home Budget Planner account has been deleted', 'Twoje konto w Home Budget Planner zostało usunięte'),
   en=dict(h1='Your account has been deleted', paras=['Hi {{name}}, you deleted your Home Budget Planner account. Your data are hidden now and will be removed for good on <strong>{{date}}</strong>.'], box=('Changed your mind?', 'Log in before {{date}} and click <strong>Restore my account</strong>. Everything comes back as it was.'), button='Log in to restore', note="If you didn't delete your account, log in now, restore it and change your password in Settings › Profile."),
   pl=dict(h1='Twoje konto zostało usunięte', paras=['Cześć {{name}}, Twoje konto w Home Budget Planner zostało usunięte. Dane są teraz ukryte i znikną na zawsze <strong>{{date}}</strong>.'], box=('Zmiana decyzji?', 'Zaloguj się przed {{date}} i kliknij <strong>Przywróć moje konto</strong>. Wszystko wróci tak, jak było.'), button='Zaloguj się i przywróć', note='Jeśli to nie Ty usuwasz konto, zaloguj się teraz, przywróć je i zmień hasło w Ustawienia › Profil.')),
 'account-removed-tomorrow': dict(
   note_top='Sent by our own daily job to accounts removed for good at the next nightly run (1 day before).',
   subject=('Your Home Budget Planner account will be removed tomorrow', 'Jutro Twoje konto w Home Budget Planner zostanie usunięte'),
   en=dict(h1='Your account will be removed tomorrow', paras=["Hi {{name}}, 29 days ago you deleted your Home Budget Planner account. On <strong>{{date}}</strong> it will be removed for good, with all your data. After that it can't be restored."], box=('You have 24 hours to restore it', "Log in and click <strong>Restore my account</strong>. If you want it gone, you don't need to do anything."), button='Log in to restore', note='You get this email because the account was deleted from Settings › Profile.'),
   pl=dict(h1='Jutro Twoje konto zostanie usunięte', paras=['Cześć {{name}}, 29 dni temu Twoje konto w Home Budget Planner zostało usunięte. <strong>{{date}}</strong> zostanie usunięte na zawsze, razem ze wszystkimi danymi. Potem nie da się go przywrócić.'], box=('Masz 24 godziny, żeby je przywrócić', 'Zaloguj się i kliknij <strong>Przywróć moje konto</strong>. Jeśli chcesz, żeby zniknęło, nic nie musisz robić.'), button='Zaloguj się i przywróć', note='Ta wiadomość przychodzi, bo konto zostało usunięte w Ustawienia › Profil.')),
}
for name, m in OWN.items():
    html = f'<!-- {m["note_top"]} Subject EN: {m["subject"][0]} | PL: {m["subject"][1]} -->\n'
    html += '<!-- en -->\n' + body('en', link='{{loginUrl}}', **m['en']) + '<!-- pl -->\n' + body('pl', link='{{loginUrl}}', **m['pl'])
    open(os.path.join(out, f'{name}.html'), 'w').write(html)
print('own ok')
