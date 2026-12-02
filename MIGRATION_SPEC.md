# Backend Migration Specification

This document describes the current Express/SQLite backend and the React Native/Expo client integration as implemented in this repository. It is a behavioral reference for a Spring Boot replacement, not a proposed redesign.

## Runtime and transport

- Express mounts `backend/routes/auth.js` at `/auth` and `backend/routes/entries.js` at `/entries`.
- Default port is `3000` (`PORT` overrides it); listens on `0.0.0.0`.
- CORS is enabled for all origins. JSON request parsing allows up to `10mb`.
- JSON endpoints use `Content-Type: application/json`. Successful responses are JSON except errors returned by framework/middleware may be text or HTML.
- The frontend request helper has a 10 second timeout and displays a JSON response's `error` property as the thrown error message.

## API contract

All request bodies below are JSON. Paths are relative to the API base URL. No endpoint requires authentication in the current backend.

### Authentication and users

| Method and path | Request | Success response | Errors |
|---|---|---|---|
| `POST /auth/register` | `{ "name": string, "surname": string, "email": string, "password": string }` | `201` public user object (below) | `400 {error}` if any field is blank or email lacks `@`; `409 {error}` for duplicate email; `500 {error}` on insert/load failure |
| `POST /auth/login` | `{ "email": string, "password": string }` | `200` public user object | `400 {error}` if email/password blank; `401 {error}` for invalid credentials; `500 {error}` on DB failure |
| `GET /auth/users/:id` | No body | `200` public user object | `404 {error: "User not found."}`; `500 {error}` |
| `PUT /auth/users/:id/profile-picture` | `{ "profilePicture": string }` | `200` public user object after update | `404 {error: "User not found."}`; `500 {error}` |

Public user response shape (password hash is never returned):

```json
{ "id": 1, "name": "Ada", "surname": "Lovelace", "email": "ada@example.com", "profilePicture": "" }
```

`profilePicture` is normalized to the empty string in responses when stored as null. Registration trims name, surname, email and password; email is lowercased. Login trims/lowercases email and trims password. Backend email validation only checks for an `@`; stronger password validation exists in the registration UI, not in the API.

### Journal entries

| Method and path | Request | Success response | Errors |
|---|---|---|---|
| `GET /entries[?limit=N]` | Optional positive integer `limit` query parameter; other/missing/nonpositive values mean no limit | `200` array of entry objects, sorted by `createdAt` descending then `id` descending | `500 {error: "Failed to fetch entries."}` |
| `GET /entries/:id` | No body | `200` entry object | `404 {error: "Entry not found."}`; `500 {error}` |
| `POST /entries` | Entry object (fields below) | `201` inserted entry object including generated `id` and `createdAt` | `400 {error: "Title is required."}`; `500 {error}` |
| `PUT /entries/:id` | Full entry object (same fields as create) | `200` updated entry object | `400 {error: "Title is required."}`; `404 {error: "Entry not found."}`; `500 {error}` |
| `DELETE /entries/:id` | No body | `200 { "success": true, "deleted": 1 }` | `404 {error: "Entry not found."}`; `500 {error: "Delete failed"}` |

Entry fields accepted/returned:

```json
{
  "id": 1,
  "title": "Example",
  "note": "<p>Journal note</p>",
  "type": "Book",
  "rating": "8.5",
  "date": "02.12.2026",
  "imageUrl": "data:image/jpeg;base64,...",
  "noteColor": "#F8F4E3",
  "createdAt": "2026-12-02 12:00:00"
}
```

`id` is an auto-generated integer. On create/update, `title` must be truthy and nonblank after string conversion/trim; the original title value is persisted (the UI submits trimmed string). `note` is trimmed if it is a string, otherwise persisted as an empty string. `noteColor` is restricted to `#F8F4E3`, `#E8F3E8`, `#E7F0FA`, `#F7E7E3`, `#EFE7FA`, `#F2F2F2`; invalid/missing values become `#F8F4E3`. The remaining values (`type`, `rating`, `date`, `imageUrl`) are passed through without server-side validation. Frontend currently sends rating as a string (including `""` for unset), date as `DD.MM.YYYY` or empty string, note as HTML, and image fields as data URLs or empty strings. Sorting uses `createdAt`, not the entry's journal `date`.

## Database schema

SQLite database file: `backend/database.sqlite`. `backend/db.js` creates tables when the server starts and has compatibility alterations for older databases.

### `users`

| Column | SQLite type | Constraints/default | Notes |
|---|---|---|---|
| `id` | INTEGER | Primary key, autoincrement | Public identifier |
| `name` | TEXT | NOT NULL | |
| `surname` | TEXT | NOT NULL | |
| `email` | TEXT | NOT NULL, UNIQUE | Stored lowercased by API |
| `passwordHash` | TEXT | NOT NULL | SHA-256 hex digest in current backend |
| `profilePicture` | TEXT | Nullable | Usually empty string or base64 data URL from client |
| `createdAt` | TEXT | DEFAULT CURRENT_TIMESTAMP | Set by SQLite on insert |

### `entries`

| Column | SQLite type | Constraints/default | Notes |
|---|---|---|---|
| `id` | INTEGER | Primary key, autoincrement | |
| `title` | TEXT | Nullable in schema | API requires nonblank on create/update |
| `note` | TEXT | Nullable in schema | Client stores normalized HTML string |
| `type` | TEXT | Nullable | UI entry types are defined in `src/constants/entryTypes.js`; backend accepts arbitrary values |
| `rating` | TEXT | Nullable | API/client currently use string values |
| `date` | TEXT | Nullable | User-selected journal date, formatted `DD.MM.YYYY` by UI |
| `imageUrl` | TEXT | Nullable | May contain base64 data URL |
| `noteColor` | TEXT | Nullable | API normalizes allowed colors; DB itself does not constrain |
| `createdAt` | TEXT | DEFAULT CURRENT_TIMESTAMP | API sets at create; ordering field |

There is **no foreign key or relationship** between `users` and `entries`, and no `userId` column. Entry APIs list and mutate a global collection. Do not infer ownership from the current login UI. Existing schema migration code adds missing `imageUrl`, `noteColor`, `createdAt` to old entries tables, backfills missing entry `createdAt`, and adds missing `profilePicture` to old users tables.

## Authentication and session/token handling

- The backend has no JWT, opaque access token, cookie session, refresh token, password-reset flow, or authorization middleware.
- Registration/login return the public user object. The client then saves only `{ "userId": id }` locally under key `echojournal-session`.
- Web uses `window.localStorage`; native uses Expo FileSystem `documentDirectory/session.json`.
- `getCurrentUser()` reads that local ID and calls `GET /auth/users/:id`. If there is no ID or that fetch fails, it returns `null`.
- Logout only deletes the local session. It does not call the backend.
- `RequireAuth` gates selected screens based on the local ID plus the public-user lookup, but all backend routes remain callable without this check. User IDs in paths are not checked against an authenticated principal.
- Password storage is plain SHA-256 without salt or work factor. A Spring Boot migration should treat this as a compatibility/security concern and decide how to migrate existing hashes; changing auth to a real token-based flow also requires coordinated frontend changes.

## Frontend expectations and dependencies

### API helper behavior

`src/api/entries.js` owns the shared `request()` helper and all entry functions; `src/api/auth.js` imports that helper. Base URL selection:

1. In development, derive host from Expo host URI and use `http://<host>:3000` when available.
2. Else use `EXPO_PUBLIC_API_BASE_URL`, then Expo `extra.apiBaseUrl`.
3. Else Android emulator uses `http://10.0.2.2:3000`; other platforms use `http://localhost:3000`.

The helper sends JSON content type, uses `fetch` with a 10,000 ms abort timeout, parses JSON by response content type, and throws an `Error` using response JSON `error` when available. It does not attach credentials or tokens.

### Screens and data dependencies

- `AddScreen`: loads an entry by ID for edits; creates or fully updates an entry; if update throws selected route/not-found style errors, it creates a replacement then deletes the old entry. It submits title, type, rating string, formatted date, image data URL, HTML note, and note color. Images are resized (max side 1200) and JPEG compressed before base64 encoding.
- `EntryDeatil` (filename spelling in repository): loads one entry and deletes it; consumes title, note, type, rating, date, image URL and note color.
- `HomeScreen`: loads all entries and current user; deletion reloads all entries. Entry collection is treated as globally visible.
- `MyJournal`: loads all entries, filters/sorts them client-side (including by title/date/type/rating) and deletes/reloads entries.
- `Search`: fetches all entries and searches title/note client-side; there is no server search endpoint.
- `Profile`: fetches all entries and computes statistics client-side (`src/utils/entryStats.js`), fetches the current user, and updates the profile image. Profile image is resized to 500 pixels and sent as a JPEG base64 data URL.
- `LoginScreen` and `RegisterScreen`: call auth APIs, show backend `error` messages, then navigate home. Registration requires at least 8 chars, upper/lowercase and a number in the UI; repeat-password confirmation is UI-only.
- `RequireAuth`: wraps protected UI routes and redirects to `/login` when `getCurrentUser()` returns null.
- `EntryCard`, `HtmlNoteText`, and date/stat utilities consume entry response fields directly; retain property names/casing expected by client (`imageUrl`, `noteColor`, `createdAt`, `profilePicture`).

The app is Expo/React Native for web and native. Relevant runtime dependencies include `expo`, `expo-constants`, `expo-file-system`, `expo-image-manipulator`, `expo-image-picker`, React Native, and `react-native-pell-rich-editor`/`react-native-render-html` for rich note input/rendering. The backend package uses Express, `cors`, and `sqlite3`.

## Spring Boot compatibility checklist

- Preserve the endpoint paths, HTTP methods, JSON field names/casing, status codes, and `{error: message}` error shape or update the client in the same migration.
- Preserve whole-list ordering and positive `limit` handling; client performs filtering/statistics itself.
- Support large JSON payloads for base64 images (current Express JSON limit is 10 MB); account for the HTTP server's request size limits.
- Decide explicitly whether to keep global unauthenticated entry behavior or add ownership/authentication. Adding a user-entry relationship or token requirements changes existing semantics and requires client changes/data migration.
- Store timestamps compatibly or adjust ordering; `createdAt` currently appears as SQLite's timestamp text, while `date` is a separate display-formatted string.
