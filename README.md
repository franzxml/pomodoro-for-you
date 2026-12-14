# Pomodoro for You

Pomodoro for You is an open-source focus timer with tasks and daily statistics. It stores your progress in your browser using IndexedDB, so you can use it without an account or database.

The application interface is in Indonesian. This guide includes the labels you will see on screen.

## Features

- Focus sessions of 25 minutes, short breaks of 5 minutes, and long breaks of 15 minutes.
- A task list with a pinned focus task.
- Daily focus sessions, focus time, and streak statistics, with a date picker for earlier days.
- Offline access after the first successful online visit to a production build.

## Get started

Use Node.js 24 and npm. Clone this repository, then run:

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000).

## Use the timer

1. Choose **Focus (Fokus)**, **Short Break (Istirahat Pendek)**, or **Long Break (Istirahat Panjang)**.
2. Click **Start (Mulai)**. Use **Pause (Jeda)**, **Resume (Lanjutkan)**, **Reset timer**, or **Skip session (Lewati sesi)** as needed.
3. Select **Add task (Tambah tugas)** to create a task. Pin a task to associate it with your focus session.
4. Use the date picker to view daily statistics.

## Your data

Progress is stored in the current browser profile and application address. Other browsers and devices have their own data. To clear tasks, pinned selections, statistics, and cycle progress in this browser, choose **Reset data**, then **Reset all data (Reset semua data)**.

To test offline access, first build and start the production version:

```sh
npm run build
npm start
```

Visit the application while online before disconnecting. The service worker caches the dashboard and its assets for later offline visits.

## Development and checks

The project uses Next.js, React, TypeScript, IndexedDB through idb, and Playwright. The main directories are:

- `app/` for the page, layout, and styles.
- `components/` for the dashboard and timer interface.
- `lib/` for the timer model and browser storage.
- `public/` for the service worker.
- `test/` and `e2e/` for unit and browser tests.

Run the checks from the project directory:

```sh
npm run typecheck
npm test
npm run build
npm exec -- playwright install chromium
npm run test:e2e
```

## License

The project code is available under the [MIT License](LICENSE), copyright franzxml. Icons are provided by [Lucide](https://lucide.dev/license).
