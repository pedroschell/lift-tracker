# Lift Tracker

[Português](README.md) | **English**

Gym workout app with its own server. It logs weight, sets and reps without
internet, shows what was done last time right next to them, and keeps the history
on the server whenever there is a connection.

<p align="center">
  <img src="app/assets/tela-treinos.webp" width="30%" alt="Home screen with the saved workouts">
  <img src="app/assets/tela-carga.webp" width="30%" alt="Load screen, with the loaded barbell, the weight and the sets of the day">
  <img src="app/assets/tela-evolucao.webp" width="30%" alt="Progress screen, with a chart of the weight per session">
</p>

## The problem

Logging weight, sets and reps during a workout, and seeing what was done for that
exercise in the previous session. The signal at the gym is poor, so the app cannot
depend on the network to log anything. And the history has to survive a lost or
replaced phone, which is what justifies having a server.

## What it does

- **Workouts:** you build your own workouts, with exercises, sets and reps, and they
  stay saved on the home screen. The catalog has 46 exercises in SQLite, 41 of them
  illustrated, with search and a muscle group filter, and it accepts custom exercises
  and photos.
- **Load:** weight, reps and sets, with a drawing of the barbell, dumbbell or machine
  loaded with the chosen weight.
- **Progress:** the heaviest weight of each session, in a chart.
- **Sync:** sends and receives on its own. A new phone recovers workouts and history,
  and whatever was deleted stays deleted.

The app interface is in Portuguese.

## Architecture

| Where | What it is | Role |
|---|---|---|
| `app/` | Expo, React Native, TypeScript, expo-sqlite | The SQLite database on the device is the source of truth. Every row is created with a local UUID and a null `synced_at`, which means pending |
| `api/` | Java 21, Spring Boot 3.5, JdbcClient, Flyway | Receives the batch in a single transaction, parent before child, and returns what changed since the device's cursor |
| `docker-compose.yml` | PostgreSQL 17 | Copy of the history, with the sequence that orders the changes |

| Route | What it does |
|---|---|
| `POST /api/sync` | Writes the whole batch or nothing. Resending does not duplicate |
| `GET /api/changes?since=<cursor>` | Returns every row changed after the cursor, including deleted ones. With `since=0`, it restores a new phone |

## Running it

**Database:**

```bash
docker compose up -d db
docker compose exec db psql -U lifttracker -d postgres -c 'create database lifttracker_test'
```

**API:**

```bash
cd api
export SYNC_TOKEN=a-long-random-token
export SYNC_USER_ID=local-user
./mvnw spring-boot:run
```

Flyway applies the migrations on startup. `SYNC_TOKEN` and `SYNC_USER_ID` have no
default value: without them the API refuses to start, instead of starting unlocked.

`SYNC_USER_ID` is the owner of everything this instance writes. It does not have to
match the one in the app: the batch does not carry a `user_id`, and each side uses
its own. Changing the value on a database already in use makes the API reject the
batches, with the reason in the log.

**App:**

```bash
cd app
cp .env.example .env     # fill in your computer's IP on the network and the same token
npx expo start           # scan the QR code with Expo Go
```

Without the `.env`, the app works the same and sync stays off.

**Web version, for development:** `npx expo start --web`. It is served from another
origin, so the API has to allow it: `export CORS_ALLOWED_ORIGINS=http://localhost:8081`.
By default no origin is accepted.

**Tests:**

```bash
cd api && ./mvnw test     # needs the Postgres container running
cd app && npx vitest run
```

The API tests use the `lifttracker_test` database, never the main one. The app tests
run the same SQL text that goes to the device, using Node's built-in SQLite.

## Architecture decisions

### Why there is a Java server

The fair question is why not talk directly to Supabase's PostgREST, which would come
for free with the managed database.

Because the sync engine has to assign the server sequence to each accepted row, apply
the whole batch in a single transaction, in parent before child order, and handle
soft deletes. That is orchestration, and PostgREST does not orchestrate: it exposes
tables. The batch that arrives from a new device brings exercises, routines, sessions
and sets together, and half of it applied is worse than none.

### Why the cursor is a server sequence, not a timestamp

Each accepted row gets a number from a monotonic Postgres sequence. The device stores
"I have seen up to 4312" and asks for what came after.

The first version of this design ordered by the client's `updated_at`. With a
timestamp cursor, a transaction that commits later but carries a time earlier than the
client's cursor is never seen again, and the data is lost without any error. The
device clock never takes part in the decision. `updated_at` exists, but it is
informational.

### Why batches wait in line

The sequence number is assigned on `INSERT`, not on commit. With two batches at the
same time, one could write smaller numbers and finish later: whoever read in between
would store the larger cursor and never see the other batch's rows. Before the first
number, the transaction takes a per-user lock (`pg_advisory_xact_lock`), and sequence
order becomes commit order. There is a test with two truly concurrent batches.

### Why the server has an identity

The cursor only makes sense on the database that issued it. On a recreated server the
sequence starts over from 1, and a device asking for "after 4312" would receive
nothing, with no error. Each database creates a `server_id` once; when it changes, the
device resets its cursor and resends everything.

Restoring an old Postgres backup keeps the `server_id`, and the devices do not notice
that the server went back in time. After restoring, change the id by hand:
`update sync_meta set server_id = gen_random_uuid()`.

### Why the id is a UUID generated on the device

It is what makes sync idempotent. The server runs `INSERT ... ON CONFLICT (id) DO
UPDATE` on the key the device chose, so resending the same batch duplicates nothing,
including in the most common case: the server saved it and the response was lost on
the way.

### Why not PowerSync, ElectricSQL or WatermelonDB

These libraries solve offline-first sync out of the box, and in a commercial product
it would be irresponsible not to consider them. Here they were left out on purpose:
the sync engine is exactly what this repository demonstrates, and using one of them
would defeat the purpose of the project.

In production, the choice would be PowerSync or Electric.

### Why handwritten SQL, without JPA

SQL is the part that matters in this project, and an ORM would hide exactly what is
being demonstrated. `JdbcClient`, with the SQL visible in the file.

## Known and intentional limitations

- **Single user, with a fixed token.** This is not real authentication: it is a shared
  token, checked in a filter, and in the app it is embedded in the bundle. Every table
  already has a `user_id` and every query already filters by it. One more change is
  needed to support login: the catalog has fixed ids, so the table keys have to become
  `(user_id, id)`.
- **Conflicts are resolved per row: the last version to reach the server wins.** Two
  devices editing the same row offline end up with the version of whichever syncs
  last. For a single user, that is enough.
  Two devices offline in the same workout create two sessions for the day, and the set
  count may not match after syncing. If both add the same exercise to the workout, the
  item appears twice.
- **The exercise photo stays on the device only.** It is not uploaded, and a new phone
  goes back to showing the catalog drawing.
- **Expo Go, not an APK.** The device loads the code served by the computer on the same
  network. That works for development, not for taking the app to the gym.

## What comes next

- Standalone APK, a `Dockerfile` for the API and managed Postgres, to use it away from
  the computer.
- Integration tests with Testcontainers.
- Login, with the JWT validated by Spring Boot.

## Credits

Exercise drawings: Everkinetic, CC BY-SA 3.0. Details in
[app/assets/exercicios/CREDITOS.md](app/assets/exercicios/CREDITOS.md) (in Portuguese).

## License

MIT. See [LICENSE](LICENSE).
