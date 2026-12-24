# AugieLab

Small things Mark builds, mostly for fun. Live at [augielab.dev](https://augielab.dev).

Each project lives in its own folder (for example `/pomodoro`), and the home page is a server rack where every project is a rack unit.

**[Dave Card's Ultimate Poker](dave/README.md)** is a poker night with made-up players, built on the games and house rules of Dave Card, its main contributor.

Hosted on Cloudflare Pages: every push to `main` deploys automatically.

## License

MIT License: free to use, copy and change, including for teaching. See [LICENSE](LICENSE).

Classroom edition of the GPS page (one file, works offline): [gps/classroom.html](gps/classroom.html)

After changing `gps/index.html`, rebuild the classroom edition with `python3 tools/build_classroom.py` (run from the repo root).
