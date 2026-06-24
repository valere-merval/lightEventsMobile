# LightEvents Organizer Mobile

React Native / Expo MVP for event organizers working at the door or on the move.

## What is included

- Email + one-time-code login through the existing backend:
  - `POST /api/auth/login/request-code`
  - `POST /api/auth/login/verify`
- Simple local token/session storage with `@react-native-async-storage/async-storage`.
- Organizer event list loaded from `GET /api/events?publishedOnly=false&upcomingOnly=false`.
- Organizer dashboard loaded from `GET /api/dashboard/organizer?email=...`.
- Sales/check-in summary cards.
- QR scanner with `expo-camera` and a manual QR/ticket-code fallback.
- Box office sale form that creates a paid reservation through `POST /api/events/{id}/reservations`.
- MVP operational screens ready for the backend EventOps endpoints:
  - Waitlist
  - Refunds
  - Promos
  - Seating
  - Team
  - Marketing
  - Webhooks/settings

## Project layout

```text
lightEventsMobile/
├── App.tsx              # Single-file Expo UI and screens
├── app.json             # Expo app config + camera permission copy
├── package.json         # Expo/RN dependencies and scripts
├── tsconfig.json        # Strict TypeScript config
├── .env.example         # API base example
└── src/
    ├── api.ts           # LightEvents API client
    ├── storage.ts       # AsyncStorage session helpers
    └── types.ts         # Shared TypeScript types
```

## Configure the API base

The app defaults to:

```text
http://localhost:8080/api
```

For Expo Go on a physical phone, `localhost` points at the phone, not the backend machine. Set the LAN URL before starting Expo:

```bash
cp .env.example .env
# edit .env, for example:
# EXPO_PUBLIC_LIGHTEVENTS_API_BASE=http://192.168.1.50:8080/api
```

For Android emulator, you will usually want:

```text
EXPO_PUBLIC_LIGHTEVENTS_API_BASE=http://10.0.2.2:8080/api
```

## Run locally

```bash
cd /home/ubuntu/.openclaw/workspace/lightevents/lightEventsMobile
npm install
npm run typecheck
npm start
```

Then open with Expo Go, Android emulator, iOS simulator, or web.

## Backend assumptions

The app is intentionally thin and uses the existing LightEvents backend. It expects event objects to include ticket types when available. If an event does not include `ticketTypes`, the box-office screen will show an empty ticket selector until the backend response is expanded or a dedicated ticket endpoint is added.

The waitlist/refunds/promos/seating/team/marketing/webhooks screens are simple MVP shells with local note capture and are ready to wire to the new `/api` EventOps endpoints added in the backend.

## Security note

This MVP stores the API token with AsyncStorage for speed and simplicity. For production builds, prefer a secure storage module such as `expo-secure-store`, add token expiry/refresh behavior, and enforce authorization on all organizer-only backend endpoints.
