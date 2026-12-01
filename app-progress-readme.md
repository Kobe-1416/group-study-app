# Group Study App — Backend Development Progress

> A backend-focused portfolio project for developing practical skills in API design, authentication, relational database design, transactions, authorization, and production-oriented backend engineering.

## 1. Project overview

The Group Study App is intended to help students study together using shared study groups, live study sessions, common notes, progress tracking, discussion, and leaderboards.

The initial version is deliberately focused on a small set of features. The project is also a learning exercise: the backend should demonstrate sound design and engineering practices rather than simply make the features work.

### Planned product features

- Student registration and login.
- Study groups students can create and join.
- Study sessions within groups.
- Participants can join, leave, and see who is currently participating.
- Shared notes that can be associated with study groups and sessions.
- Reading progress (for example, a page or slide number).
- Session chat and help from students who have completed a section.
- Leaderboards for participation, answers, questions, and sessions joined.

The work so far has concentrated on authentication, groups, and the study-session lifecycle.

---

## 2. Technology stack and development environment

| Area | Technology | Current use |
|---|---|---|
| Backend runtime | Node.js | Backend runtime |
| Backend language | JavaScript (ES modules) | Project language; TypeScript is not being used |
| API framework | Express | HTTP API and routing |
| Database | PostgreSQL 15 | Relational database |
| Local database environment | Docker / Docker Compose | Runs PostgreSQL locally |
| Password hashing | Argon2id | Password hashes are stored, not plaintext passwords |
| Validation | Zod | Request validation |
| API testing | Postman | Testing requests, cookies, and responses |
| Frontend | React 19 + Vite | Scaffolded frontend; backend remains the main focus |
| Version control | Git + GitHub | Repository and development history |

### Local PostgreSQL

The PostgreSQL container currently used for development is:

- Container name: `postgres-dev`
- Image: `postgres:15`
- Local port: `5432`
- Database: `group_study_db`
- Database user: `devuser`

The Group Study App database is separate from the existing `devdb` database in the same PostgreSQL container.

### Useful local commands

Start or inspect the container:

```powershell
docker ps
```

Connect to the Group Study App database:

```powershell
docker exec -it postgres-dev psql -U devuser -d group_study_db
```

List databases in `psql`:

```sql
\l
```

Switch databases:

```sql
\c group_study_db
```

List tables:

```sql
\dt
```

Inspect a table:

```sql
\d users
```

Exit `psql`:

```sql
\q
```

---

## 3. Repository and backend structure

The repository uses separate frontend and backend folders at its root:

```text
group-study-app/
├── client/
│   ├── public/
│   ├── src/
│   ├── index.html
│   ├── package.json
│   └── ...
├── server/
│   ├── migrations/
│   │   └── 001_initial_schema.sql
│   ├── scripts/
│   │   └── migrate.js
│   ├── src/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── groups/
│   │   │   └── sessions/
│   │   ├── middleware/
│   │   ├── app.js
│   │   ├── db.js
│   │   └── index.js
│   ├── .env
│   ├── package.json
│   └── ...
├── docker-compose.yml
├── .gitignore
├── README.md
└── ...
```

The exact contents of individual modules may evolve as the project grows.

### Important backend files

- `src/index.js`: starts the backend server.
- `src/app.js`: configures the Express application and mounts routes/middleware.
- `src/db.js`: establishes the PostgreSQL connection pool.
- `migrations/`: versioned SQL database changes.
- `scripts/migrate.js`: migration runner.
- `modules/auth/`: authentication functionality.
- `modules/groups/`: study-group functionality.
- `modules/sessions/`: study-session functionality.
- `middleware/`: reusable request middleware such as authentication and group-membership checks.

The backend is started from the `server` directory so environment-variable loading resolves the `server/.env` file:

```powershell
npm run dev
```

The database connection is configured through `DATABASE_URL` in `server/.env`. The actual `.env` file should not be committed to Git.

---

## 4. Database and migration status

The first migration, `001_initial_schema.sql`, was applied successfully to `group_study_db`.

The migration runner reported:

```text
Applied migration: 001_initial_schema.sql
```

The `schema_migrations` table records which migrations have been applied. The migration approach is intended to make schema changes repeatable and trackable between development and deployment environments.

### Current tables

There are **11 tables** in the current database.

| Table | Purpose |
|---|---|
| `users` | Student accounts and password hashes |
| `auth_sessions` | Server-side authentication-session records |
| `study_groups` | Study groups |
| `group_members` | Membership and group roles |
| `study_sessions` | Study sessions within groups |
| `session_participants` | Participation records for individual study sessions |
| `documents` | Metadata for study documents/notes |
| `session_documents` | Association between documents and sessions |
| `reading_progress` | Participant progress through session material |
| `messages` | Session discussion/chat messages |
| `schema_migrations` | Migration tracking |

The exact column definitions for the notes, progress, and message tables should be confirmed from PostgreSQL before their respective features are implemented.

### 4.1 `users`

Stores student account data.

Known columns:

| Column | Type | Purpose |
|---|---|---|
| `id` | `uuid` | Primary key; generated by PostgreSQL |
| `email` | `text` | Student email |
| `display_name` | `varchar(100)` | Display name |
| `password_hash` | `text` | Argon2id password hash |
| `created_at` | `timestamptz` | Account creation timestamp |
| `updated_at` | `timestamptz` | Last update timestamp |

Design constraints and indexes:

- Primary key on `id`.
- Unique index on `lower(email)`, so email uniqueness is case-insensitive.
- Display name length is constrained to 2–100 characters after trimming.
- Email length is constrained to 3–320 characters after trimming.
- Passwords are hashed using Argon2id; plaintext passwords are not stored.

### 4.2 `auth_sessions`

Stores server-side authentication-session records.

Known columns:

| Column | Type | Purpose |
|---|---|---|
| `token_hash` | `char(64)` | Primary key; hash of the session token |
| `user_id` | `uuid` | Account associated with the session |
| `created_at` | `timestamptz` | Session creation timestamp |
| `expires_at` | `timestamptz` | Session expiration |
| `revoked_at` | `timestamptz` | Revocation timestamp, nullable |

Design constraints and indexes:

- `token_hash` is the primary key.
- `user_id` references `users(id)` with cascading deletion.
- An expiry check requires `expires_at > created_at`.
- Index on `expires_at`.
- Index on `user_id`.

The browser receives the session cookie, while the server-side record allows the session to be checked and revoked. The database stores the token hash rather than the raw token.

### 4.3 `study_groups`

Stores study-group information.

Known columns:

| Column | Type | Purpose |
|---|---|---|
| `id` | `uuid` | Primary key |
| `name` | `varchar(120)` | Group name |
| `description` | `text` | Optional description |
| `join_code` | `varchar(20)` | Unique group join code |
| `created_by` | `uuid` | Account that created the group |
| `created_at` | `timestamptz` | Creation timestamp |

Design constraints and indexes:

- Primary key on `id`.
- Unique constraint on `join_code`.
- `created_by` references `users(id)`.
- Group name must be 2–120 characters after trimming.
- Groups are referenced by membership, document, and study-session records.

### 4.4 `group_members`

Represents membership in a study group. This is a many-to-many relationship between users and groups.

Known columns:

| Column | Type | Purpose |
|---|---|---|
| `group_id` | `uuid` | Group |
| `user_id` | `uuid` | Member |
| `role` | `varchar(10)` | `owner` or `member` |
| `joined_at` | `timestamptz` | Membership timestamp |

Design constraints and indexes:

- Composite primary key: `(group_id, user_id)`.
- `group_id` references `study_groups(id)` with cascading deletion.
- `user_id` references `users(id)` with cascading deletion.
- Role is constrained to `owner` or `member`.
- Index on `user_id`.

The group creator is automatically added as the group owner. A student joining a group is represented by a row in this table.

### 4.5 `study_sessions`

Stores study sessions created within a group.

Known columns:

| Column | Type | Purpose |
|---|---|---|
| `id` | `uuid` | Primary key |
| `group_id` | `uuid` | Parent group |
| `created_by` | `uuid` | Session creator |
| `title` | `varchar(160)` | Session title |
| `join_code` | `varchar(20)` | Unique session code |
| `status` | `varchar(10)` | `active` or `ended` |
| `started_at` | `timestamptz` | Start timestamp |
| `ended_at` | `timestamptz` | End timestamp; nullable while active |

Design constraints and indexes:

- Primary key on `id`.
- Unique constraint on `join_code`.
- `group_id` references `study_groups(id)` with cascading deletion.
- `created_by` references `users(id)`.
- Title length is 2–160 characters after trimming.
- Status/time constraint: an active session must have `ended_at IS NULL`; an ended session must have `ended_at IS NOT NULL` and `ended_at >= started_at`.
- Index on `(group_id, started_at DESC)`.

### 4.6 `session_participants`

Represents a student's participation in a study session.

Known columns:

| Column | Type | Purpose |
|---|---|---|
| `session_id` | `uuid` | Study session |
| `user_id` | `uuid` | Participant |
| `joined_at` | `timestamptz` | Join timestamp |
| `left_at` | `timestamptz` | Leave timestamp; null while active |

Design constraints and indexes:

- Composite primary key: `(session_id, user_id)`.
- Both foreign keys cascade when the referenced session or user is deleted.
- Index on `user_id`.
- A check constraint requires `left_at` to be null or at least `joined_at`.

The row is retained when a participant leaves. Rejoining reactivates the row and resets its `joined_at` and `left_at`, so this table currently tracks the latest participation state rather than a complete history of every join/leave event.

### 4.7 Remaining initial-schema tables

These tables exist, but their detailed definitions should be inspected before implementing their associated features.

| Table | Intended responsibility |
|---|---|
| `documents` | Store note/document metadata and ownership or group association |
| `session_documents` | Link documents to study sessions |
| `reading_progress` | Store participant progress through material, such as page or slide position |
| `messages` | Store messages associated with study sessions and participants |
| `schema_migrations` | Track applied SQL migrations |

Known relationship details from the current schema:

- `documents.uploaded_by` references `users(id)`.
- `documents.group_id` references `study_groups(id)` with cascading deletion.
- `session_documents.session_id` references `study_sessions(id)` with cascading deletion.
- `messages.session_id` references `study_sessions(id)` with cascading deletion.
- The messages author relationship uses the composite session/participant identity (`session_id`, `author_id`) referencing `session_participants` (`session_id`, `user_id`).
- `reading_progress` references session participation through the composite (`session_id`, `user_id`) relationship and cascades on deletion of the referenced participation.

---

## 5. Health and database connectivity endpoints

These operational endpoints were implemented and tested.

| Method | Endpoint | Purpose | Verified result |
|---|---|---|---|
| `GET` | `/health` | Check whether the API is running | `200`, `{"status":"ok"}` |
| `GET` | `/health/db` | Check API-to-PostgreSQL connectivity | `200`, database connected |

Tested using:

```powershell
curl.exe http://localhost:3000/health
```

Example response:

```json
{
  "status": "ok"
}
```

Database connectivity:

```powershell
curl.exe http://localhost:3000/health/db
```

Example response:

```json
{
  "status": "ok",
  "database": "connected"
}
```

---

## 6. Authentication — completed

Authentication has been implemented and tested in Postman.

### Authentication endpoints

| # | Method | Endpoint | Purpose |
|---|---|---|---|
| 1 | `POST` | `/api/auth/register` | Create an account |
| 2 | `POST` | `/api/auth/login` | Authenticate and create a session |
| 3 | `GET` | `/api/auth/me` | Retrieve the authenticated user's account/session context |
| 4 | `POST` | `/api/auth/logout` | Revoke the current session |

### 6.1 Registration

**Request**

```http
POST /api/auth/register
Content-Type: application/json
```

```json
{
  "displayName": "Test Student",
  "email": "test@example.com",
  "password": "SecurePassword123!"
}
```

**Verified behavior**

- An account is created in `users`.
- Password is hashed using Argon2id.
- The response returns account details without the password hash.
- Duplicate email registration is rejected.
- Email uniqueness is case-insensitive at the database level.

A duplicate registration was tested and returned:

```json
{
  "error": "Email already registered"
}
```

The database constraint is the ultimate uniqueness safeguard; the API handles the conflict rather than allowing duplicate accounts.

### 6.2 Login

**Purpose**

- Validate credentials.
- Verify the password against the stored Argon2id hash.
- Create a server-side authentication session.
- Return a session cookie for subsequent authenticated requests.

Login has been tested successfully.

### 6.3 Authentication session and cookies

The cookie carries the session token to the browser. The server validates the token against its server-side session record, including its expiry and revocation status.

The database stores a hash of the session token, not the raw token.

### 6.4 Current-user endpoint

`GET /api/auth/me` provides a way for the client to retrieve the authenticated user's identity/context, using the current session cookie.

### 6.5 Logout

Logout revokes the current server-side authentication session. The user can no longer use that revoked session to access protected endpoints.

### 6.6 Authentication middleware

`requireAuth` protects routes requiring a logged-in user.

The middleware establishes the authenticated user context used by downstream controllers/services (for example, `req.user.id`).

---

## 7. Study groups — completed

Study-group functionality has been implemented and tested.

### Group endpoints

| # | Method | Endpoint | Purpose |
|---|---|---|---|
| 5 | `POST` | `/api/groups` | Create a group |
| 6 | `GET` | `/api/groups` | List groups the authenticated user belongs to |
| 7 | `POST` | `/api/groups/join` | Join a group using its join code |
| 8 | `GET` | `/api/groups/:groupId` | Retrieve group details |
| 9 | `GET` | `/api/groups/:groupId/members` | List group members |

### 7.1 Creating a group

A group is created with its name and optional description. A join code is generated.

**Example request**

```http
POST /api/groups
Content-Type: application/json
```

```json
{
  "name": "Real Analysis Study Group",
  "description": "Preparing for our Real Analysis exams"
}
```

**Verified behavior**

- Group creation succeeds.
- A unique join code is generated.
- The creator is automatically added to `group_members`.
- The creator is assigned the `owner` role.
- The group and owner membership are created transactionally.

### 7.2 Joining a group

A second test account was created and successfully joined the group.

The join operation creates a membership record in `group_members`. The composite primary key prevents duplicate membership rows for the same group/user combination.

The successful membership was verified in PostgreSQL:

```sql
SELECT
    g.name AS group_name,
    u.display_name,
    gm.role,
    gm.joined_at
FROM group_members gm
JOIN study_groups g ON g.id = gm.group_id
JOIN users u ON u.id = gm.user_id
ORDER BY gm.joined_at;
```

Verified example state:

- The creator had the `owner` role.
- The second student had the `member` role.

### 7.3 Listing a user's groups

`GET /api/groups` returns the groups the authenticated user belongs to, including group details and membership information.

This endpoint was tested successfully using the second account.

### 7.4 Group-membership middleware

`requireGroupMember` is used to protect group-scoped functionality.

This allows a route to ensure the requester belongs to the relevant group before proceeding.

---

## 8. Study sessions — completed

Study-session creation, listing, joining, leaving, participant listing, and ending have been implemented.

### Session endpoints

| # | Method | Endpoint | Purpose |
|---|---|---|---|
| 10 | `POST` | `/api/groups/:groupId/sessions` | Create a session within a group |
| 11 | `GET` | `/api/groups/:groupId/sessions` | List sessions within a group |
| 12 | `POST` | `/api/sessions/:sessionId/join` | Join a study session |
| 13 | `POST` | `/api/sessions/:sessionId/leave` | Leave a study session |
| 14 | `GET` | `/api/sessions/:sessionId/participants` | List active participants |
| 15 | `POST` | `/api/sessions/:sessionId/end` | End a session |

### 8.1 Create a study session

**Request**

```http
POST /api/groups/:groupId/sessions
Content-Type: application/json
```

```json
{
  "title": "Real Analysis - Week 7"
}
```

**Verified behavior**

- The requester must belong to the parent group.
- A session is created with a unique join code.
- The session is initially `active`.
- The creator is automatically added as a participant.
- Session creation and creator participation are wrapped in a transaction.

### 8.2 List group sessions

`GET /api/groups/:groupId/sessions`

Returns sessions for the group, including session status and the count of active participants.

Active participants are counted using participation records where `left_at IS NULL`.

### 8.3 Join a study session

`POST /api/sessions/:sessionId/join`

**Behavior**

- The requester must be a member of the session's parent group.
- The session must be active.
- A participant row is created.
- A duplicate join while currently participating is rejected.
- If a student previously left, their participation row can be reactivated.

### 8.4 Leave a study session

`POST /api/sessions/:sessionId/leave`

**Behavior**

- Marks the participant's `left_at` timestamp.
- Does not delete the participant row.
- Rejects a leave request if the student is not currently participating.

### 8.5 List active participants

`GET /api/sessions/:sessionId/participants`

Returns participants whose `left_at IS NULL`.

The requester must be a member of the session's parent group.

### 8.6 End a study session

`POST /api/sessions/:sessionId/end`

**Verified behavior**

- The session creator can end the session.
- The group owner can end a session created by another group member.
- Ordinary group members cannot end sessions they are not authorized to end.
- An ended session cannot be ended a second time.
- The session's status changes from `active` to `ended`.
- `ended_at` is recorded.
- All currently active participants have their `left_at` timestamps set.
- The session update and participant updates occur in one transaction.

The successful end-session response was verified in Postman.

### 8.7 Session authorization and lifecycle rules

| Scenario | Expected behavior |
|---|---|
| Group member creates a session | Allowed |
| Non-member attempts session creation | Denied |
| Group member joins an active session | Allowed |
| Participant joins twice without leaving | Conflict |
| Participant leaves | Participation marked as inactive |
| Participant rejoins after leaving | Participation row reactivated |
| Group member views participants | Allowed if group membership is valid |
| Creator ends the session | Allowed |
| Group owner ends another member's session | Allowed |
| Ordinary member ends an unauthorized session | Forbidden |
| Non-member attempts to access session | Not found/denied by service |
| Join ended session | Conflict |
| End an already-ended session | Conflict |

---

## 9. Current endpoint count

At this milestone:

- **4 authentication endpoints**
- **5 study-group endpoints**
- **6 study-session endpoints**
- **15 main application API endpoints**
- **2 operational health endpoints**

That gives **17 implemented endpoint paths** documented in this README, including the two health checks.

The endpoints have been exercised using Postman as the main testing tool. Authentication cookies are used for protected requests.

---

## 10. Backend concepts already applied

The project has already incorporated several important backend concepts.

### Relational modeling

- PostgreSQL as the source of truth.
- Primary keys and foreign keys.
- Unique constraints.
- Composite primary keys.
- Check constraints.
- Indexes.
- Many-to-many relationships through join tables.
- Cascading deletion where appropriate.

### Database transactions

Transactions have been used for operations where multiple database changes must succeed or fail together, including:

- Creating a group and adding its owner membership.
- Joining a group where related operations need consistency.
- Creating a session and automatically adding its creator.
- Joining and leaving sessions.
- Ending a session and updating active participants.

### Authorization

- Authentication middleware identifies the user.
- Group-membership middleware restricts group-scoped routes.
- Session access checks membership of the parent group.
- Session-ending logic checks creator and group-owner authority.

### Input validation

Zod is used to validate request data and UUIDs in the implemented session functionality.

### Security

- Argon2id password hashing.
- Server-side sessions.
- Cookie-based authentication.
- Session expiry and revocation.
- Unique constraints enforced in PostgreSQL.
- Authenticated routes.
- Membership checks.
- Role checks.
- Validation of request inputs.

These are foundations, not a claim that the backend is production-hardened. Security controls such as rate limiting, broader abuse prevention, production cookie configuration, deployment secrets, and full security review still need to be addressed and verified.

### Concurrency and consistency

- Transactions are used for multi-step changes.
- Database constraints are relied on for uniqueness and referential integrity.
- Session rows are locked during relevant session state changes.
- Session lifecycle rules are enforced at both application and database levels where applicable.

---

## 11. Testing performed

### Authentication

- Account registration.
- Duplicate email registration.
- Password hashing in PostgreSQL.
- Login.
- Cookie/session creation.
- Authenticated requests.
- Logout/session revocation.

### Groups

- Create group.
- Automatic owner membership.
- Create a second test account.
- Join a group using the join code.
- Verify owner/member roles in PostgreSQL.
- List groups for the logged-in user.

### Sessions

- Create a session.
- Automatically add the creator as a participant.
- List group sessions.
- Join a session using a second account.
- Leave a session.
- View active participants.
- End a session.
- Verify the session's `status` and `ended_at` in PostgreSQL.
- Verify participant `left_at` updates when a session ends.

Testing has mainly been performed through Postman and direct PostgreSQL inspection. Automated integration tests have not yet been documented as implemented.

---

## 12. Current limitations and not-yet-implemented features

The following are future work, not completed functionality.

- PDF/document upload handling.
- Actual file storage and file-serving authorization.
- Notes association and session-document workflows.
- Reading progress update endpoints.
- Session chat endpoints and real-time delivery.
- WebSockets.
- Leaderboards and ranking logic.
- Redis.
- Automated unit and integration tests.
- Rate limiting and additional abuse prevention.
- Production deployment.
- Production database configuration and migration execution.
- Cloud file storage.
- Monitoring, structured logging, and operational alerting.
- Production security review.
- Frontend workflows beyond the initial scaffold.

The session join code is generated, but the current joining workflow is implemented through the session ID. Joining by session join code can be added if the product/UI requires it.

---

## 13. Next milestone — shared study notes

The next feature is shared PDF notes.

The existing `documents` and `session_documents` tables will be inspected before writing upload code.

The intended implementation will cover:

1. Uploading a PDF.
2. Validating file type and size.
3. Storing the actual file outside PostgreSQL.
4. Storing metadata in PostgreSQL.
5. Associating notes with groups and sessions.
6. Protecting file access with authorization.
7. Avoiding unsafe file-name/path handling.
8. Later moving local development storage to a suitable cloud-storage provider.

PostgreSQL will store document metadata and relationships rather than the PDF bytes themselves, unless a deliberate alternative design is chosen.

---

## 14. Project philosophy

This project is being built incrementally.

Each feature should:

- Have a clear data model.
- Have a defined API contract.
- Validate its input.
- Enforce authentication and authorization.
- Use transactions when multiple writes must remain consistent.
- Handle failure cases.
- Be tested in Postman and, eventually, automated tests.
- Be documented.
- Be evaluated for production-readiness before deployment.

The aim is to build a functional app while developing the ability to explain and defend the backend architecture and engineering decisions in a technical interview.

---

## 15. Current milestone

**Completed:** Initial schema, health checks, authentication, groups, and study-session lifecycle.

**Next:** Inspect the existing document tables and implement shared PDF notes.
