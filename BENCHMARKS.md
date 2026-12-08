# XADEN Reproducible Performance Benchmarks

Generated: `2026-12-08T05:20:28.345Z` via `npm run benchmark`

## Environment
- **OS**: Linux 7.2.6-arch2-1 (x64)
- **CPU**: Intel(R) Core(TM) i3-1005G1 CPU @ 1.20GHz (4 cores, 3715 MB RAM)
- **Runtime**: Node v20.20.2, Playwright Chromium Headless
- **WebGL Renderer**: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` (Software Rasterized: true)

> [!NOTE]
> Browser FPS and P95 frame times below were measured on headless Chromium. In CI / headless Linux environments without GPU passthrough, Chromium uses software WebGL rasterization (`SwiftShader`); physical discrete/integrated GPU hardware achieves substantially higher absolute throughput, while relative profile deltas (`Ultra` vs `Low`) demonstrate adaptive throttling and workload reduction.

## Neural Core Control Center (`dist/`)
- **Full Build (`tsc -b && tsc server && vite build`)**: 10313 ms
- **Unit & Integration Test Suite**: 12240 ms
- **Cold Initial JS Transferred (before clicking 3D)**: 304.1 KB
- **Deferred 3D JS Chunk Transfer (on Studio activation)**: 769.0 KB
- **Total Static Dist JS**: 1528.9 KB (Total Assets: 1547.4 KB)
- **Chunks > 500 KB**: three-core-BVyPO9lk.js (720.0 KB)

| Profile | Desktop FPS | P95 Frame (ms) |
| --- | ---: | ---: |
| Ultra | 60.5 | 16.8 |
| Balanced | 59.9 | 16.7 |
| Low | 60.4 | 16.8 |
| Mobile (390x844, Auto) | 60 | 16.7 |

## Flagship Demos (`demos/*`)

| Demo | Build (ms) | Initial JS (KB) | Total JS (KB) | Ultra FPS | Balanced FPS | Low FPS | Mobile FPS | Mobile Overflow |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `architectural-world` | 3028 | 231.6 | 798.4 | 7.3 | 6.7 | 10.9 | 17.4 | false |
| `spatial-desktop` | 2876 | 231.4 | 798.2 | 19.8 | 20.2 | 58.1 | 31.1 | false |
| `commerce-3d` | 3008 | 231.6 | 798.4 | 30.9 | 30 | 52 | 60.6 | false |

## Reproduce Locally
```bash
npm run demos
npm run benchmark
```
