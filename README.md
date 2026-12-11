## About

This project was created with [express-generator-typescript](https://github.com/seanpmaxwell/express-generator-typescript).


## Available Scripts

### `npm run dev` or `npm run dev:hot` (hot reloading)

Run the server in development mode.

### `npm test` or `npm run test:hot` (hot reloading)

Run all unit-tests.

### `npm test -- "name of test file" (i.e. users).`

Run a single unit-test.

### `npm run lint`

Check for linting errors.

### `npm run build`

Build the project for production.

### `npm start`

Run the production build (Must be built first).


## Additional Notes

- If `npm run dev` gives you issues with bcrypt on MacOS you may need to run: `npm rebuild bcrypt --build-from-source`. 

## Languages (English and French)

The server answers in the language of the person it is talking to. The vault app and the
browser extension send `Accept-Language`; accounts also keep a saved language
(`users.locale`).

- **Request errors** are written in English in the code and translated on the way out
  (`src/middlwares/translateErrors.ts`): the English sentence is the key in
  `src/i18n/errorCatalog.fr.ts`, `{{1}}` marks a name or number. Only `message` changes,
  never the status or the `code`. Clients react to `code` (`challenge_expired`,
  `unauthorized`, `blocked_*`), never to wording. `npm test` fails if a new English
  message has no French (`src/i18n/errorCoverage.test.ts`); a line that is really code
  gets `// i18n-ignore: why`.
- **Customer emails** take `locale` on every `EmailService.sendX` (English when none).
  The recipient's language: `localeForUser`, `localeForEmail`; an invite to an address
  with no account uses the inviter's language. The words are `src/i18n/emailWords.fr.ts`
  (English sentence as key); the snapshot tests keep the English as it was.
- **Notices** (the bell list, the short security emails): call sites pass the English
  sentence; `NotificationService.create` stores it in the recipient's language
  (`src/i18n/noticeWords.fr.ts`). Old notices stay as written. `noticeCoverage.test.ts`
  fails on a sentence without French.
- **Pages from email links** (`/api/breach-digest/unsubscribe`, `/api/product-news/unsubscribe`)
  and **Stripe** (Checkout and the billing portal get `locale: "fr"`, plus the French
  consent text) follow the user's language.
- **Never translated**: `code`s, audit events, encryption contexts, stored values other
  than notices, category ids, CSV headers and export formats, anything under
  `src/crypto/`. The admin app stays English (so does the "discount requested" email to
  staff). Customer text never goes to an outside translation service.
- **The switch**: French is on in development and tests; in production only with
  `FRENCH_ENABLED=true`. Otherwise every answer, email, notice and page is English.
- **Review sheet** for a native speaker: `npm run french:review` writes
  `docs/plans/french-review-server.md`. The glossary is `src/i18n/GLOSSARY.md`.
- **A new language**: add it to `Locale` and `asLocale` in `src/util/locale.ts`, then add
  its catalogs next to the French ones; the tests say what is missing.

