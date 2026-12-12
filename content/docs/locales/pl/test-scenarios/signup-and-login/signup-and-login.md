---
title: Rejestracja i logowanie
description: Sprawdź pełny cykl rejestracji, weryfikacji e-maila i logowania.
updatedAt: 2026-12-12
category: test-scenarios
order: 1
---

# Scenariusz testowy: rejestracja i logowanie

Dziękujemy za pomoc w testowaniu OpenCiVera! Ten scenariusz sprawdza cały cykl
konta: rejestrację, weryfikację adresu e-mail, logowanie i wylogowanie. Zajmuje
około pięciu minut i wymaga dostępu do działającej skrzynki pocztowej.

## Co sprawdzisz

Platforma nie powinna udostępnić aplikacji przed potwierdzeniem adresu e-mail,
a pełny cykl logowania i wylogowania powinien działać wielokrotnie bez błędów.

## Kroki

1. Otwórz `/login` i wybierz **Załóż konto**. Możesz też przejść bezpośrednio do `/login?mode=signup`.

   ![Pusty formularz rejestracji z adresem e-mail, hasłem i zgodą na zasady](/docs/test-scenarios/signup-and-login/resources/redesign-signup-pl.webp)

2. Wpisz e-mail i hasło, zaakceptuj zasady i wyślij formularz. Powinno pojawić
   się potwierdzenie utworzenia konta oraz wysłania wiadomości weryfikacyjnej.

3. **Przed weryfikacją** spróbuj zalogować się tymi samymi danymi. Oczekiwany
   rezultat: dostęp zostaje odrzucony z informacją o oczekującej weryfikacji.
4. Otwórz skrzynkę i kliknij link weryfikacyjny. Powinien nastąpić powrót na
   stronę logowania z komunikatem o zakończeniu weryfikacji.

5. Zaloguj się. Oczekiwany rezultat: przekierowanie do `/dashboard`.
6. Otwórz menu konta i kliknij **Wyloguj**. Oczekiwany rezultat: powrót do
   strony publicznej albo `/login`.

7. Zaloguj się ponownie tymi samymi danymi. Oczekiwany rezultat: ponowne
   przekierowanie do `/dashboard`, bez błędów.

## Oczekiwany rezultat

Cały cykl kończy się bez błędów, a dostęp do Dashboard nie jest możliwy przed
potwierdzeniem adresu e-mail.

## Jeśli coś pójdzie nie tak

Zapisz numer kroku, oczekiwany i rzeczywisty rezultat oraz, jeśli to możliwe,
dołącz zrzut ekranu. Zgłoś problem przez kanał beta wskazany w zaproszeniu.
