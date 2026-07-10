# FireShield AI

Creator: Viren Singh

FireShield AI is a local demo dashboard for wildfire spread prediction and firebreak optimization. It turns NASA satellite data, LandFire vegetation, ERA5 weather, USGS terrain, and building footprints into a professional GIS-style decision screen.

The dashboard uses real web map tiles for the Satellite, Terrain, and Street modes. Keep your internet connection on while presenting so the map imagery can load.

## Run Locally

Double-click:

```text
start-localhost.bat
```

Or run this command from this folder:

```bash
"C:\Users\DELL\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

## Demo Flow

1. Open the dashboard.
2. Click the map to set an ignition point.
3. Adjust wind, temperature, humidity, fuel moisture, and vegetation density.
4. Run the prediction.
5. Toggle map layers.
6. Open Optimization to compare protected and unprotected spread.
7. Open Results to show model metrics and export options.
