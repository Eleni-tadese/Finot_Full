# Finot mobile app

The phone app for [Finot](../README.md), the Gibi Gubae fellowship platform.
Built with **Expo (React Native) and TypeScript**, using Expo Router for navigation.

It talks to the same API as the website (`https://finot-api.onrender.com`); there is no separate backend.
One app and one sign-in for everybody: a student sees the student screens, and a person who holds a role
also gets a **Manage** tab with the tools of that role.

## What is in it

| Who | Screens |
|---|---|
| Student | Home, events (list, detail, check-in, my badge), my attendance, my courses and materials, notifications, giving and donation profile, my family (with messages), service groups (browse, choose three), questions and answers (ask, public list, my private questions), library, profile, edit profile, account (name, email with a code, password) |
| Course Coordinator | Class days (add, plan, edit, delete), class attendance (scan, room code, by hand), attendance report with charts and Excel, course materials |
| Event Manager | Create, edit and delete events, event attendance, attendance Excel, charts |
| Service Admin | The group's information and photo, members (accept, remove), group events, group materials |
| QA Moderator / Counselor | Approve or reject questions and answers, unanswered questions, private questions, my answers |
| Family Admin | Family rules with a preview before anything is saved, late students, undo, parent pool, naming fathers and mothers, families by hand |
| Super Admin | Overview, users and roles, register students and slip progress, departments, academic year, service groups, courses, sub-admins, private Q&A, donations, messages (SMS and email), export to Excel |

The server decides what each person may do. The app only shows or hides: hiding a button never protects anything.

## Run it

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with the **Expo Go** app on your phone (the phone and the computer must be on the same
Wi-Fi; if that does not work, run `npx expo start --tunnel`). After pulling new code, start with
`npx expo start --clear` and reopen Expo Go.

To use another server (for example a local one), copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL`.

## Checks

```bash
npx tsc --noEmit                              # types
python ../tools/check_mobile_texts.py         # every text name used in the code exists in en, am and om
npx expo export --platform android            # the whole app bundles
```

The second check matters because a missing text is not a type error: the phone would show the text's
name instead of words. (`tools/` is kept outside this repository; the check is a small script that reads
`src/**/*.ts*` and `src/locales/*.json`.)

The requests the app sends are also tested on the server side, in
`backend/analytics/test_mobile_requests.py`.

## How it is organised

```
src/
  app/                 every file here is a screen (Expo Router)
    (app)/             the tabs: Home, Events, Courses, Manage (role holders), Notifications, Profile
      manage/          the tools of the role holders
    me/                the student's own pages (account, edit profile, groups, questions, library)
    donate/            giving
  components/          shared pieces (Screen, cards, pickers, charts)
    ui/                the small building blocks (AppText, AppButton, Card, Chip, ChoiceSheet ...)
  hooks/               useApi (one request), usePaginated (a list, 20 rows at a time)
  lib/                 api client, session, types, roles, dates in Ethiopian time, upload, download
  locales/             en.json, am.json, om.json
```

A few ideas the code follows:

- **One screen, one job.** A screen loads with `useApi` or `usePaginated`, shows loading / error / data, and
  sends changes with `apiRequest`.
- **Preview first, save on confirm.** For dangerous actions (family distribution, a new academic year,
  registering students) the server proposes, the person looks, and only Confirm saves.
- **Big lists are filtered by the server.** The address carries the search and the filters; the app loads
  20 rows and asks for more at the end of the list.
- **Times are Ethiopian.** A date and a clock time are kept as text and sent without a time zone; the server's
  zone is Ethiopia. The phone's own time zone is never used.
- **Texts in three languages.** English, Amharic and Afaan Oromoo, the same words as the website wherever
  the website has them.

## Build it

**As a web page** (the same app in a browser):

```bash
npm run build:web             # expo export -p web, then scripts/fix-web-assets.js; writes the folder dist/
```

The second step renames `dist/assets/node_modules` to `dist/assets/modules`: Cloudflare Pages never uploads a
folder called `node_modules`, and without its fonts the app would stay blank.

`dist/` is a one-page app (`web.output` is `single` in `app.json`), so the host must answer every address with
`index.html`; `public/_redirects` does that on Cloudflare Pages and Netlify. The API server must list the page's
address in `CORS_ALLOWED_ORIGINS`.

Files named `*.web.ts` / `*.web.tsx` are the browser twins of phone-only pieces (secure storage, the native tab
bar, the Share window, the file chooser, the date and time dialogs). Expo picks them by itself.

**As an Android file (APK)** with EAS Build, which builds in the cloud:

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview    # ends with a link to the APK
```

The `preview` profile in `eas.json` produces an APK that installs directly.

## Status

Every screen in the table above is written, type-checked and bundled. The web build was tested with an automatic
browser against a throw-away server: every screen opened as each role, and the main actions of each role were
pressed and checked. The camera scan, the phone's Share window and the phone's own dialogs can only be tested on
a real phone; that testing is in progress, so expect fixes. An installable build (APK) is not published yet.
