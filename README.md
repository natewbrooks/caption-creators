# Caption Creators

> Developed by team **Burnt Toast** - Nate Brooks, Gabriel Huber, Connor O’Grady, David Borisevich, and Dominick Winningham

<br>

## Getting Started

> This is a [Next.js](https://nextjs.org/) project. To run, make sure you have [Node and npm](https://nodejs.org/en) installed.

1. **Navigate to the directory where you cloned this repository in your preferred IDE.**

    ```bash
    cd '/your/repo/filepath/here'
    ```

2. **Install the project dependencies locally by running the following command:** 

    ```bash
    npm install
    ```

3. **Start the development server:**

    ```bash
    npm run dev
    ```

   - Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.
   - You can open multiple [http://localhost:3000](http://localhost:3000) tabs to utilize the multiplayer functionality locally.
<br>

## Playing

No account, API key, or database is needed. Host a lobby, pick an avatar, and start. One player can play a full game alone, and up to 9 can join with the lobby ID. Lobbies live in memory, so a restart clears them.

<br>

## Environment Variables

Both are optional.

| Variable | Purpose |
| --- | --- |
| `PORT` | Port to listen on. Defaults to `3000`. |
| `YOUTUBE_API_KEY` | Searches YouTube for each submitted keyword. Without it, or when the quota runs out, videos come from a curated list. |

For local development, put them in `.env.local`.

<br>

## Deploying

The app and its websocket server run as one container, on `amd64` or `arm64`.

```bash
docker build -t caption-creators .
docker run --init -p 3000:3000 caption-creators
```

For [Render](https://render.com), create a Blueprint from this repository. `render.yaml` defines a free web service.
