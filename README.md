# Mahjong for four

A mahjong table for the phone, with house rules. Practice against three bots, play with friends through the day, and learn the Chinese names of the tiles. A tapped tile shows and says its name.

**Play: https://mrp089.github.io/mahjong/**

On a phone, open the page and add it to the home screen to use it like an app.

## Playing together

1. One person taps **Play with friends**, then **Start a new game**, and sits down.
2. **Send the link** passes the game on.
3. The others open the link and tap their name. Nobody needs an account.

The game waits for everyone, so each person plays whenever they have a moment. Bots can play for people who aren't there yet, and make room for anyone who opens the link later.

The page knows people by the browser they sat down with. In another browser, or in the app on the home screen, open the same link or enter the game code, and the table asks who you are.

Shared games are kept in a small online database, which this page already has. The next section is for anyone who wants to run a copy with a database of their own.

Labels and tips are on in practice and off in games with friends. **Settings** has a switch for each.

## The database for shared games

GitHub Pages only hands out files, so the moves are kept in a Firebase Realtime Database. The free Spark plan is enough and asks for no payment method.

1. Open the [Firebase console](https://console.firebase.google.com/), sign in with a Google account and create a project. Analytics isn't needed.
2. Open **Realtime Database**, choose **Create database**, pick a location and start in **locked mode**.
3. On the **Rules** tab, replace everything with the contents of [`firebase-rules.json`](firebase-rules.json) and publish.
4. On the **Data** tab, copy the database's address. It looks like `https://NAME.firebaseio.com` or `https://NAME.REGION.firebasedatabase.app`.
5. Put the address between the quotes in [`config.js`](config.js) and commit.

The address is visible to everyone, which is fine: the rules decide what people can do with it. Nobody can list the games, and a game opens only with its code. Two things to know:

- Anyone who has a game's link can look at it, take part and remove it. Send it only to the people who play.
- The whole deal is in the game's data. The page hides the other hands, but someone who knows where to look could find them. This is made for friends.

## The rules at this table

- 136 tiles: circles, sticks and ten thousands from 1 to 9, four winds, and red, green and white. Everyone gets 13, the dealer 14.
- A hand is four sets and a pair, with all three suits and at least one 1, 9, wind or dragon. The pair can't be 2s or 8s.
- Open the door with a pung or kong from a thrown tile before taking a series or winning. The winning tile can make that pung.
- A pung, a kong or the winning tile can come from anyone. A series only comes from the player before you.
- With four tiles left in your hand, you can take a tile only to win.
- A hand made only of pungs is free of that last limit and may have a pair of 2s or 8s.

The page has the full list under **Rules**. **Strategy** shows what won most in several hundred thousand simulated hands with these rules, against players of four different skill levels.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `style.css`, `app.js` | The page |
| `engine.js` | The rules |
| `bots.js` | The three bots |
| `names.js`, `audio/` | Tile names, and how they are pronounced |
| `tiles.webp`, `tiles-labels.webp`, `cloth.webp`, `leather.webp`, `dice.svg` | The tiles, the cloth and the case |
| `net.js` | Games with friends |
| `cloud.js`, `config.js`, `firebase-rules.json` | Where those games are kept |

There is nothing to build. To try it on a computer, run `python3 -m http.server` in this folder and open http://localhost:8000.

## Credits

- Recordings: [Audio-CMN](https://github.com/hugolpz/audio-cmn) by Chen Wang and Hugo Pierre Lopez, 2015, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Trimmed and joined for this page, under the same license.
- Lettering: [Alegreya Sans](https://github.com/huertatipografica/Alegreya-Sans), under the SIL Open Font License (`fonts/OFL.txt`). 麻將 on the start page is set in [LXGW Marker Gothic](https://github.com/lxgw/LxgwMarkerGothic), under the same license.
- Tiles, tablecloth and case: drawn after photos of the set this table really plays with. The characters on the tiles are traced from it.
