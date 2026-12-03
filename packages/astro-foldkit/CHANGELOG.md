# Changelog

## [2.0.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v1.2.3...astro-foldkit-v2.0.0) (2026-12-03)


### ⚠ BREAKING CHANGES

* the packages need effect 4.2 and import Effect UI from effect/ui. A project on the separate @effect/ui package stays on the previous release.

### Features

* build for Effect UI inside effect, as effect/ui on Effect 4.2 ([#313](https://github.com/opsydyn/fold-kit-experiments/issues/313)) ([2019162](https://github.com/opsydyn/fold-kit-experiments/commit/20191621e813eaaf79eeee8e467d8d95a3cb49ef))

## [1.2.3](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v1.2.2...astro-foldkit-v1.2.3) (2026-11-30)

### Bug Fixes

- **astro-foldkit:** depend on renderer 1.0.0-next.4 ([#271](https://github.com/opsydyn/fold-kit-experiments/issues/271)) ([10a827d](https://github.com/opsydyn/fold-kit-experiments/commit/10a827dd63ab720b1dc01a4a7f9a89843c4d5cac))

## [1.2.2](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v1.2.1...astro-foldkit-v1.2.2) (2026-11-29)

### Bug Fixes

- **astro-foldkit:** depend on renderer 1.0.0-next.3 ([#260](https://github.com/opsydyn/fold-kit-experiments/issues/260)) ([0f76df4](https://github.com/opsydyn/fold-kit-experiments/commit/0f76df4e01b8643c7defae4725a05d589ecbac92))

## [1.2.1](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v1.2.0...astro-foldkit-v1.2.1) (2026-11-29)

### Bug Fixes

- **astro-foldkit:** depend on the renderer built against Effect UI 1b89db4 ([#257](https://github.com/opsydyn/fold-kit-experiments/issues/257)) ([ef2bcdb](https://github.com/opsydyn/fold-kit-experiments/commit/ef2bcdb6e217040d4b0cba731abad48f6e9aa591))

## [1.2.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v1.1.1...astro-foldkit-v1.2.0) (2026-11-29)

### Features

- **astro-foldkit:** forward the renderer's island runtime entry ([#254](https://github.com/opsydyn/fold-kit-experiments/issues/254)) ([e612e4d](https://github.com/opsydyn/fold-kit-experiments/commit/e612e4d3f6156f0a72c6a4671f3a47ef7099de98))

## [1.1.1](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v1.1.0...astro-foldkit-v1.1.1) (2026-11-29)

### Bug Fixes

- **astro-foldkit:** depend on the renderer that has runtime modules and slots ([#245](https://github.com/opsydyn/fold-kit-experiments/issues/245)) ([45edcab](https://github.com/opsydyn/fold-kit-experiments/commit/45edcab0fd0aa7b7bf3a80e063e5f48731c7215f))

## [1.1.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v1.0.0...astro-foldkit-v1.1.0) (2026-11-28)

### Features

- **astro-effect-ui:** resilient islands, runtime modules, slots and an interactive gallery ([#236](https://github.com/opsydyn/fold-kit-experiments/issues/236)) ([331c005](https://github.com/opsydyn/fold-kit-experiments/commit/331c0059be1d7f08d6b4b9fb2872fb1f1bc52c8e))

## [1.0.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.13.1...astro-foldkit-v1.0.0) (2026-11-28)

### ⚠ BREAKING CHANGES

- **astro-foldkit:** forward to the standalone Effect UI renderer

### Features

- **astro-foldkit:** forward to the standalone Effect UI renderer ([37de015](https://github.com/opsydyn/fold-kit-experiments/commit/37de015a29d86302c81d2c0b8ddea36cf1e100f8))

## [0.13.1](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.13.0...astro-foldkit-v0.13.1) (2026-11-23)

### Bug Fixes

- ship the widened FoldKit 0.171 peer ranges, and record the upgrade ([#189](https://github.com/opsydyn/fold-kit-experiments/issues/189)) ([44a06de](https://github.com/opsydyn/fold-kit-experiments/commit/44a06dea64fcaa1ead7c87460f352ab75fc1aa86))

## [0.13.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.12.0...astro-foldkit-v0.13.0) (2026-11-13)

### Features

- **astro-foldkit:** preload the chunk chain of islands that boot at load ([6d7eaef](https://github.com/opsydyn/fold-kit-experiments/commit/6d7eaefadfac9c05347184ee954d4cacdb3ea04c))

## [0.12.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.11.0...astro-foldkit-v0.12.0) (2026-11-12)

### Features

- **astro-foldkit:** add a client:interaction directive that replays early input ([9e2afa8](https://github.com/opsydyn/fold-kit-experiments/commit/9e2afa848cefa0accb1cc58767b1389c652239df))
- **astro-foldkit:** add a client:interaction directive that replays early input ([0ddee8a](https://github.com/opsydyn/fold-kit-experiments/commit/0ddee8a79f8b84ea4fdfb097524faa873830da2f))

### Bug Fixes

- **astro-foldkit:** pre-bundle island dependencies before the first request ([13c8a73](https://github.com/opsydyn/fold-kit-experiments/commit/13c8a73c46b4458d4513a10e26fc4780e05e2838))
- **astro-foldkit:** pre-bundle island dependencies before the first request ([a5b52c1](https://github.com/opsydyn/fold-kit-experiments/commit/a5b52c18e2207af6d71e2e4c58032ec720b2172e))

## [0.11.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.10.0...astro-foldkit-v0.11.0) (2026-11-12)

### Features

- **astro-foldkit:** warn about islands that fail silently ([232e940](https://github.com/opsydyn/fold-kit-experiments/commit/232e94023d5181e049d6d964a93220d364d06fff))

## [0.10.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.9.3...astro-foldkit-v0.10.0) (2026-11-11)

### Features

- **astro-foldkit:** let an island pre-render its first paint ([ae06ae9](https://github.com/opsydyn/fold-kit-experiments/commit/ae06ae9df22a8cbf094cfe3a9a28ef48da5cf51d))

## [0.9.3](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.9.2...astro-foldkit-v0.9.3) (2026-10-29)

### Bug Fixes

- **deps:** move to FoldKit 0.170 and Effect 4.1 with one Effect throughout ([ef2f8c2](https://github.com/opsydyn/fold-kit-experiments/commit/ef2f8c28215cf4d497b6483e3e3acc12f7a33496))

## [0.9.2](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.9.1...astro-foldkit-v0.9.2) (2026-10-28)

### Bug Fixes

- **deps:** accept FoldKit 0.169 and move the workspace to it ([b5e40b0](https://github.com/opsydyn/fold-kit-experiments/commit/b5e40b0317e594f38c0596aac49f79cccae4a974))
- **deps:** accept FoldKit 0.169 and move the workspace to it ([fc82d5d](https://github.com/opsydyn/fold-kit-experiments/commit/fc82d5de50151053514e9e7a0ab676a55141e755))

## [0.9.1](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.9.0...astro-foldkit-v0.9.1) (2026-10-19)

### Bug Fixes

- **astro-foldkit:** stop the page smoke test leaking dev servers ([cb888a0](https://github.com/opsydyn/fold-kit-experiments/commit/cb888a08b4e6c5d87707f67b5fac6dcfd0c5bde9))

## [0.9.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.8.2...astro-foldkit-v0.9.0) (2026-10-14)

### Features

- add recorded earthquake globe with pure FoldKit SVG ([b524988](https://github.com/opsydyn/fold-kit-experiments/commit/b524988373e86ecd6d07914b2c49fe7a456cca1a))

## [0.8.2](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.8.1...astro-foldkit-v0.8.2) (2026-10-11)

### Bug Fixes

- **astro-foldkit:** retain island runtime ownership across swaps ([a6a1753](https://github.com/opsydyn/fold-kit-experiments/commit/a6a1753a508dd7b44ad41d78f473b3e574918b25))
- **astro-foldkit:** sequence island restart through public embed ([3b7fbeb](https://github.com/opsydyn/fold-kit-experiments/commit/3b7fbeb66f5f9431c4475e36b9aac139b30e2d53))

## [0.8.1](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.8.0...astro-foldkit-v0.8.1) (2026-10-10)

Example-site maintenance release: Stateflow Observatory is linked from the
Charts dashboard and shared navigation, which now wraps on narrow screens.
Rendered-page smoke tests cover both links. Public package APIs and the
FoldKit `>=0.167.0 <0.168.0` compatibility range are unchanged.

### Bug Fixes

- **web:** link Stateflow from examples dashboard ([53f7856](https://github.com/opsydyn/fold-kit-experiments/commit/53f78568fd4dd84c06d7af805fa3acfb78ce07b5))

## [0.8.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.7.2...astro-foldkit-v0.8.0) (2026-10-09)

Upgrade FoldKit alongside this package: the supported peer range is now
`>=0.167.0 <0.168.0`, with Effect `4.0.0`. Public app and server APIs are unchanged.
The integration uses `@foldkit/vite-plugin` 0.27.x for coordinated client/server
build identity. See the [migration guide](https://github.com/opsydyn/fold-kit-experiments/blob/main/docs/migrations/foldkit-0.167.md)
and [release notes](https://github.com/opsydyn/fold-kit-experiments/blob/main/docs/releases/foldkit-0.167.md).

### Features

- support FoldKit 0.167 and keyed chart comparison ([6e3edf7](https://github.com/opsydyn/fold-kit-experiments/commit/6e3edf76d0e04047652c052e2254ccd67a2458d9))

### Bug Fixes

- **deps:** patch Astro to 7.2.8 ([65ebdb7](https://github.com/opsydyn/fold-kit-experiments/commit/65ebdb74999e7bcafb127f3c87e424dc165a3a7d))

## [0.7.2](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.7.1...astro-foldkit-v0.7.2) (2026-10-05)

### Bug Fixes

- support FoldKit 0.166.0 ([248636e](https://github.com/opsydyn/fold-kit-experiments/commit/248636efea03a2048432260da6261bb657a282dc))

## [0.7.1](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.7.0...astro-foldkit-v0.7.1) (2026-10-04)

### Bug Fixes

- clear oxlint warnings ([4bd5016](https://github.com/opsydyn/fold-kit-experiments/commit/4bd5016f71dde9621bb5bbd6b587792f9585e6ea))

## [0.7.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.6.0...astro-foldkit-v0.7.0) (2026-09-20)

### Features

- **web:** add stateflow observatory ([b50446e](https://github.com/opsydyn/fold-kit-experiments/commit/b50446e11f2fad81d1b5799974dd1ab10b705f1f))

### Bug Fixes

- align Vite plugin with Effect rc.116 ([33682f8](https://github.com/opsydyn/fold-kit-experiments/commit/33682f8fda999ee82d963d5d6687aee56f08c413))
- satisfy Astro smoke lint contract ([f67f71e](https://github.com/opsydyn/fold-kit-experiments/commit/f67f71e4f7b2ce480ccce841c1dcd4ef3c81cdf7))
- **web:** complete stateflow SSR and replay interactions ([d71ad2a](https://github.com/opsydyn/fold-kit-experiments/commit/d71ad2aeaf5ad0f1a8ff4e86c77ba99d5da3368f))

## [0.6.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.5.0...astro-foldkit-v0.6.0) (2026-08-20)

### Features

- **astro-foldkit:** add server render handoff ([9773a4d](https://github.com/opsydyn/fold-kit-experiments/commit/9773a4d1883c53fa60957368a0125d3b57b7cd24))
- **astro-foldkit:** document opt-in server rendering ([53e9d00](https://github.com/opsydyn/fold-kit-experiments/commit/53e9d004c75c10245d0aa88fc4c412b96c7f2f4c))
- **astro-foldkit:** expose server document resolver ([969dc2f](https://github.com/opsydyn/fold-kit-experiments/commit/969dc2f7e4a679df8b04d60c57783d6b8fb84bd1))
- **astro-foldkit:** formalize define-page contract ([62863c5](https://github.com/opsydyn/fold-kit-experiments/commit/62863c58fa1462d2ecb04bd52cf3d5e0bb444601))
- **astro-foldkit:** hydrate page owners on client ([9f8f76b](https://github.com/opsydyn/fold-kit-experiments/commit/9f8f76bef77ea734006c1faa90defdfdd115d09d))
- support FoldKit 0.136 ([50f4134](https://github.com/opsydyn/fold-kit-experiments/commit/50f4134d7596926fed373408642816736907934f))

### Bug Fixes

- **astro-foldkit:** align server document tests ([f71c2c2](https://github.com/opsydyn/fold-kit-experiments/commit/f71c2c2ccea94f148e81126b00174375566fa5bb))
- **astro-foldkit:** keep define-page markers inert ([0fb4e54](https://github.com/opsydyn/fold-kit-experiments/commit/0fb4e54dbd3a0b53f21de57f27f3948e13fcf80b))
- **astro-foldkit:** pass stamped root to page hydration ([b3b3ba6](https://github.com/opsydyn/fold-kit-experiments/commit/b3b3ba65c4bb25bb9c2738f82d1148e5e6407679))
- **astro-foldkit:** reject empty server build id ([320bc39](https://github.com/opsydyn/fold-kit-experiments/commit/320bc39a9ca8d610fe60480c0c399a71fc029b51))

## [0.5.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.4.0...astro-foldkit-v0.5.0) (2026-07-18)

### Features

- **astro-foldkit:** add lazy app entry API ([9786bdd](https://github.com/opsydyn/fold-kit-experiments/commit/9786bdd226cfd2200b6e64d5b198a53a7aad6d13))

## [0.4.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.3.0...astro-foldkit-v0.4.0) (2026-07-18)

### Features

- **astro-foldkit:** support foldkit 0.129 ([345b18c](https://github.com/opsydyn/fold-kit-experiments/commit/345b18c325706ae2aebbe7c1c3a5bded2248e343))

## [0.3.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.2.1...astro-foldkit-v0.3.0) (2026-07-15)

### Features

- **astro-foldkit:** add navigation event contract ([5d4678d](https://github.com/opsydyn/fold-kit-experiments/commit/5d4678d94eac9e5e9f6d6f15e9d4074f1e99df3d))
- **astro-foldkit:** define stable ssr shell ([e325b89](https://github.com/opsydyn/fold-kit-experiments/commit/e325b89f63515194abf37a85f568dddef4d97855))
- **astro-foldkit:** forward navigation through inbound ports ([da6ade5](https://github.com/opsydyn/fold-kit-experiments/commit/da6ade569a312b886a5732f1a401a47b065f4f20))
- **astro-foldkit:** type application contract ([9fbc36d](https://github.com/opsydyn/fold-kit-experiments/commit/9fbc36de9fde1e17b2d29d791d620bc9eddf573a))

### Bug Fixes

- address astro navigation review findings ([ec6faad](https://github.com/opsydyn/fold-kit-experiments/commit/ec6faad38c05d9a1b5d5fe32a710215864fe8fb6))
- align packages with foldkit 0.128.1 ([ebadeaa](https://github.com/opsydyn/fold-kit-experiments/commit/ebadeaaf29e854660aa2d5c9eba04c017269d075))
- **astro-foldkit:** make island disposal one-shot ([694e17a](https://github.com/opsydyn/fold-kit-experiments/commit/694e17a32453c6f98561f6f2cb767d3c4c59ab8a))
- **astro-foldkit:** preserve schema overlay compatibility ([4f4be0b](https://github.com/opsydyn/fold-kit-experiments/commit/4f4be0b5da7bebb7c40acb535727acd8f448a903))
- **astro-foldkit:** scope navigation to island lifecycle ([e8627d8](https://github.com/opsydyn/fold-kit-experiments/commit/e8627d82cb7a76e4887b7e40121e2d6cf3906347))
- resolve final astro navigation review findings ([baefd61](https://github.com/opsydyn/fold-kit-experiments/commit/baefd615231832ffca5dc10d18f4919e7672d3f9))

## [0.2.1](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.2.0...astro-foldkit-v0.2.1) (2026-06-12)

### Bug Fixes

- correct repository url for npm provenance ([723fc7f](https://github.com/opsydyn/fold-kit-experiments/commit/723fc7f932ab6bbfd077b2a49df4904624ff89d2))

## [0.2.0](https://github.com/opsydyn/fold-kit-experiments/compare/astro-foldkit-v0.1.0...astro-foldkit-v0.2.0) (2026-06-12)

### Features

- :arrow_up: bump foldkit to 0.108.0 and migrate runtime API ([7441538](https://github.com/opsydyn/fold-kit-experiments/commit/744153844de11b096e2434e7e678d1149238d1b0))
- :rotating_light: add Effect language service and linteffect rules ([c2fad21](https://github.com/opsydyn/fold-kit-experiments/commit/c2fad2198616a0df333bb41e8fe0aaa9af9c433c))
- :sparkles: add prop to remove foldkit meta data optionally ([2ae7989](https://github.com/opsydyn/fold-kit-experiments/commit/2ae798977b7e78706bf329bef394f6e1604e2f73))
- :sparkles: add props to fold kit ([de04151](https://github.com/opsydyn/fold-kit-experiments/commit/de04151cd0bbe54c1fc4e36af34836fb5c39d4c3))
- :sparkles: charts updates ([cd052d9](https://github.com/opsydyn/fold-kit-experiments/commit/cd052d9e0bccd7994ec2f4283fb3e2ccff9bc030))
- :sparkles: foldkit upgrade ([cafc368](https://github.com/opsydyn/fold-kit-experiments/commit/cafc36852352e66c7446e06701eaa87103279ff0))
- :sparkles: mono repo refactor ([18079de](https://github.com/opsydyn/fold-kit-experiments/commit/18079de599b3848a50b89bfe897ad47f50f43919))
- :sparkles: prepare package for npm ([3d5850b](https://github.com/opsydyn/fold-kit-experiments/commit/3d5850bf536b2d10ae1483bd108a2eda89de321a))
- :sparkles: tests for package ([086808d](https://github.com/opsydyn/fold-kit-experiments/commit/086808daafdc5331609fcf34fa1734d7d2d5b28f))

### Bug Fixes

- :white_check_mark: resolve all biome lint errors ([b09399d](https://github.com/opsydyn/fold-kit-experiments/commit/b09399dc0c9e68a2cca0fc53c0a1b59c2b517c90))
