# IDEAS

# Pomysły i poprawki do projektu
Home Budget Planner

Lista robocza właścicielki (od 13 grudnia 2026). Pomysły z testów trafiają tutaj jednym zdaniem, bez dyskusji i bez budowania, żeby nie zakłócać bieżącego kroku. Po starcie (v1.0) przeglądamy listę razem, łączymy podobne i zamieniamy ją w issues na GitHubie.

Jak dopisywać: do danej sekcji do której przynależy najlepiej z datą np. `- (14.12) Na telefonie: …`

## Przed startem (już w planie)

- (14.12) Okno logowania Google pokazuje „Przejdź do aplikacji pvvpunwxavyxfwkqxapi.supabase.co” zamiast nazwy aplikacji, co może niepokoić. Rozwiązanie A (wybrane, po starcie: v1.0 na Demo Day jest bez niego): weryfikacja marki w Google (nazwa w Branding zmieniona na „Home Budget Planner”, logo, polityka prywatności, domena potwierdzona w Google Search Console, zgłoszenie do Google); wtedy Google pokaże nazwę aplikacji. Płatna alternatywa: własny adres Supabase (plan Pro + dodatek).
- (13.12) Telefon: pole daty w formularzu pozycji nie ma ikony kalendarza i wychodzi poza ramkę. Krok 12, część 4.

## Po starcie bardziej konkretne do omówienia, spriorytetyzowania, opisania i dodania do githuba jako issues

- (13.12) Telefon 360 px: nazwa miesiąca w wyborze miesiąca jest ucięta („Decembe…”).
- (13.12) Zmiana zachowania formularza dodawania pozycji: po dodaniu pozycji nie otwieraj jednak automatycznie kolejnego, szczególnie na mobile robi to wrażenie jakby to co właśnie zatwierdziłam się nie zapisało
- (13.12) Dashboard zerostate: button “Add first item” powinien brzmieć: “Add first transaction” i powinien działać identycznie jak Add transaction, czyli rozwinąć listę aby user wybrał co chce dodać, a nie od razu otwierać income
- (13.12) Kategorie - dodajemy ikony w zakładkach na miesiącu i w ustawieniach
- (13.12) lista kategorii:
    - zmieniamy na desktop układ na 3 kolumnowy
    - przydałoby się, aby listy układały się alfabetycznie, ale aby drag & dropem można było ręcznie ustawić kolejność pozycji na liście
- (13.12) status płatności: domyślny ma być zapłacony dla wszystkich dodawanych ręcznie wydatków, te powtarzalne, wiadomo że nie, ale te dodawane na bieżąco to najczęściej ktoś dodaje bo już zapłacił, więc nie chcę aby musiał zmieniać status to dodatkowy klik. Jeżeli user zmieni datę na przyszłą niż dzień w którym to wpisuje to status niech sam się zmieni na do zapłaty, jeżeli jednak user zmieni go na już zapłacony to pozwalajmy mu na to.
- (13.12) Telefon: ikona kosza widoczna w każdym wierszu pozycji (stuknięcie w wiersz nadal otwiera formularz). Najpierw podgląd miejsca ikony.
- (13.12) chciałabym aby można było zduplikować ręcznie pozycję w miesiącu aby np. tylko zmieić kwotę
- (14.12) Maile bezpieczeństwa w Supabase: włączyć powiadomienia o zmianie hasła i zmianie adresu e-mail (po polsku i angielsku, jak pozostałe maile).
- (11.12) Kursy walut NBP: pozycja w innej walucie, z zachowaniem oryginalnej kwoty i waluty.
- (11.12) Moduł Aktywa: emerytura, inwestycje i podobne. Opiera się na ukrytym polu `account` w pozycjach Oszczędności (konto należy do miejsca, np. XTB › IKE). Zakres do ustalenia.

## Po starcie bardzo luźne pomysły

- (7.12) Rok: cele w skali roku (odłożono X z Y, w tym tempie gotowe do…).
- (7.12) Rok: na co idą pieniądze (kategorie w roku, od największej, z udziałami).
- (7.12) Rok: mapa plan vs wykonanie (grupy × miesiące, kolor komórki = ponad / poniżej planu).
- (7.12) Rok: porównanie z poprzednim rokiem (potrzebny rok danych).
- (6.12) Kolory marki: może zmiana, niepilne.
- Cały system projektowy w Figmie.