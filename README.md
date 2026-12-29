<p align="center"><img src="Shared/img/mediahub-logo.svg" alt="Mediahub" width="440"></p>

# Mediahub

Mediahub is a self-hosted **Video + Manga library** that runs on your own computer. It is a small PHP application with SQLite databases, a vanilla JavaScript interface and a PHP command line helper for video conversions. No framework, no build step and no external database server are needed.

## Features

- **Video library**: folders of videos with thumbnails, ffprobe metadata, subtitles, bookmarks, resume positions, tags, filters, sorting, collections and playback statistics.
- **Manga library**: image folders and CBZ/ZIP chapters, covers, page thumbnails, bookmarks, reading positions, favorites, sorted series, and a shared name dictionary.
- **Accounts**: guest, member and owner roles, invitations, per-account favorites/positions, sign-in pages and password management.
- **Privacy and phone support**: privacy blur, panic key, sign-out controls, responsive layouts, and automatic reduction of decorative animations on phones.
- **Housekeeping**: a recycle bin for deleted videos and manga, full backup export/restore, safety copies, and library scans that tolerate offline drives.
- **No front-end build**: the browser loads the PHP pages and static JavaScript/CSS files directly.

## Requirements

- **PHP 8.0 or newer**, 64-bit. The repository uses functions introduced in PHP 8.0.
  - Required: `pdo_sqlite` / SQLite support and `mbstring`.
  - Optional: `gd` (fallback for image thumbnails, account avatars and data-saver copies when cwebp is not installed; without either, manga covers use the original pictures and avatar uploads are refused), `zip` (CBZ/ZIP manga) and OPcache (recommended for speed).
- **ffmpeg + ffprobe** for video thumbnails, probing metadata, previews and conversions. They are optional if you only want basic playback, but videos without them have less metadata/thumbnail support.
- Recommended: **cwebp** (from the WebP tools, package `webp`) makes data-saver manga copies, cover/page thumbnails and account avatars about twice as fast as GD and outputs WebP. `run.sh` and `start.bat` check for a working `cwebp` in `bin/` and on `PATH` first; if none is found they offer to download the official libwebp build into `bin/` (Linux x86-64/aarch64 and Windows x64). Without it PHP GD does the same work (JPEG for thumbnails/avatars) and stays enabled in the bundled PHP as the fallback. Set `MEDIAHUB_CWEBP` to a path to choose a specific cwebp binary, or `0` to turn it off (the launchers then do not download one).
- A modern browser.
- For the included Linux launcher: `curl`, `tar` and `xz` on first run if it needs to download the bundled PHP/ffmpeg (Linux x86-64 only), and `curl`, `tar` + `gzip` for cwebp on Linux x86-64/aarch64.

## Run it

### Linux

```sh
chmod +x run.sh
./run.sh            # asks for a port (default 8080), then whether to ask every run or remember it
./run.sh 9000       # port 9000 without asking
./run.sh --change-port   # ask again and update the remembered port
```

On Linux x86-64, `run.sh` downloads PHP 8.3 and ffmpeg into `bin/` once (later starts use the local copies). Elsewhere it uses your system `php`, `ffmpeg` and `ffprobe`. On Linux x86-64/aarch64 it also uses your system `cwebp` if it is installed, otherwise it offers to download the official static `cwebp` into `bin/` (which takes priority for image work). The remembered port is saved in `bin/.run-port` (ignored by git and blocked from the web); run `./run.sh --change-port` (or `--reset-port`) to change it instead of deleting the file. A port argument or `PORT=9000` overrides it for that run only. If the chosen port is already in use, the launcher reports it and offers the next free port. The server listens on all interfaces so a phone on the same network can reach it; the printed LAN address is the one to open on the phone.

### Windows

Use `start.bat` (optionally `start.bat 9000`). It asks for the port on first run, remembers the choice in `bin\.run-port`, and offers the next free port when the chosen one is already in use. Run `start.bat --change-port` to choose again. It sets up the bundled PHP and ffmpeg the same way, and checks for `cwebp` (in `bin\`, on `PATH` or set in `MEDIAHUB_CWEBP`); if missing, it offers to download `cwebp.exe` into `bin\`. If the hub is already behind Apache/XAMPP, point that web server at the project folder instead of using the launcher.

### Existing web server

Serving the project folder with Apache works with the included `.htaccess` files. Whatever server you use, **do not expose `storage/`, `database/`, `bin/` or `tests/` directly**: media must be streamed through `Shared/media.php`, and private data (`*.db`, `*.json`, accounts, backups) must be denied. The bundled `router.php` implements this for PHP's built-in server, including byte-range streaming for seeking. On Nginx or another server, reproduce those blocks and use the PHP handler for the app.

### First run

1. Open the address printed by the launcher, normally `http://localhost:8080`.
2. Put videos in `storage/videos/` and manga folders/archives in `storage/manga/`, then scan from the Video/Manga screens.
3. A visit from this computer is treated as the owner. To use the hub from a phone, another computer, or through a tunnel, open **Settings → Security & Privacy → Accounts** and create an owner account (or an invitation for a member). Sign in with that account on the other device.
4. Guests are read-only visitors and are enabled by default. You can switch guest access off in Accounts.

Roles:

| Role | What it can do |
| --- | --- |
| Guest | Browse and watch/read when guest access is enabled. |
| Member | Personal progress/favorites, library reads, scanning and tag edits. |
| Owner | Accounts, deletion/rename/organizing actions, recycle bin, backups and system/speed settings. |

The first owner account is special: until one exists, the Accounts screen offers to create it. Accounts and passwords are stored in SQLite; session cookies contain random tokens whose hashes are stored in the database.

## Direct localhost access, proxies and tunnels

Mediahub's "owner by default on localhost" behaviour is deliberately narrow:

- The TCP connection must come from a loopback address.
- The `Host` header must name a loopback host (`localhost`, `127.0.0.1`, `[::1]` or an equivalent loopback address).
- The request must have **no proxy/forwarding headers** (`X-Forwarded-For`, `X-Real-IP`, `Forwarded`, `Via`, `X-Forwarded-Host`, `X-Forwarded-Proto`, `CF-Connecting-IP`, etc.).

If any one of those is false, the request is not the automatic owner. An owner who signed in with the owner account can still use the hub through a tunnel or reverse proxy. Forwarding headers from a tunnel therefore never promote an anonymous request to owner, and forwarding a loopback address never changes that rule.

**Important caveat:** a forwarder that strips *all* forwarding headers **and** rewrites the `Host` header to `localhost` while connecting from loopback looks exactly like a direct local visit. Mediahub cannot distinguish that setup. Configure your tunnel/proxy to preserve `Host` and forwarding headers, and keep the hub's port reachable only through that proxy. For example, do not expose the raw built-in-server port to the internet and also put a header-stripping proxy in front of it.

The **Settings → Security & Privacy → Accounts → "A proxy or tunnel runs on this computer"** option (`trust_proxy`, stored in `storage/sessions.json`) only tells Mediahub to read the visitor's address from forwarding headers (for LAN/public detection, warnings and rate limiting). It never changes who is the owner. Only enable it when requests really arrive through a local proxy; otherwise clients could spoof their apparent address.

For HTTPS, either serve the hub over HTTPS itself or make sure your proxy sends `X-Forwarded-Proto: https`.

## Your data

Runtime data is ignored by git; back up the folders that matter to you.

| Path | Contents |
| --- | --- |
| `storage/videos/` | Video files (and sidecar subtitles). |
| `storage/manga/` | Manga folders and `.cbz`/`.zip` archives. |
| `database/` | SQLite databases (`library.db`, `users.db`, `dict.db`, social data). Kept outside `storage/` so a storage wipe does not remove accounts and dictionaries. |
| `storage/s/<account-id>/` | Per-account video/manga state for non-owner accounts. The owner's state lives directly under `storage/`. |
| `storage/thumbs/`, `storage/web/`, `storage/mthumbs/`, `storage/mcache/`, `storage/variants/`, `storage/cache/` | Generated thumbnails, previews, manga caches, converted copies and temporary caches. Usually safe to regenerate. |
| `storage/recycle bin/` | Deleted videos and manga. |
| `storage/backups/` | Full-backup safety copies made before a restore. |
| `bin/` | Downloaded PHP/ffmpeg binaries on Linux/Windows launchers; never served over the web. |

The app blocks direct web access to `database/`, `bin/` and most of `storage/`. If you move to another web server, preserve those protections.

## Deleting, restoring and backups

**Recycle bin.** Deleting a video moves the file and its matching sidecar subtitles to `storage/recycle bin/videos/`; deleting a manga folder/archive moves it to `storage/recycle bin/manga/`. The original path, video tags and favorite status are recorded in `storage/binindex.json`. The Recycle Bin screen (owner) can restore items to their original path, purge them, or empty the bin. Restoring a video re-adds its library row, tags and favorite; restoring manga moves its favorite back out of the trash state.

**Full backup.** Open **Settings → This device & Sync → This device → Full backup** to download one JSON file. It contains settings, tags, favorites, tag types, collections, bookmarks, watch positions and statistics — not the video/manga files and not the accounts. The same functions are available as owner-only API calls:

- `GET Shared/api/backup.php?a=export`
- `POST Shared/api/backup.php?a=import` with form field `data=<backup JSON>`

Restoring:

- Settings, collections, tag types and bookmarks from the backup replace the current ones.
- Tags, favorites, positions, segments and statistics are merged; an existing newer position is kept.
- Before anything is changed, the current state is written to `storage/backups/before-restore-<date>.json`; only the five most recent safety copies are kept.
- Video positions, bookmarks, segments and per-video stats are exported keyed by **file path**, then mapped back to current database IDs on import. A backup still works after the video library has been rebuilt.
- If the backup file is invalid, it is rejected with an error and no safety copy or restore is made.

## Scans and offline drives

The video scanner is written for libraries on removable or network drives:

- If `storage/videos/` is missing entirely, a scan reports 0 and leaves the library database untouched.
- If a scan sees no files at all, it does not purge existing rows (the drive is probably unmounted).
- A top-level folder under `storage/videos/` that contains only `.` and `..`, or a dangling top-level symlink, is treated as an offline drive mount. Rows below it are kept; a missing entry in a still-active drive folder is cleaned up normally.
- Scans are committed in small batches rather than one long database transaction, and unneeded thumbnail/web files are removed only after their rows are committed.

## Performance and phones

- **Video probing** runs up to 4 probes concurrently and at most 16 files per request. After probing, the video page refreshes only the cards whose data changed instead of reloading the whole list.
- **Resolution sync** only writes when the inputs that affect resolution/tags changed, so ordinary Video list requests do not rewrite the database every time.
- **Manga thumbnails** share a bounded decode pool (lock slots under `storage/mthumbs/`). The job count comes from the Speed setting (default 2) and is capped at 4 to keep memory in check; a decode that takes longer than the timeout falls back to the original image without caching a failure.
- **Data-saver copies** (manga pages, covers, video thumbnails) are cached once in `storage/mvar/`. When the WebP tools' `cwebp` program is installed the copy is made in one native pass (decode + resize + WebP encode, about 180 ms instead of 340 ms per page); otherwise PHP GD does it. `MEDIAHUB_CWEBP` can point to a specific `cwebp` program, or be set to `0` to turn the fast path off.
- **Phones** (narrow viewports or coarse pointers) disable backdrop blur outside the background layer and stop endless decorative animations. `prefers-reduced-motion: reduce` applies the same animation reduction on desktop. Functional spinners, progress indicators and privacy blur are kept.

## Tests

The repository includes a dependency-free integration suite:

```sh
php tests/run.php
MEDIAHUB_TEST_KEEP=1 php tests/run.php   # keep the temporary copies for inspection
```

- Each test file creates a fresh temporary copy of the application, seeds its own files and databases, and starts PHP's built-in server on a free loopback port. The real `storage/`, `database/` and media files are never touched.
- It requires the PHP CLI with SQLite support; ffmpeg and extra PHP libraries are not needed for these test files (the conversion helper tests use small fake ffmpeg/ffprobe scripts on POSIX systems; the image tests need GD to create fixtures and test the cwebp path when it is installed).
- Coverage:
  - `test_permissions.php` — owner-by-localhost rules, forwarding headers, account cookies, owner-only backup/invite endpoints, member/guest role gates, `trust_proxy` and guest-access settings.
  - `test_backup.php` — export envelope, path-based mapping, restore after rebuilding the video database, tag/favorite merging, safety copies, retention and invalid-backup rejection.
  - `test_delete_restore.php` — video + subtitle and manga deletion to the recycle bin, metadata saved in the bin index, restore to the original paths, and state restoration.
  - `test_scan_missing_drive.php` — empty drive folders, a removed library root, an empty scan, a dangling drive symlink, and normal removal of a missing file.
  - `test_mediatool.php` — conversion naming rules, ffmpeg command building (copy, convert, resize, enhance, HDR, hardware encoders, VAAPI), size estimates, probe parsing, job execution, progress files, cancel and GPU→CPU fallback, scan/batch/hw/plan CLI.
  - `test_image_tools.php` — manga cover/page thumbnails, ZIP sources, avatars, legacy JPEG cache files, WebP output via cwebp and the GD fallback.
  - `test_image_variants.php` — data-saver image copies: cwebp override/disable, a broken cwebp falling back to GD, resize/aspect/size/skip/cache/stats, and the real cwebp path when it is installed.
- Tests stop their servers and remove their temporary folders at exit, including when a run fails.

Other checks:

- The app's own diagnostic pages are `Video/selftest.php` and `Manga/selftest.php`. They only run from localhost and require an empty `storage/.enable_selftest` file; run them on a copy of your data, then delete that file. `Video/selftest.php?fix=1` should only be used after reviewing what it will clean.
- The conversion helper is plain PHP (`Video/tools/mtlib.php`, CLI entry `Video/tools/mediatool.php`); its tests are part of the suite above and need no Go toolchain.

## Project layout

```
Shared/       shared shell, CSS/JS, auth/accounts, media streaming, backup and bin APIs, icons
Video/        video page, player, probe/thumbnail backend, database layer and PHP conversion helper (tools/)
Manga/        manga reader/library, archive handling, thumbnail cache and metadata
tests/        isolated PHP integration tests (see above)
storage/      media and runtime data (ignored by git)
database/     SQLite databases (ignored by git except .htaccess)
bin/          downloaded PHP/ffmpeg binaries (ignored by git)
router.php    PHP built-in-server router: streaming, storage/tests protection, compression/cache
```

## Platform notes and limitations

- The integration suite and the performance checks in this repository run on Linux against PHP's built-in server. **Windows `start.bat`, Apache/Nginx configurations, GPU/hardware transcoding and codec-specific ffmpeg paths are not exercised by that suite.** Treat those as deployment-specific and verify them on your setup.
- Manga archives support `.cbz`/`.zip` when PHP's Zip extension is available; `.rar`/`.cbr` and `.7z` are not supported by the app.
- Manga thumbnails use GD when available and supported image formats are installed; without it Mediahub serves the original image.
- Direct localhost owner access has the proxy limitation described above. Always use a strong owner password and HTTPS when the hub is reachable from other devices.
