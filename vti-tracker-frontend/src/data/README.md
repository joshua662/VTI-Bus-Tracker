# Panay map data

© OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Derived from the [Western Visayas extract](https://builder.osmand.net/osm-extract/philippines_western-visayas_asia/) dated 1 December 2026.

The coast follows the largest connected coastline, simplified and buffered 140 m offshore. The place list uses longitude, latitude. IDs beginning with n, w or r identify OSM nodes, ways or relations. Area markers use interior points or approximate campus centers. The regional list supplements the live OpenFreeMap tiles.

## Pedestrian crossings and signals

`panay-crossings.json` is a separate [OpenStreetMap](https://www.openstreetmap.org/copyright) extract from Overpass dated 19 December 2026, clipped to the buffered mainland coast. Each row contains longitude, latitude, crossing style (`zebra`, `lines` or null), and a signal flag. It uses highway crossing and traffic signal nodes, supplemented by tagged crossing footways without a corresponding node. Explicitly unmarked crossings receive no paint. Marked, uncontrolled and signalized crossings use zebra stripes by default. The map fits each site to the nearby road geometry. Pole placement and lens colors are illustrative.

## Terminal models

The terminal IDs in `terminals.js` refer to the same OSM objects as the labels. The northbound marker is positioned on building 710747458 inside parcel 551200994. Balasan uses station building 223282946, Roxas uses hall 550805099, and Passi uses shed 515444678. The shared terminals in Roxas City, Passi and San Jose keep their public names. The [Mohon terminal photograph record](https://commons.wikimedia.org/wiki/File:Ceres_Mohon_Bus_Terminal,_Iloilo_City,_Sep_2026.jpg) places the Antique-bound station in Mohon.

The models approximate roof height, finish, glazing, loading bays and platforms. Culasi and Carles have point locations only, so the shelter geometry is illustrative. Concepcion uses the station boundary. The map does not assert a facility is currently operating.

## Relief

Elevation from [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), Terrarium zoom 9, cropped to Panay. Each byte in panay-elevation.bin is a sample at column 109880 + x, row 61144 + y of the Web Mercator pixel grid, row-major, 512 by 600. Zero denotes water outside the mainland. Other values encode 1 + round(5 × √height in metres). Vertical exaggeration in the overview is for display.

Outlying coastal elevation samples are filtered to remove spikes. The tree layer uses the same OSM extract as the points of interest. Its entries are longitude, latitude and mapped height in metres (zero where unknown). Heights without measurements and crown shapes are illustrative.

Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 data from the U.S. National Oceanic and Atmospheric Administration. See [Mapzen terrain attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
