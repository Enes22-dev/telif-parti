import type { NextConfig } from "next";
import path from "node:path";
const config: NextConfig = { output:"standalone", outputFileTracingRoot:path.resolve(process.cwd(),"../.."), outputFileTracingIncludes:{"/*":["./src/data/district-maps/*.json","../../node_modules/@img/sharp-win32-x64/lib/*.dll","../../node_modules/pdf-lib/**","../../node_modules/@pdf-lib/**","../../node_modules/pako/**","../../node_modules/tslib/**"]}, poweredByHeader: false, transpilePackages: ["@cem/core"], images: { remotePatterns: [], dangerouslyAllowSVG: false }, experimental: { serverActions: { bodySizeLimit: "64kb" } } };
export default config;
