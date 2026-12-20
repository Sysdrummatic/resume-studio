# Plan obecności poza domeną (T18, #235)

**Stan:** 2026-12-12. Właściciel produktu zatwierdza i publikuje materiały na swoich kontach. Ten plan nie oznacza, że wpisy już się ukazały.

## Po co

Trzy poradniki odpowiadają na pytania o [LiveCV](https://opencivera.com/docs/tutorials/what-is-a-livecv?lang=pl), [różne wersje CV z jednego źródła](https://opencivera.com/docs/tutorials/one-master-cv-many-versions?lang=pl) i [CV w YAML](https://opencivera.com/docs/tutorials/cv-as-code-yaml?lang=pl). Zewnętrzne wpisy mają dotrzeć do osób, które znają problem, ale nie znają nazwy OpenCiVera. Nie zakładamy, że same wzmianki przełożą się na cytowania w AI.

## Zasady

- Jeden wpis, jeden problem: np. jak nie pogubić zmian w pięciu kopiach CV. Zacznij od odpowiedzi, potem podaj przykład.
- Przy pierwszym użyciu wyjaśnij, że LiveCV to dopasowane CV z kreatora CV, niezwiązane z OpenCV. Zobacz [terminologię produktu](../guides/brand-language-and-terminology.md).
- Linkuj do jednej odpowiedzi, nie zawsze do strony głównej. Używaj publicznego przykładu z `/resume`, nie CV użytkowników.
- Przed publikacją w społeczności sprawdź jej zasady i ujawnij swoją relację z produktem. Nie kupuj linków, wzmianek ani opinii.

## Kolejność

**T0 = potwierdzona publikacja**: wszystkie trzy poradniki odpowiadają na produkcji bez sesji w PL i EN oraz są widoczne w sitemapie i `llms.txt`. Dopiero wtedy odliczaj terminy.

| Kiedy | Kanał | Działanie |
| --- | --- | --- |
| T0 | Google Search Console / Bing Webmaster Tools | W ramach #234 zweryfikuj własność domeny i prześlij sitemapę; zapisz stan z chwili wdrożenia. |
| T0 + 1 tydzień | LinkedIn PL | Pokaż, jak jeden nowy wpis doświadczenia trafia do kolejnych aplikacji bez utrzymywania kopii bazy. Podlinkuj poradnik o wersjach CV. |
| T0 + 2 tygodnie | GitHub | W publicznym README umieść odnośnik do gotowego poradnika o YAML i do publicznego przykładu, jeśli tych odnośników nie ma. |
| T0 + 2–3 tygodnie | Reddit / społeczności techniczne | Odpowiedz tylko w wątku, w którym wskazówki o CV-as-Code są istotne i regulamin dopuszcza link. |
| T0 + 3 tygodnie | LinkedIn EN | Na jednym przykładowym CV pokaż, co się dzieje z publicznym linkiem po edycji Bazy doświadczeń. Podlinkuj definicję LiveCV. |
| Po ustabilizowaniu rejestracji | Product Hunt | Przygotuj opis i zrzuty; decyzja o premierze należy do właściciela. |
| T0 + 4–8 tygodni | #236 | Powtórz pomiar widoczności AI w porównywalnych warunkach i zapisz cytowane źródła. |

## Jak ocenić wynik

- Odróżnij odpowiedzi na pytania o kategorię (np. CV w YAML) od pytań z nazwą marki. Zapisuj prompt, model, ustawienia wyszukiwania, cytowane adresy i to, czy odpowiedź myli LiveCV z CV wideo lub OpenCV.
- Z #234 porównaj liczbę zaindeksowanych adresów, wyświetlenia i kliknięcia dla tych samych poradników w porównywalnych oknach. Brak dostępu do raportu nie oznacza zera.
- Zapisuj rzeczywiste daty publikacji zewnętrznych. Bez nich nie przypisuj zmiany ruchu konkretnemu wpisowi.
