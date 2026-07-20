# Raport jakości — Rowerowy Plan 1.0.0

Data: 19 lipca 2026 r.

## Status

To jest funkcjonalne MVP Androida, a nie makieta ekranów. Projekt zawiera natywną konfigurację GPS w tle, powiadomień i Bluetooth oraz lokalną bazę danych. Kod aplikacji został zbudowany do paczki JavaScript Androida i jest gotowy do kompilacji APK.

## Wyniki automatyczne

| Kontrola | Wynik |
|---|---:|
| TypeScript (`tsc --noEmit`) | bez błędów |
| Testy domenowe Vitest | 12/12 zaliczonych |
| Expo Doctor | 20/20 kontroli zaliczonych |
| Generowanie projektu Android | zaliczone |
| Bundlowanie Android/Hermes | zaliczone, 905 modułów |
| Walidacja manifestu uprawnień | zaliczona |

Testy obejmują:

- limity węglowodanów i płynów,
- wpływ czasu, intensywności i temperatury,
- obliczanie energii z mocy,
- dobór produktów bez przekraczania magazynu,
- ostrzeżenia o brakującym jedzeniu i bidonach,
- obliczanie dystansu oraz przewyższenia,
- odrzucanie nierealnych skoków GPS,
- poprawny i błędny plik GPX.

## Kontrole prywatności

- `allowBackup=false`: baza treningów nie trafia automatycznie do kopii Androida.
- Aplikacja nie ma konta użytkownika ani własnego serwera.
- Lokalizacja jest zapisywana wyłącznie w SQLite na telefonie.
- Eksport opinii pomija imię, punkty GPS i identyfikatory czujników.
- Uprawnienie nakładania okien systemowych jest usuwane z wydania.

## Co wymaga telefonu

Tych elementów nie można uczciwie potwierdzić bez fizycznego urządzenia i konkretnego czujnika:

1. 30 minut GPS przy zgaszonym ekranie na danym modelu telefonu.
2. Połączenie z konkretnym pulsometrem lub miernikiem mocy.
3. Głośność komunikatów podczas jazdy.
4. Zachowanie producenta telefonu po usunięciu aplikacji z ostatnich programów.

Przed udostępnieniem większej grupie należy wykonać checklistę terenową z pliku `INSTRUKCJA-DLA-TESTERA.md`.

## Znane ograniczenie środowiska budowania

W bieżącym środowisku nie ma Android SDK, a połączenie do serwerów Gradle jest zablokowane. Z tego powodu lokalnie nie powstał jeszcze plik APK. Projekt zawiera gotowy workflow GitHub Actions, który buduje APK bezpłatnie po umieszczeniu kodu w repozytorium.

Audyt npm zgłasza umiarkowany problem w przechodniej zależności narzędzia konfiguracyjnego Expo (`uuid` przez `xcode`). Nie jest to kod wykonywany w aplikacji Androida. Automatyczna naprawa wymagałaby niezgodnego obniżenia wersji bibliotek, dlatego nie została wymuszona.
