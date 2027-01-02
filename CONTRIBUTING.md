# Contributing

There are two ways to help: add a room, or improve the studio itself.

Here for Social Winter of Code? Start with [Taking part in SWoC](#taking-part-in-swoc).

## Add a room

You don't need to write any code. Look through the [open room briefs](https://github.com/quoppagames/escape.quoppa.xyz/issues?q=is%3Aissue%20is%3Aopen%20label%3Aroom) and comment on one with your idea, or propose something different with the **Room idea** form. Once your idea is clear, a maintainer assigns you. Several people can be assigned to one brief, because each of them builds a different room.

Then pick whichever way of building suits you:

| Way | You need | Good for |
| --- | --- | --- |
| [The editor](#build-it-yourself-in-the-editor) | A browser | Your own art and full control |
| [AI Room Builder Mode](#ai-room-builder-mode-claude-code) | [Claude Code](https://claude.com/claude-code) in a terminal | Going from one sentence to a tested room folder |
| [AI Level Architect](#ai-level-architect-in-the-browser) | A browser and any AI chat | Using AI without a command line |

### Build it yourself in the editor

1. Fork this repository, then run `npm install` and `npm run dev`.
2. Build your room in the editor and play it to the end.
3. In the **Room** tab, fill in the title, your name, a description and a cover image. These appear on the cartridge.
4. Choose **Export .zip** and unzip it into `public/levels/your-room-name/`. Use lowercase letters, numbers and hyphens. `level.json` must sit directly in that folder.
5. Add a `CREDITS.txt` to the same folder (see below).
6. Run `npm test`, then restart `npm run dev` and play your room from the shelf.
7. Open a pull request with only that folder in it.

### AI Room Builder Mode (Claude Code)

Describe a room in a sentence and Claude Code designs the puzzles, draws the art, writes `level.json` and `CREDITS.txt`, and runs the checks until they pass.

1. Fork and clone this repository, then run `npm install`.
2. Start Claude Code in the project folder:

   ```sh
   claude
   ```

3. Give it your idea:

   ```text
   /create-room a lighthouse where the lamp has gone out and the keeper left clues in the tide tables
   ```

4. Run `npm run dev` and play the room from the shelf, start to finish. The checks prove it can be won. Only you can tell whether it is any fun. Ask Claude to change anything you don't like, or open the room in the editor.
5. Read `CREDITS.txt` and check it is true. It must name the AI tool, and the art and sound rules below still apply. Your idea must be original too, so no characters or places from books, films or games.
6. Open a pull request with only the new folder in `public/levels/` in it.

The instructions Claude follows are in [`.claude/commands/create-room.md`](.claude/commands/create-room.md).

### AI Level Architect (in the browser)

This is the option without a command line. It works with any AI chat, and you do the copying and pasting.

1. On the home screen, open **AI Level Architect**, describe your room and choose **Copy AI level prompt + schema**.
2. Paste the prompt into any AI chat, then paste its reply back into the studio and choose **Build this room**. The studio explains any mistakes in the reply and draws placeholder art for missing images.
3. Play it, then replace the placeholders and adjust it in the editor.
4. Carry on from step 3 of [Build it yourself in the editor](#build-it-yourself-in-the-editor) to export and submit it.

Unlike `/create-room`, it doesn't write the folder or run the checks for you, so remember `CREDITS.txt` and `npm test`.

### What every room needs

**The idea**
- It is original. It uses no characters, places, names or stories from films, books, games or TV.
- It is suitable for a general audience. Spooky is fine. Gore, hate and sexual content are not.
- No character is based on a real person without their permission.

**The room**
- At least 3 places to look around, counting close-ups.
- At least 3 puzzles, of at least 2 different kinds.
- At least one object to pick up and use, or two to combine.
- Something in the room visibly changes because of what the player did.
- Every answer can be worked out from clues inside the room. Nobody has to guess, or know something from outside.
- Every step has a hint: a gentle nudge first, then the exact answer.
- It has a beginning, a reason to get out, and a proper ending.
- Nothing depends on hearing alone or on telling colours apart.

**How it looks**
- The art is finished. No placeholder pictures are left.
- Everything the player can click is easy to see and to click at 1920 x 1080, at 1280 x 720 and on a phone.
- The story, the art and the puzzles belong together. A lock is there because somebody in the story had a reason to lock it.

### Levels and points

| Level | Time to play | On top of what every room needs | SWoC points |
| --- | --- | --- | --- |
| **Beginner** | about 10 minutes | Nothing more. One good idea, finished properly | 50 |
| **Intermediate** | about 20 minutes | 5 or more puzzles that build on each other, of at least 3 kinds, in 4 or more places | 150 |
| **Advanced** | 40 minutes or more | 10 or more puzzles of at least 4 kinds, in chapters or a full mystery with a journal | 200 |

Time means a new player who hasn't seen the answers. The maintainer sets the level when the room is accepted. Length alone doesn't raise it: a long room has to stay good all the way through.

The level is about how much there is to build. The easy, medium or hard on the cartridge is about how tricky the puzzles are, so a Beginner room can still be a hard one.

**Changes to the studio** use the same three levels:

- **Beginner:** one small fix, a missing test, or clearer instructions.
- **Intermediate:** several related fixes, or one complete feature with its tests.
- **Advanced:** a large feature that works in the player, the editor and the AI prompt, with tests for each.

Each merged pull request counts once, at one level. Please don't split one change into pieces to get more points. The maintainer sets the level during review.

### Art and sound

Only submit files that are one of these:

- **Your own work.** By submitting it, you release it under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- **Someone else's CC0 or public domain work.** Good sources are [Poly Haven](https://polyhaven.com), [Kenney](https://kenney.nl), [OpenGameArt](https://opengameart.org) (filter by CC0) and [Wikimedia Commons](https://commons.wikimedia.org) (check each file).

"Free to use", "royalty free" and "no copyright" are not the same as CC0. Files under CC BY, CC BY-SA, CC BY-NC or a stock site licence can't be accepted. Neither can art, music, characters or logos from existing games, films or books that are still in copyright.

The Pannimoonj room is a one-off exception, a parody explained in the [README](README.md#the-pannimoonj-room-is-an-exception). New rooms must be original.

If you used an AI tool for art or sound, say so in `CREDITS.txt` and name the tool. Its terms must allow you to release the result under CC0.

`CREDITS.txt` lists where every image and sound came from:

```text
The Signal Box, by Your Name

My own work, released under CC0:
  assets/images/signal-box.webp
  assets/images/lamp-key.webp

Third-party, CC0:
  assets/audio/rain.mp3
  https://opengameart.org/content/amb-rain-loop-1
```

### What the checks look for

`npm test` checks every room, and it runs again on your pull request:

- `level.json` is valid and every file it uses is in the folder.
- The room can be won, and the player can never get stuck.
- There is a `CREDITS.txt`.
- The folder is under 30 MB and holds only images, audio, `level.json` and `CREDITS.txt`.
- SVG files contain no scripts.

### How a room is reviewed

A maintainer plays your room and looks at whether:

- the clues are fair
- the hints help
- the things to click are easy to find
- the story, the art and the puzzles belong together
- it is fun

Expect feedback. Most good rooms need a second try, and being asked for changes is not a rejection. When you update your room, say what you changed.

These are closed: copies of an existing room with new names or pictures, rooms that nobody has played, several unfinished rooms at once, and anything you don't have the right to share.

Once your room is published it has its own link, `https://escape.quoppa.xyz/room/your-room-name/`. Its title, description and cover image are what people see when somebody shares it.

## Taking part in SWoC

Welcome to Social Winter of Code, Season 7. It runs from 1 January to 30 March 2027. You are welcome to use your own AI, and you don't need to know how to code.

**One room you are proud of is worth more than five quick ones.** There is no limit on the number of rooms, but finish one before you start the next.

1. **Play two rooms** at [escape.quoppa.xyz](https://escape.quoppa.xyz). Yours should be able to sit beside them on the shelf.
2. **Choose a brief** from the [issues labelled `SWoC27`](https://github.com/quoppagames/escape.quoppa.xyz/issues?q=is%3Aissue%20is%3Aopen%20label%3ASWoC27). Each one is labelled Beginner, Intermediate or Advanced.
3. **Comment with your idea:** the setting, what the player has to do, and one puzzle you are excited about. If somebody already has the same idea, give yours a different twist. "Please assign me" isn't enough on its own, because we need to know what you want to build.
4. **Get assigned.** A brief with other people assigned to it is still open to you, because everybody builds a different room. You can take more than one brief.
5. **Build it** in any of the [three ways](#add-a-room), and check it against [what every room needs](#what-every-room-needs).
6. **Watch somebody play it** without helping them. You will learn more from that than from any check.
7. **Open a pull request** with one new room in it, and fill in the form. Write "For #" and the number of the brief, not "Closes", so that the brief stays open for other people.

For your points to count, register for SWoC with the same GitHub username that opens the pull request. A maintainer has to merge it between 1 January and 30 March 2027, and adds the `SWoC27` label and the level for you. Rooms approved before the season starts are labelled `Merge-On-Jan1` and merged on or after 1 January 2027.

### Time limits

Once you are assigned, open a pull request within:

| Level | Time | If you tell us why you're late |
| --- | --- | --- |
| Beginner | 3 days | up to 7 days in total |
| Intermediate | 5 days | up to 7 days in total |
| Advanced | 7 days | up to 10 days in total |

A draft pull request is fine. Once it is open, take the time you need to finish the room well.

Running late? Tell us why in a comment on the brief, and you get the longer time. After that we unassign you, so that others can see who is active. You are welcome to ask again.

These are this project's own rules, not SWoC-wide ones.

Stuck, or not sure about an idea? Ask in a comment on the brief. We would rather help early than turn a room down later.

## Improve the studio

For anything larger than a small fix, open an issue first so we can agree on the approach. The [README](README.md) explains how the code is organised.

### Before you ask for a bug or an improvement

- Check that the issue is still open, and that nobody is assigned or has a pull request open for it. Room briefs are different: several people can take the same one.
- Tell us briefly, in your own words, how you plan to fix it.
- You are welcome to use AI, but understand and test your work, and be ready to explain it.

Requests on closed issues, or without a plan, may not get a reply.

### Before you open a pull request

- No component may know about a particular room. If a room needs something new, add it to the schema so every room can use it.
- Run `npm test` and `npm run build` before you open the pull request.
- If you changed the interface, also run `npm run test:e2e`. It needs Google Chrome and a dev server on port 5199.

Code contributions are accepted under the [MIT licence](LICENSE).
