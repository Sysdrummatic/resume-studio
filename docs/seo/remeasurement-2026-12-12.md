# T19 (#236): stan produkcji przed wdrożeniem poradników

**Pomiar:** 12 grudnia 2026, 10:52 UTC. Zakres: publiczne odpowiedzi HTTPS na
`opencivera.com`, bez logowania. To punkt odniesienia przed wdrożeniem #235,
nie wynik testu widoczności AI ani raport Lighthouse.

## Wynik

| Sprawdzenie | Wynik produkcji |
| --- | --- |
| Strona główna, dokumentacja, przykładowe LiveCV (`/`, `/docs`, `/resume`) | Każdy z 6 URL-i z `?lang=pl` i `?lang=en`: HTTP 200, zgodny `html lang`, tytuł i opis, `index, follow`, samowskazujący canonical, alternatywy `pl`, `en`, `x-default`. |
| `/robots.txt` | HTTP 200, jawne dozwolenie `/docs/` w grupie botów AI, odnośnik do sitemapy. To zakres crawlowania, nie gwarancja indeksacji. |
| `/sitemap.xml` | HTTP 200, 32 wpisy `<url>`, 0 adresów trzech nowych poradników. |
| `/llms.txt`, `/llms-full.txt` | Oba HTTP 200; żadnego z trzech nowych poradników nie ma w `llms.txt`. |
| `/docs/tutorials/what-is-a-livecv` | PL i EN: HTTP 404. |
| `/docs/tutorials/one-master-cv-many-versions` | PL i EN: HTTP 404. |
| `/docs/tutorials/cv-as-code-yaml` | PL i EN: HTTP 404. |

Wniosek: infrastruktura odkrywania istniejących stron odpowiada, ale treści
przygotowane w [PR #257](https://github.com/Sysdrummatic/resume-studio/pull/257)
nie są widoczne na produkcji. PR był scalony do gałęzi integracyjnej SEO,
nie do `master`. Nie można mierzyć wpływu tych poradników, dopóki użytkownicy
i roboty nie mogą ich pobrać.

## Powtórzenie i porównanie

1. Po wdrożeniu #235 zapisz datę i identyfikator wydania. Bez sesji sprawdź oba
   języki każdego poradnika: kod 200, canonical odpowiadający bieżącemu
   językowi, trzy wartości hreflang, treść we właściwym języku. Sprawdź sześć
   wpisów językowych w sitemapie i trzy linki tematyczne w `llms.txt`.
2. Odtwórz T00 z tych samych URL-i, urządzenia, ustawień Lighthouse i zasad
   punktowania. Zachowaj pełny raport i wersję narzędzia; nie porównuj wyniku
   technicznego z wynikiem z innego audytu. Oryginalnych raportów wskazanych
   w #236 (13 października) i wyników z 18 października z #257 nie udało się
   znaleźć w `master` ani w integracyjnej gałęzi SEO. Jeśli nie da się ich
   odzyskać, następny pomiar oznacz jako nową bazę, nie jako wzrost procentowy.
3. Po 4–8 tygodniach od zweryfikowanego wdrożenia wykonaj po trzy nowe,
   niezależne sesje na każdy prompt z zestawu bazowego. Zapisuj dokładny tekst
   promptu, model i wersję, tryb wyszukiwania, datę, odpowiedź oraz cytowane URL-e.
   Oceniaj osobno wzmianki na zapytaniach kategorii, odpowiedzi na pytania o markę
   i pomyłki z OpenCV lub CV wideo. Bez identycznego zestawu użyj jawnie nowej
   bazy zamiast twierdzić, że wykonałeś powtórzenie dawnego eksperymentu.
4. Metryki indeksacji i kliknięć z Search Console / Bing porównuj po #234.
   Prawidłowa odpowiedź HTTP ani obecność w sitemapie nie oznacza, że adres
   jest już w indeksie.

Przykładowe komendy z tego pomiaru (Bash, tylko odczyt):

```bash
origin=https://opencivera.com
for lang in pl en; do
  for slug in what-is-a-livecv one-master-cv-many-versions cv-as-code-yaml; do
    curl -sS -L --max-time 24 -o /dev/null -w '%{http_code} %{url_effective}\n' \
      "$origin/docs/tutorials/$slug?lang=$lang"
  done
done
curl -fsS "$origin/sitemap.xml"
curl -fsS "$origin/llms.txt"
```

Cel ≥ 80/100 z #236 pozostaje nieweryfikowalny bez porównywalnego pomiaru.
Nie uruchamiano testu systemów AI ani Lighthouse w ramach tego raportu.
