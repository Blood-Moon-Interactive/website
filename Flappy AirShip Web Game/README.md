# Flappy AirShip

A dependency-free HTML Canvas game using the included Flappy AirShip art pack.

## Run locally

Serve this folder over HTTP (the bitmap font descriptor is loaded with `fetch`), then open `index.html`. For example:

```powershell
python -m http.server 8000
```

Open `http://localhost:8000/Flappy%20AirShip%20GFX%20Asset/` if serving from the parent asset folder, or `http://localhost:8000/` if serving from this folder.

## Controls

- Press **Space**, **Up**, or **Enter**, or tap/click to start and flap.
- Fly through the stone columns and collect coins. Coins add three points.
- Your best score is saved in browser local storage.

The game is static-site friendly: upload this folder with its asset subfolders intact. No GameMaker runtime, build step, or server-side code is required.
