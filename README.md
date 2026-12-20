# Collab Canvas

A real-time collaborative whiteboard inspired by [Excalidraw](https://excalidraw.com/). Collab Canvas lets users create and work on a shared canvas, collaborate with other users in rooms, and communicate while working together.

The project follows a **local-first approach**: canvas work can be kept in the browser using LocalStorage, while PostgreSQL is used for persistent application data. WebSockets handle live collaboration so updates can be shared between users without repeatedly polling the server.

## Features

- **Collaborative whiteboard** — draw and work on a canvas with other users.
- **Room-based collaboration** — users join a room to collaborate in the same workspace.
- **Real-time drawing updates** — canvas drawing events are broadcast to other connected users in the room over WebSockets.
- **Live cursor movement** — mouse movement events are shared with other room members.
- **In-room chat** — exchange messages while collaborating.
- **Typing and presence events** — the WebSocket server handles typing notifications and online-user broadcasts.
- **Local-first storage** — LocalStorage supports keeping canvas work available in the browser.
- **Persistent data** — PostgreSQL stores application data through Prisma.
- **Authentication** — Better Auth is used for authentication and session handling.

## Tech Stack

| Area | Technologies |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS |
| HTTP API | Node.js, Express 5, TypeScript |
| Real-time communication | WebSockets (`ws`) |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | Better Auth |
| Monorepo | npm workspaces, Turborepo |
| Containerization | Docker, Docker Compose |

## Architecture

The repository is organized as a Turborepo monorepo. The main applications are separated by responsibility:

```text
Collab-Canvas/
├── apps/
│   ├── web/                 # Next.js frontend (port 3001)
│   ├── http-server/         # Express HTTP API (port configured by HTTP_PORT)
│   └── ws-server/           # WebSocket server (port 8080)
│
├── packages/
│   ├── auth/                # Shared Better Auth configuration
│   ├── db/                  # Prisma client, schema and database utilities
│   ├── validation/           # Shared request/message validation schemas
│   ├── ui/                   # Shared UI package
│   ├── tailwind-config/      # Shared Tailwind configuration
│   └── typescript-config/    # Shared TypeScript configuration
│
├── docker/
│   ├── Dockerfile.frontend
│   ├── Dockerfile.backend
│   └── Dockerfile.websocket
│
├── docker-compose.yml
├── package.json
└── turbo.json
```

### How the application works

```text
                         ┌──────────────────────┐
                         │       Browser        │
                         │    Next.js client    │
                         └──────────┬───────────┘
                                    │
                    ┌───────────────┴────────────────┐
                    │                                │
              HTTP requests                    WebSocket connection
                    │                                │
                    ▼                                ▼
          ┌──────────────────┐             ┌──────────────────┐
          │  Express server  │             │  WebSocket server│
          │   HTTP API       │             │   Real-time      │
          └────────┬─────────┘             └────────┬─────────┘
                   │                                │
                   └───────────────┬────────────────┘
                                   ▼
                         ┌──────────────────┐
                         │    PostgreSQL    │
                         │  Prisma / data   │
                         └──────────────────┘
```

1. The user opens the Next.js application in the browser.
2. Authentication and normal application operations use the HTTP API.
3. For live collaboration, the client establishes a WebSocket connection. The WebSocket server checks the user's session before accepting collaboration events.
4. A client joins a room by sending a `join_room` message containing the room slug.
5. The server associates the connected socket with that room. When a user draws, moves their cursor, chats, or sends a typing event, the server broadcasts the corresponding event to the other sockets in that room.
6. LocalStorage supports the local-first canvas experience, while PostgreSQL and Prisma provide persistent application storage.

The WebSocket server currently handles message types including `join_room`, `leave_room`, `canvas_drawing`, `mouse_movement`, `chat`, and `user_typing`.

## Getting Started

### Prerequisites

For the Docker setup:

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) or Docker Engine
- Docker Compose v2

For running the project without Docker:

- Node.js 24 (the Dockerfiles use `node:24-alpine`)
- npm 11.16.0
- PostgreSQL

## Run with Docker

Docker Compose is intended to start the database and the three application services together.

### 1. Clone the repository

```bash
git clone https://github.com/Shivansh-Pandey-4/Collab-Canvas.git
cd Collab-Canvas
```

### 2. Check the Compose configuration before starting

The committed Compose file currently maps the HTTP backend as `3000:3000`, but the Express application defaults to port `4000` unless `HTTP_PORT` is set. Set `HTTP_PORT=3000` in the backend service environment (or change the port mapping to `4000:4000`) so the container port and application port match.

Authentication and browser connection URLs also need to be supplied consistently. The Dockerfiles declare build arguments for the Better Auth and WebSocket URLs, but the committed Compose file does not currently pass all of those arguments/environment variables. Configure the values below for your local setup and wire them into the relevant `build.args` and `environment` sections in `docker-compose.yml`.

Typical local browser-facing values are:

| Variable | Local value / purpose |
|---|---|
| `DATABASE_URL` | `postgresql://postgres:secret@database:5432/postgres` from inside the Compose network |
| `HTTP_PORT` | `3000` if retaining the `3000:3000` backend mapping |
| `BETTER_AUTH_URL` | The URL at which the authentication API is reachable; commonly `http://localhost:3000` for local browser access |
| `PUBLIC_TRUSTED_FRONTED_BETTER_AUTH_URL` | The frontend origin allowed by the HTTP server CORS configuration; commonly `http://localhost:3001` |
| `NEXT_PUBLIC_BETTER_AUTH_URL` | The authentication API URL used by the browser; commonly `http://localhost:3000` |
| `NEXT_PUBLIC_WEBSOCKET_URL` | The browser-facing WebSocket URL; commonly `ws://localhost:8000` |

> **Important:** These URLs are examples for local development. If you change the host ports, use a reverse proxy, or deploy the services, update the URLs and trusted frontend origin accordingly. `NEXT_PUBLIC_*` values are public browser-side configuration and should not contain secrets.

### 3. Build and start the services

After setting the required configuration and correcting the backend port as described above:

```bash
docker compose up --build
```

To run the containers in the background:

```bash
docker compose up --build -d
```

### 4. Open the application

With the default port mappings in `docker-compose.yml`:

| Service | Local address |
|---|---|
| Frontend | http://localhost:3001 |
| HTTP backend | http://localhost:3000 |
| WebSocket server | `ws://localhost:8000` |
| PostgreSQL | Internal Compose service `database:5432` |

The WebSocket container listens on port `8080`, which Compose maps to host port `8000`.


## Run Locally Without Docker

### 1. Clone and install dependencies

```bash
git clone https://github.com/Shivansh-Pandey-4/Collab-Canvas.git
cd Collab-Canvas
npm install
```

### 2. Configure PostgreSQL and environment variables

Create/configure the environment files expected by the applications and shared packages. At minimum, configure the database connection string:

```env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/DATABASE_NAME"
```

Also configure the Better Auth URL, trusted frontend origin, HTTP port, and public frontend WebSocket/auth URLs for your local addresses. Use the variable names listed in the Docker section and check the auth configuration in `packages/auth` for the exact server-side requirements.

### 3. Generate the Prisma client and build shared packages

From the repository root:

```bash
npm run generate:db
npm run build:db
npm run build:auth
npm run build:validation
npm run build:ui
```

If your database schema has pending migrations, apply the project's migrations using the Prisma scripts/configuration in `packages/db`.

### 4. Start the applications

Open separate terminal windows from the repository root:

```bash
# Terminal 1: HTTP API
npm run start:backend
```

```bash
# Terminal 2: WebSocket server
npm run start:wsServer
```

```bash
# Terminal 3: Next.js frontend
npm run dev:frontend
```

The frontend runs on port `3001`. The WebSocket server listens on port `8080`. The HTTP server uses `HTTP_PORT` if supplied and otherwise defaults to `4000`.

## Useful Root Commands

Run these from the repository root:

| Command | Description |
|---|---|
| `npm install` | Install workspace dependencies |
| `npm run dev` | Run workspace development tasks through Turborepo |
| `npm run build` | Build configured workspaces |
| `npm run lint` | Run lint tasks |
| `npm run check-types` | Run TypeScript checks |
| `npm run generate:db` | Generate the Prisma client |
| `npm run build:db` | Build the database package |
| `npm run build:auth` | Build the authentication package |
| `npm run build:validation` | Build the validation package |
| `npm run build:backend` | Build the Express backend |
| `npm run build:wsServer` | Build the WebSocket server |
| `npm run build:web` | Build the Next.js frontend |
| `npm run start:backend` | Start the HTTP backend |
| `npm run start:wsServer` | Start the WebSocket server |
| `npm run start:frontend` | Start the production frontend |
| `npm run dev:frontend` | Start the frontend in development mode |

## Docker Design

Each application has its own Dockerfile:

- **Frontend image:** builds the Next.js application and runs the production server on port `3001`.
- **Backend image:** builds the Express application and required shared packages, then runs database migrations before starting the HTTP server.
- **WebSocket image:** builds the WebSocket application and required shared packages, then starts the WebSocket server on port `8080`.
- **Database service:** runs PostgreSQL. The backend and other services connect to it using the Compose service hostname `database`, not `localhost`.

The Dockerfiles use a multi-stage build. The first stage installs dependencies and compiles TypeScript/shared packages; the runtime stage copies the generated output and production dependencies. This keeps build tooling out of the final runtime image.

## Troubleshooting

### Backend is not reachable

Check that `HTTP_PORT` matches the container port mapping. The Express server defaults to `4000`; the committed Compose mapping expects `3000`.

### Database connection errors

- Confirm the `database` service is healthy: `docker compose ps`.
- From another Compose service, use hostname `database`, not `localhost`.
- Check that `DATABASE_URL` uses the same credentials and database configured for PostgreSQL.

### Authentication or CORS errors

Make sure `BETTER_AUTH_URL`, `NEXT_PUBLIC_BETTER_AUTH_URL`, and `PUBLIC_TRUSTED_FRONTED_BETTER_AUTH_URL` point to the correct reachable URLs/origins. The frontend origin includes the scheme and port, for example `http://localhost:3001`.

### WebSocket connection errors

Check that the WebSocket server is running and that the browser-facing URL points to the host-mapped port, for example `ws://localhost:8000`. The server itself listens on port `8080` inside Docker.

## Contributing

Contributions, bug reports, and feature suggestions are welcome. Feel free to fork the repository and open a pull request.

## Author

**Shivansh Pandey**

- GitHub: [@Shivansh-Pandey-4](https://github.com/Shivansh-Pandey-4)

---

If you find this project useful, consider giving the repository a star!
