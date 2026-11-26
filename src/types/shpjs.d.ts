declare module 'shpjs' {
  import type { FeatureCollection } from 'geojson';

  type ShpResult = FeatureCollection & { fileName?: string };

  function shp(buffer: ArrayBuffer | Uint8Array | Buffer | string): Promise<ShpResult | ShpResult[]>;

  namespace shp {
    function parseZip(buffer: ArrayBuffer | Uint8Array | Buffer): Promise<ShpResult | ShpResult[]>;
  }

  export = shp;
}
