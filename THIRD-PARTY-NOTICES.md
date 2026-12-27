# Third-party notices

Remote-Cockpit is free software, licensed under the [GNU General Public License v3.0](LICENSE) (GPL-3.0-only). Copyright © 2026 clement75000.

It uses, talks to or credits the components below. The full licence text of every npm package included in a build is written to `THIRD-PARTY-LICENSES.txt` next to the web app (`pnpm build`), and served at `/THIRD-PARTY-LICENSES.txt`.

## Software it works with (not included)

| Component                                                                      | Licence                                  | How Remote-Cockpit uses it                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [FlyByWire A32NX](https://github.com/flybywiresim/aircraft)                    | GPL-3.0 (code), CC BY-NC 4.0 (3D models) | Reads and sets the aircraft's simulation variables and events, and reads its flight plan with a read-only script of ours. No FlyByWire code or assets are included. Weight-and-balance figures are the aircraft's published facts. |
| [FlyByWire SimBridge](https://github.com/flybywiresim/simbridge)               | GPL-3.0                                  | Called over its local HTTP API. Not included.                                                                                                                                                                                      |
| [MobiFlight WASM module](https://github.com/MobiFlight/MobiFlight-WASM-Module) | MIT                                      | Used through SimConnect to read and write aircraft variables. Not included.                                                                                                                                                        |
| Microsoft Flight Simulator and SimConnect                                      | Proprietary (Microsoft)                  | The simulator and its SDK interface. Not included.                                                                                                                                                                                 |

Remote-Cockpit is not affiliated with or endorsed by FlyByWire Simulations, Microsoft, Asobo Studio, Airbus, Navigraph/SimBrief or VATSIM. "FlyByWire" and "A32NX" are used only to name the aircraft it supports. FlyByWire logos and 3D assets are not used.

## Included software with notable licences

| Component                                                                     | Licence           | Notes                                                                                                                      |
| ----------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [node-simconnect](https://github.com/EvenAR/node-simconnect)                  | LGPL-3.0-or-later | Unmodified. Its source and licence are available at its repository; the whole program's source is available under GPL-3.0. |
| [B612 and B612 Mono fonts](https://github.com/polarsys/b612) (via Fontsource) | OFL-1.1           | Fonts commissioned by Airbus, shipped unmodified as separate font files.                                                   |

Everything else included is under permissive licences (MIT, ISC, BSD, Apache-2.0 and similar); see `THIRD-PARTY-LICENSES.txt`.

## Data

| Source                                                                        | Licence or terms                       | Use                                                           |
| ----------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------- |
| [OpenStreetMap](https://www.openstreetmap.org/copyright)                      | ODbL 1.0, © OpenStreetMap contributors | Airport layouts (Overpass API), map tiles.                    |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (AWS Open Data) | Open licences of the sources below     | Ground heights in the 3D view of Flight › VNAV, fetched live. |
| [SimBrief](https://www.simbrief.com)                                          | SimBrief terms                         | The pilot's own flight plans, fetched live.                   |
| [VATSIM](https://vatsim.net)                                                  | VATSIM public data feed terms          | Online network data, fetched live.                            |

### Terrain Tiles

The terrain is made from public elevation data by [Mapzen](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), and its sources require this attribution:

```text
* Mapzen
* ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and
  funded under National Science Foundation awards 1043681, 1559691, and 1542736;
* Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017;
* Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM)
  Österreich;
* Canada terrain data contains information licensed under the Open Government
  Licence – Canada;
* Europe terrain data produced using Copernicus data and information funded by the
  European Union - EU-DEM layers;
* Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration
* Mexico terrain data source: INEGI, Continental relief, 2016;
* New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New
  Zealand and the New Zealand Government (All rights reserved);
* Norway terrain data © Kartverket;
* United Kingdom terrain data © Environment Agency copyright and/or database right
  2015. All rights reserved;
* United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data
  courtesy of the U.S. Geological Survey.
```

Remote-Cockpit changes the data: heights below sea level are shown at sea level.

## Rules for contributors

See "Licence and third-party code" in [CONTRIBUTING.md](CONTRIBUTING.md) and [ADR-0022](docs/adr/0022-gpl-3-licence-and-third-party-code.md).
