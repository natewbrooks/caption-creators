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
   - All tabs of a browser are the same player. To try multiplayer alone, add a private window or another browser.
<br>

## Playing

No account is needed. Host a lobby, pick an avatar, and start. One player can play a full game alone, and up to 9 can join with the lobby ID. Lobbies live in memory, so a restart clears them.

Players who switch apps, close the tab, or press back keep their seat for 15 minutes, and after 10 seconds the game stops waiting for them. The same link or lobby ID brings them back. A lobby closes when everyone exits, or 5 minutes after the last person went away. If the host leaves, another player becomes the host. Anyone else who joins during a game watches as a spectator, and plays once the host returns to the lobby. The host can turn spectators off or let them vote, and picks 1 to 8 rounds.

Players who register with a username and password earn their final score on the leaderboard when a game ends with 2 or more players. The database stores only the username, a password hash, the score, and hashed session tokens. There is no email, so a lost password cannot be reset.

<br>

## Environment Variables

All are optional.

| Variable | Purpose |
| --- | --- |
| `PORT` | Port to listen on. Defaults to `3000`. |
| `DATABASE_URL` | MySQL or MariaDB, as `mysql://user:password@host:3306/database`. Tables are created on startup. Without it, accounts and the leaderboard are unavailable. |
| `YOUTUBE_API_KEY` | Searches YouTube for each submitted keyword and picks from the closest matches. Google allows 100 searches a day for free, and repeated keywords are cached. Without a key, or past the limit, videos come from a short curated list that ignores the keyword. |

For local development, put them in `.env.local`.

<br>

## Deploying

The app and its websocket server run as one container, on `amd64` or `arm64`.

```bash
docker build -t caption-creators .
docker run --init -p 3000:3000 -e DATABASE_URL caption-creators
```

Serve it over HTTPS. Browsers drop the login cookie on plain HTTP, except on `localhost`.

For [Render](https://render.com), create a Blueprint from this repository. `render.yaml` defines a free web service.

<br>

## Testing

`npm test` checks the scoring, search, and account rules. It needs no database.
