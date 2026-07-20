# Rowerowy Plan — aplikacja na Androida

Rowerowy Plan pomaga kolarzowi szosowemu przygotować jedzenie i picie na trening, przypomina o nich podczas jazdy oraz zapisuje trasę i podsumowanie. Aplikacja działa lokalnie — nie wymaga konta ani płatnego serwera.

## Co już działa

- plan jazdy na podstawie dystansu, czasu, przewyższenia, intensywności, mocy i temperatury,
- cele węglowodanów, płynów i sodu wraz z wyjaśnieniem oraz ostrzeżeniami,
- harmonogram jedzenia i picia korzystający z produktów w magazynie,
- import trasy GPX,
- licznik jazdy z GPS, dystansem, prędkością i przewyższeniem,
- GPS w tle z trwałym powiadomieniem Androida,
- alerty systemowe, wibracje i polskie komunikaty głosowe,
- potwierdzanie albo pomijanie porcji w czasie jazdy,
- połączenie Bluetooth z pulsometrem, miernikiem mocy oraz czujnikiem prędkości/kadencji,
- lokalny magazyn produktów i edycja profilu,
- historia zakończonych jazd,
- anonimowy eksport raportu bez imienia, punktów GPS i identyfikatorów czujników,
- dane demonstracyjne gotowe przy pierwszym uruchomieniu.

## Pierwsze uruchomienie na telefonie

1. Zainstaluj APK i otwórz aplikację.
2. Wejdź w **Więcej → Profil** i popraw przykładowe dane.
3. Wejdź w **Zapasy** i wpisz to, co zabierasz na rower.
4. W **Plan** przygotuj jazdę albo wczytaj GPX.
5. Otwórz **Jazda** i naciśnij **Rozpocznij jazdę**.
6. Zezwól na powiadomienia, Bluetooth i lokalizację. Dla GPS przy zgaszonym ekranie wybierz dostęp do lokalizacji przez cały czas.

Telefon może dodatkowo wymagać wyłączenia oszczędzania baterii dla aplikacji. Jest to szczególnie częste w urządzeniach Xiaomi, Huawei, Oppo i Samsung.

## Budowanie na Windowsie

Potrzebne są Node.js, JDK 17 oraz Android Studio z Android SDK.

```powershell
npm ci
npx expo prebuild --platform android
npx expo run:android
```

Instalacyjny APK:

```powershell
cd android
./gradlew.bat assembleRelease
```

Gotowy plik znajdzie się w:

```text
android/app/build/outputs/apk/release/app-release.apk
```

## Bezpłatne budowanie przez GitHub

Repozytorium zawiera workflow `.github/workflows/android-apk.yml`. Po wysłaniu kodu do GitHuba:

1. otwórz zakładkę **Actions**,
2. wybierz **Zbuduj Android APK**,
3. wybierz **Run workflow**,
4. po zakończeniu pobierz plik **Rowerowy-Plan-Android**.

## Kontrola jakości

```powershell
npm test
npm run typecheck
npx expo-doctor
npx expo export --platform android
```

Testy obejmują obliczenia żywieniowe, limity bezpieczeństwa, dobór produktów, odrzucanie błędnych skoków GPS i import GPX.

## Prywatność i bezpieczeństwo

- Profil, produkty, plany, treningi i punkty GPS pozostają w lokalnej bazie SQLite na telefonie.
- Aplikacja nie wysyła lokalizacji ani danych zdrowotnych na serwer.
- Eksport opinii celowo pomija imię, trasę GPS i identyfikatory czujników.
- Zalecenia są szacunkami dla zdrowych osób pełnoletnich. Nie zastępują porady lekarza lub dietetyka.
- Podczas jazdy nie obsługuj telefonu. Zatrzymaj się przed potwierdzeniem jedzenia albo zmianą ustawień.

## Struktura projektu

- `src/domain` — obliczenia i planowanie,
- `src/storage` — lokalna baza SQLite,
- `src/services` — GPS, Bluetooth, GPX, powiadomienia i eksport,
- `src/screens` — ekrany aplikacji,
- `src/__tests__` — testy automatyczne.
