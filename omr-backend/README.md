# Optional OMR backend

The static site reads a photo, scan, or PDF in the browser and does not need this process. This server is only for people who want [Audiveris](https://github.com/Audiveris/audiveris) to transcribe a page instead. Audiveris is Java, AGPL-3.0, and wants about 2 GB of RAM. It was not run in the environment that built the site.

## Run

Install Audiveris 5 and confirm `audiveris -help` works. Then:

```bash
node server.mjs
```

If the binary is not on `PATH`:

```bash
AUDIVERIS_BIN=/opt/audiveris/bin/Audiveris PORT=8787 node server.mjs
```

- `GET /health` returns `{ "ok": true, "audiveris": "audiveris" }`.
- `POST /transcribe` with the raw file bytes and an `X-Filename` header. A success response is MusicXML or a compressed `.mxl`. If Audiveris is missing, the response is `501` and the web app keeps the built-in reading.

In the score view, open “Optional recognizer” and set the URL to `http://127.0.0.1:8787`. Leave it empty on a static host.

Audiveris is invoked as:

```bash
audiveris -batch -export -output <temp> <upload>
```

The first `.xml`, `.musicxml`, or `.mxl` it writes is returned. Batch export flags differ slightly across Audiveris versions; if a build only writes an `.omr` project, the server answers 500 and the page still shows the built-in reader.

## Deploy

Any host that can run Node and Java is enough. A free-tier virtual machine works if it has the memory. There is no database.

```bash
# example, after Audiveris is installed on the host
PORT=8787 node server.mjs
```

Put the public URL in the score page. The browser calls it directly, so the server sends `Access-Control-Allow-Origin: *`. Do not put a private Audiveris install on the open internet without your own access control; the server does not add one.

The site zip stays usable with the URL blank.
