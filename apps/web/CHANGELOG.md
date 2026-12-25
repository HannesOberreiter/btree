# Changelog

## [7.18.0](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.17.1...btree-client-v7.18.0) (2026-12-25)


### Features

* add BeeBreed performance test export ([#452](https://github.com/HannesOberreiter/btree/issues/452)) ([dd7f2cd](https://github.com/HannesOberreiter/btree/commit/dd7f2cde9e67df8fa898b13b3238bdbd8e354f33))
* filter the performance test by birth year and improve readability ([#456](https://github.com/HannesOberreiter/btree/issues/456)) ([b832985](https://github.com/HannesOberreiter/btree/commit/b832985e81dd60727783bb49b4cf7b9c6ea5ee0e))
* **ios:** read and write NFC tags in the iOS app ([#457](https://github.com/HannesOberreiter/btree/issues/457)) ([2da24c3](https://github.com/HannesOberreiter/btree/commit/2da24c301a62fedacf256ceb80bb421e46a67745))
* tags for apiaries, hives, queens and tasks ([#448](https://github.com/HannesOberreiter/btree/issues/448)) ([40127d0](https://github.com/HannesOberreiter/btree/commit/40127d071fa48e39cd27fb32c6a1207a7219c68c))
* **web:** Matomo events for demo sessions ([#450](https://github.com/HannesOberreiter/btree/issues/450)) ([dfce723](https://github.com/HannesOberreiter/btree/commit/dfce7235146235c4b9084c373126f128ad66b5e3))
* **web:** send hours since session renewal with logout event ([#447](https://github.com/HannesOberreiter/btree/issues/447)) ([6e85608](https://github.com/HannesOberreiter/btree/commit/6e856080c16dd9fcff5001eb1c31095abe07530e))


### Bug Fixes

* **deps:** apply minor and security updates ([#464](https://github.com/HannesOberreiter/btree/issues/464)) ([0ea120d](https://github.com/HannesOberreiter/btree/commit/0ea120d130846e9c610c8137ef82da64a0bc4ff2))
* require password for e-mail change, end sessions on password change ([#459](https://github.com/HannesOberreiter/btree/issues/459)) ([8fb1389](https://github.com/HannesOberreiter/btree/commit/8fb13894d4c4f3698113a87297c0309e8191d532))
* **web:** explain the stores for the BeeBreed performance test ([#458](https://github.com/HannesOberreiter/btree/issues/458)) ([e200bed](https://github.com/HannesOberreiter/btree/commit/e200bed7ca1c7821a537af685777b71eb73c9f87))
* **web:** hide NFC button without Web NFC support ([#455](https://github.com/HannesOberreiter/btree/issues/455)) ([a024c70](https://github.com/HannesOberreiter/btree/commit/a024c700426bc5317a279893d1f43286a2068503))


### Miscellaneous

* **web:** format performance test page ([#454](https://github.com/HannesOberreiter/btree/issues/454)) ([650eedd](https://github.com/HannesOberreiter/btree/commit/650eedd24a1c4fa25e549c72006368bc4d698e2e))

## [7.17.1](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.17.0...btree-client-v7.17.1) (2026-12-15)


### Bug Fixes

* **deps:** update @fullcalendar/vue3 to 7.1.5 ([#442](https://github.com/HannesOberreiter/btree/issues/442)) ([42c1c83](https://github.com/HannesOberreiter/btree/commit/42c1c835c9d539ebfe9e6d904ff8c7602cb481a8))
* **web:** open pest identification PDF in a new tab on mobile ([#441](https://github.com/HannesOberreiter/btree/issues/441)) ([862b566](https://github.com/HannesOberreiter/btree/commit/862b5669d6c2d8ae7c307b8361ca75082469810e))

## [7.17.0](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.16.0...btree-client-v7.17.0) (2026-12-13)


### Features

* add a read-only demo session with a demo page ([#427](https://github.com/HannesOberreiter/btree/issues/427)) ([01a10fa](https://github.com/HannesOberreiter/btree/commit/01a10faab226e6021141e979f4e5dfb89c54553d))
* add demo rearings and show WizBee disabled for read-only members ([#416](https://github.com/HannesOberreiter/btree/issues/416)) ([812d042](https://github.com/HannesOberreiter/btree/commit/812d04263015fed9040f589705897a816da0b3f2))
* **web:** show write actions disabled for read-only members ([#418](https://github.com/HannesOberreiter/btree/issues/418)) ([3e8bee5](https://github.com/HannesOberreiter/btree/commit/3e8bee58a43e57ef5532d398522efe0b1d70d13f))


### Bug Fixes

* reject empty id arrays in batch routes with 400 ([#428](https://github.com/HannesOberreiter/btree/issues/428)) ([27b9877](https://github.com/HannesOberreiter/btree/commit/27b98775106d7dc02c987d730775d7a91effb812))
* **web:** open app.btree.at links and NFC tags in the iOS app ([#425](https://github.com/HannesOberreiter/btree/issues/425)) ([62b84b2](https://github.com/HannesOberreiter/btree/commit/62b84b20f6234916a8de42491f64933af32c19b8))
* **web:** shorten the description of the PWA manifest ([#429](https://github.com/HannesOberreiter/btree/issues/429)) ([db2e327](https://github.com/HannesOberreiter/btree/commit/db2e3274b50bfcd11408c09da6464a5784bf073f))


### Miscellaneous

* merge beta into main ([a2a7f2b](https://github.com/HannesOberreiter/btree/commit/a2a7f2bde769403e59f4cbd78d527e60a6790e6b))

## [7.16.0](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.15.0...btree-client-v7.16.0) (2026-12-04)


### Features

* add breeding mode with ratings and harvest sections ([#398](https://github.com/HannesOberreiter/btree/issues/398)) ([374431e](https://github.com/HannesOberreiter/btree/commit/374431e2746c9f110175d43afc0742f22acd5b81))
* **agent-plugin:** publish b.tree skill and MCP as ClawHub plugin ([#409](https://github.com/HannesOberreiter/btree/issues/409)) ([aee3ad7](https://github.com/HannesOberreiter/btree/commit/aee3ad732eb37645edc2b37ae8b5405a74f92426))
* limit WizBee, payments and member list for read-only members ([#408](https://github.com/HannesOberreiter/btree/issues/408)) ([8486c34](https://github.com/HannesOberreiter/btree/commit/8486c34458929be14cb26fb40b8978fec23d6edb))


### Bug Fixes

* show queens without hive only in the virgin table ([#396](https://github.com/HannesOberreiter/btree/issues/396)) ([5407360](https://github.com/HannesOberreiter/btree/commit/540736042c0c9526b947fd4376d21b44df99c3c4))
* **web:** keep decimals and empty columns in the CSV import ([#397](https://github.com/HannesOberreiter/btree/issues/397)) ([490eb81](https://github.com/HannesOberreiter/btree/commit/490eb81cdfd985072369fd8fc1b1346fe095b2a4))
* **web:** wait for the calendar refetch after a rearing drag in the e2e test ([#390](https://github.com/HannesOberreiter/btree/issues/390)) ([729c4b7](https://github.com/HannesOberreiter/btree/commit/729c4b770e8485b15da1cb3ae8f47da0faae594e))


### Miscellaneous

* drop queens.hive_id and move_date ([#395](https://github.com/HannesOberreiter/btree/issues/395)) ([4409ea7](https://github.com/HannesOberreiter/btree/commit/4409ea72ba3981ab4b42872d6ca9d1d7c7ce0821))
* **web:** use @/ imports instead of relative paths ([#399](https://github.com/HannesOberreiter/btree/issues/399)) ([712a666](https://github.com/HannesOberreiter/btree/commit/712a6661f813d87c126171892106210ad43098f4))

## [7.15.0](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.14.1...btree-client-v7.15.0) (2026-11-23)


### Features

* **server:** add queen placement history table ([#384](https://github.com/HannesOberreiter/btree/issues/384)) ([4bb17f9](https://github.com/HannesOberreiter/btree/commit/4bb17f9e35c3f43e3930f5fa2cd7e215b2c6281d))
* **web:** show and edit the queen placement history ([#386](https://github.com/HannesOberreiter/btree/issues/386)) ([8173145](https://github.com/HannesOberreiter/btree/commit/8173145e40b6e5ee3c40a5e2ff54ec24c2d1457f))


### Bug Fixes

* explain why a company cannot be deleted or left ([#381](https://github.com/HannesOberreiter/btree/issues/381)) ([cfb6f69](https://github.com/HannesOberreiter/btree/commit/cfb6f695f3dc07aa253e996b3dbb73d4a3205c0a))
* keep the queen modus date in sync with a placement edit ([#388](https://github.com/HannesOberreiter/btree/issues/388)) ([7fc8675](https://github.com/HannesOberreiter/btree/commit/7fc8675fbe8f799fafde0f68b60b3a2aa28d04c6))
* parse database times as UTC and keep the paid day valid ([#382](https://github.com/HannesOberreiter/btree/issues/382)) ([4cc2545](https://github.com/HannesOberreiter/btree/commit/4cc2545014ffb1ebc3c8e71aae9f9e50ebb17951))
* **web:** show loading and errors in API and company settings ([#383](https://github.com/HannesOberreiter/btree/issues/383)) ([1cd2619](https://github.com/HannesOberreiter/btree/commit/1cd26197a07c208f79171480398a2899f083059a))
* **web:** use theme colors for company delete and remove dialogs ([#380](https://github.com/HannesOberreiter/btree/issues/380)) ([34aaf57](https://github.com/HannesOberreiter/btree/commit/34aaf57e6e67e3819ec0e7557023eeb59740e8d6))

## [7.14.1](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.14.0...btree-client-v7.14.1) (2026-11-20)


### Bug Fixes

* **web:** keep QR codes inside their column in the print dialog ([#373](https://github.com/HannesOberreiter/btree/issues/373)) ([fb7ba45](https://github.com/HannesOberreiter/btree/commit/fb7ba45073d91a63d2e946d94c1d236971e0d808))
* **web:** refetch calendar source after a successful drag ([#371](https://github.com/HannesOberreiter/btree/issues/371)) ([cd9b846](https://github.com/HannesOberreiter/btree/commit/cd9b84656de6b3dca1220bb00e5e0083757d4896))
* **web:** return the Dropbox account data from getAccount ([#368](https://github.com/HannesOberreiter/btree/issues/368)) ([a985371](https://github.com/HannesOberreiter/btree/commit/a9853718f856c3519f182ea779ae31398ac3d0eb))

## [7.14.0](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.13.0...btree-client-v7.14.0) (2026-11-19)


### Features

* show the DevEUI of the scale in the scale data table ([#361](https://github.com/HannesOberreiter/btree/issues/361)) ([a27cfdc](https://github.com/HannesOberreiter/btree/commit/a27cfdcd14bf37edd24bf9604dde881862290544))


### Bug Fixes

* store a missing scale value as null and not as 0 ([#363](https://github.com/HannesOberreiter/btree/issues/363)) ([8c93149](https://github.com/HannesOberreiter/btree/commit/8c93149498fa984385635c7e058cfd7a87830cd7))

## [7.13.0](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.12.3...btree-client-v7.13.0) (2026-11-18)


### Features

* add TTN webhook for LoRaWAN scales ([#358](https://github.com/HannesOberreiter/btree/issues/358)) ([60cdef3](https://github.com/HannesOberreiter/btree/commit/60cdef321d7b49a19145bd286da5f899ea4a9c72))

## [7.12.3](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.12.2...btree-client-v7.12.3) (2026-11-18)


### Bug Fixes

* **web:** show pest identification PDF and Dropbox video preview ([#353](https://github.com/HannesOberreiter/btree/issues/353)) ([ba0bd09](https://github.com/HannesOberreiter/btree/commit/ba0bd09289f33306c0cac12b0d4c995a837cdd77))

## [7.12.2](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.12.1...btree-client-v7.12.2) (2026-11-18)


### Bug Fixes

* **deps:** apply patch updates and pin deploy actions ([#346](https://github.com/HannesOberreiter/btree/issues/346)) ([5f47f49](https://github.com/HannesOberreiter/btree/commit/5f47f49402cf26c1a4751d546f379fd169b940b5))
* **web:** show the pest identification PDF ([#338](https://github.com/HannesOberreiter/btree/issues/338)) ([e33ecbb](https://github.com/HannesOberreiter/btree/commit/e33ecbb390ee892ad3b1d184e12d57e0b68a2de6))

## [7.12.1](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.12.0...btree-client-v7.12.1) (2026-11-11)


### Bug Fixes

* require a birth date on queens ([#329](https://github.com/HannesOberreiter/btree/issues/329)) ([9d4a411](https://github.com/HannesOberreiter/btree/commit/9d4a411b2cf162d9ff1ebcd39dbb0b865e75fc80))
* **web:** make premium summary note readable in dark mode ([#327](https://github.com/HannesOberreiter/btree/issues/327)) ([9f063ad](https://github.com/HannesOberreiter/btree/commit/9f063adc81f5c8fa3ec338a3ca0a4779ca8838b7))
* **web:** show queen birth date in print view, rename German "kind" ([#332](https://github.com/HannesOberreiter/btree/issues/332)) ([e723b0e](https://github.com/HannesOberreiter/btree/commit/e723b0e09cc90eb1f64b45d07f199a0fca8c642f))
* **web:** sort date tables newest first, save rating max slider ([#334](https://github.com/HannesOberreiter/btree/issues/334)) ([2becf4d](https://github.com/HannesOberreiter/btree/commit/2becf4d04f3209928fef563025b515093de80dbd))

## [7.12.0](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.11.0...btree-client-v7.12.0) (2026-11-10)


### Features

* **server:** add listCompanyUsers agent tool ([#317](https://github.com/HannesOberreiter/btree/issues/317)) ([fd2ce9b](https://github.com/HannesOberreiter/btree/commit/fd2ce9b00b29d5333d0acf9e81491413859c37bb))
* **server:** page agent fetchTasks results and add compact formats ([#318](https://github.com/HannesOberreiter/btree/issues/318)) ([2e3d91f](https://github.com/HannesOberreiter/btree/commit/2e3d91f1c18fe396136ab6d913de10cdad62dc4c))
* **server:** page movement, queen and apiary tools ([#322](https://github.com/HannesOberreiter/btree/issues/322)) ([789f280](https://github.com/HannesOberreiter/btree/commit/789f280a0bfe13b9ff6f6f2e050fc5b247bea6dd))
* **server:** page warehouse tools ([#321](https://github.com/HannesOberreiter/btree/issues/321)) ([ff10ff2](https://github.com/HannesOberreiter/btree/commit/ff10ff2e8e6d3bc0dc3ed4678312d84349b53f45))
* **web:** track logout reason as Matomo event ([#315](https://github.com/HannesOberreiter/btree/issues/315)) ([e3e00b5](https://github.com/HannesOberreiter/btree/commit/e3e00b555c6eac2ed59e3ae74daf66efbf0ca3e8))


### Bug Fixes

* require a date on charges ([#320](https://github.com/HannesOberreiter/btree/issues/320)) ([1473099](https://github.com/HannesOberreiter/btree/commit/1473099633dad29eda5ae31d46b052d90a44076a))
* **server:** expose findHives to agents and fix includeDeleted ([#319](https://github.com/HannesOberreiter/btree/issues/319)) ([4516b9c](https://github.com/HannesOberreiter/btree/commit/4516b9ccea5d1f7747815dc364d069c8b581a2d5))

## [7.11.0](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.10.4...btree-client-v7.11.0) (2026-11-09)


### Features

* **web:** track client-only feature usage with Matomo events ([#307](https://github.com/HannesOberreiter/btree/issues/307)) ([6b58a60](https://github.com/HannesOberreiter/btree/commit/6b58a601985485b30e04047ecfcb229bb9cd50a5))


### Bug Fixes

* address German users with du and fix German spelling in app and mails ([#300](https://github.com/HannesOberreiter/btree/issues/300)) ([ee8cb04](https://github.com/HannesOberreiter/btree/commit/ee8cb0490cca24396d5a7d88fb6263a0079ef07f))
* address Italian users with tu and fix wrong Italian texts ([#303](https://github.com/HannesOberreiter/btree/issues/303)) ([13453cf](https://github.com/HannesOberreiter/btree/commit/13453cf9e66dd7183c1857a7bf60ea7954a617d1))
* **deps:** apply security patch updates ([#308](https://github.com/HannesOberreiter/btree/issues/308)) ([1f8f31f](https://github.com/HannesOberreiter/btree/commit/1f8f31f2418ee223109461ebcccba15e688366e6))
* fix English spelling in app and mails ([#301](https://github.com/HannesOberreiter/btree/issues/301)) ([b8e8a4f](https://github.com/HannesOberreiter/btree/commit/b8e8a4fa9d524704f2ad15ae7c78785f1362f7d9))
* fix wrong French texts in app and mails ([#302](https://github.com/HannesOberreiter/btree/issues/302)) ([75a7895](https://github.com/HannesOberreiter/btree/commit/75a7895668a4da66806a52fca5d23944e3c55511))
* **map:** limit recent pest observations to one month ([#304](https://github.com/HannesOberreiter/btree/issues/304)) ([4b80c49](https://github.com/HannesOberreiter/btree/commit/4b80c499ac6bf5c69a2684113f30dd360bd56149))
* **server:** correct ownership checks, hive defaults, varroa average and movement delete ([#298](https://github.com/HannesOberreiter/btree/issues/298)) ([7218619](https://github.com/HannesOberreiter/btree/commit/7218619844354391d918bc427c9f6806089f7411))
* **web:** correct missing and wrong translation keys ([#297](https://github.com/HannesOberreiter/btree/issues/297)) ([ed12acc](https://github.com/HannesOberreiter/btree/commit/ed12acceeba6e91d7732a2596f11a1c576e5a017))
* **web:** correct refresh, QR scan, notifications, caches and dates ([#296](https://github.com/HannesOberreiter/btree/issues/296)) ([289f36e](https://github.com/HannesOberreiter/btree/commit/289f36e52660cdc798aad3bcb90f23cee0886803))
* **web:** keep 0 values, temperature and ';' files in CSV import ([#295](https://github.com/HannesOberreiter/btree/issues/295)) ([05dc005](https://github.com/HannesOberreiter/btree/commit/05dc00584651ac7aed09add75bdce922bfce98b6))
* **web:** set Matomo user ID before the first page view ([#305](https://github.com/HannesOberreiter/btree/issues/305)) ([310ad55](https://github.com/HannesOberreiter/btree/commit/310ad55edaf065b08008af31f438ca2861ac83a5))

## [7.10.4](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.10.3...btree-client-v7.10.4) (2026-11-06)


### Bug Fixes

* **web:** open the calendar form only on a double click ([#289](https://github.com/HannesOberreiter/btree/issues/289)) ([9d02c0b](https://github.com/HannesOberreiter/btree/commit/9d02c0b7b9da89e9ca3d4cfa724680b88c04cd2a))

## [7.10.3](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.10.2...btree-client-v7.10.3) (2026-11-06)


### Bug Fixes

* **wizbee:** keep documentation results below the size limit ([#278](https://github.com/HannesOberreiter/btree/issues/278)) ([22b208c](https://github.com/HannesOberreiter/btree/commit/22b208c16146f60bdcf151801a1b44a5f6be2bcc))

## [7.10.2](https://github.com/HannesOberreiter/btree/compare/btree-client-v7.10.1...btree-client-v7.10.2) (2026-11-06)


### Bug Fixes

* **web:** reload once when a chunk fails to load ([#275](https://github.com/HannesOberreiter/btree/issues/275)) ([d153008](https://github.com/HannesOberreiter/btree/commit/d1530080be517f26e415b12b640f8b773aa77734))

## [7.10.1](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.10.0...btree-client-v7.10.1) (2026-11-06)


### Bug Fixes

* **option:** active status and inactive types in option lists ([#323](https://github.com/HannesOberreiter/btree_vue/issues/323)) ([20d41b7](https://github.com/HannesOberreiter/btree_vue/commit/20d41b7d3ebe44443e280fcc90ff48418cbbc8f3))
* **option:** hide inactive types in option lists ([d23bb93](https://github.com/HannesOberreiter/btree_vue/commit/d23bb933218c87db5cab1bfb5c92e9ba969fd72a))
* **option:** show the active status in the edit form ([4350a84](https://github.com/HannesOberreiter/btree_vue/commit/4350a84d457748e0945aa6b35f775f45670974f2))

## [7.10.0](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.9.0...btree-client-v7.10.0) (2026-11-06)


### Features

* **stock:** book stock from tasks ([72cf306](https://github.com/HannesOberreiter/btree_vue/commit/72cf3062151606950309d615b6a29be9538d1b26))
* **stock:** rename charges to stock movements in the interface ([426150b](https://github.com/HannesOberreiter/btree_vue/commit/426150bd9fbb5bf750f615de178bb40ebf0b0e49))
* **stock:** show stock booking in multi-edit ([a94ddce](https://github.com/HannesOberreiter/btree_vue/commit/a94ddcea2a623c65976eadc35ccba8d18b190845))
* **stock:** show the stock change in the save message ([589a7e2](https://github.com/HannesOberreiter/btree_vue/commit/589a7e2d170196021de7580b03a9b96d7c5f1256))


### Bug Fixes

* **charge:** make best before date optional ([93532a6](https://github.com/HannesOberreiter/btree_vue/commit/93532a61cf33a8c5baa4992db50fda2c7e690776))
* **stock:** open stock menu below the type field ([107d3e1](https://github.com/HannesOberreiter/btree_vue/commit/107d3e17d1a951d0329fd838dbba61d41b7aef86))


### Miscellaneous

* **sugarwater:** share sugar water constants ([882b710](https://github.com/HannesOberreiter/btree_vue/commit/882b71092772d351bf6ee9b5037a4727ca702e97))

## [7.9.0](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.8.0...btree-client-v7.9.0) (2026-11-05)


### Features

* **sugarwater:** allow solution input ([9b2aeb3](https://github.com/HannesOberreiter/btree_vue/commit/9b2aeb3a8022c32b5a6e43d83ca0b9fc1f92a9ff))
* **weather:** replace meteoblue iframe with forecast panel ([cedba28](https://github.com/HannesOberreiter/btree_vue/commit/cedba28b3ec7e269923be6e2ad77b3fad434b7ab))


### Bug Fixes

* **settings:** send field settings as object ([fab31cd](https://github.com/HannesOberreiter/btree_vue/commit/fab31cdbffb2d80a57b98453a6fdafd2bd2b63ab))
* **weather:** keep apiary clock time across DST ([9b91d0d](https://github.com/HannesOberreiter/btree_vue/commit/9b91d0d27dc9f7798b53a11c4dbf367dc834f163))

## [7.8.0](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.7.0...btree-client-v7.8.0) (2026-10-06)


### Features

* **calendar:** migrate to FullCalendar 7 ([db882ef](https://github.com/HannesOberreiter/btree_vue/commit/db882ef9b0762f8ac7b5a9048603bc8e19019ab8))
* **map:** show Vespa velutina report types ([#315](https://github.com/HannesOberreiter/btree_vue/issues/315)) ([0ca2227](https://github.com/HannesOberreiter/btree_vue/commit/0ca222710f2acd85ef00c7d7282fbfc53a15e79e))
* upgrade VueUse to v15 ([d8dcaf8](https://github.com/HannesOberreiter/btree_vue/commit/d8dcaf884c4b5cafe5e0ca2330595313a6f05e85))


### Bug Fixes

* **auth:** clarify login errors and locale handling ([d595105](https://github.com/HannesOberreiter/btree_vue/commit/d5951054d73b5d65e6f756aebb0c95bd8504c339))
* **map:** label recent window as two months ([fce74ab](https://github.com/HannesOberreiter/btree_vue/commit/fce74ab5afc93ad0ffa0b135dafc7944824e9ad5))
* **map:** omit credentials for public datasets ([64041a5](https://github.com/HannesOberreiter/btree_vue/commit/64041a5e3aaf8ea9f1b22ae98463aa3bb5995381))
* **wizbee:** keep dialog input above keyboard ([94c1b45](https://github.com/HannesOberreiter/btree_vue/commit/94c1b45449f8362b282dc9850994f4e9ae976d48))


### Miscellaneous

* update dependencies and add Quasar MCP ([b7e72b4](https://github.com/HannesOberreiter/btree_vue/commit/b7e72b48688c979c1048a760401c046c0bf2ae58))
* update patch and minor dependencies ([708228c](https://github.com/HannesOberreiter/btree_vue/commit/708228c594c840f179d37e0a405f5a5d6c15820d))
* upgrade csv-parse to v7 ([97165f6](https://github.com/HannesOberreiter/btree_vue/commit/97165f67a2480f98db4aea35dd3d1b03d2121313))
* upgrade Oxfmt to 0.70 ([e9cdcc1](https://github.com/HannesOberreiter/btree_vue/commit/e9cdcc13fe9c05f1bb632fc53ac5953dbd86ee11))
* upgrade Oxlint and type-aware companion ([e886b9f](https://github.com/HannesOberreiter/btree_vue/commit/e886b9f2271f671543fa7debb4a3b4e4e188dd2c))
* upgrade PayPal JS to v11 ([762bd49](https://github.com/HannesOberreiter/btree_vue/commit/762bd496fd9abc6f1cb8d697e66980723112a999))
* upgrade Pinia and Quasar build tooling ([1015f35](https://github.com/HannesOberreiter/btree_vue/commit/1015f355d9170e21873501442856979da38a99b3))
* upgrade PWA install to 0.7 ([38f6430](https://github.com/HannesOberreiter/btree_vue/commit/38f64306c87a7249f0dbb7ff6c9ffb044466492e))

## [7.7.0](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.6.0...btree-client-v7.7.0) (2026-09-14)


### Features

* **mcp:** add connection settings ([4c57b84](https://github.com/HannesOberreiter/btree_vue/commit/4c57b8448f4b51da18f77562d4be2a48a16e9b17))
* promote beta and Bunny production deployment ([#313](https://github.com/HannesOberreiter/btree_vue/issues/313)) ([473745b](https://github.com/HannesOberreiter/btree_vue/commit/473745b28ccff3c8d2fcc0abd432d73d9ec86f6b))

## [7.6.0](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.5.1...btree-client-v7.6.0) (2026-08-27)


### Features

* **map:** credit bienengesundheit.at ([e394c91](https://github.com/HannesOberreiter/btree_vue/commit/e394c913acad5f0c88c5cb46a064b9335951675e))

## [7.5.1](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.5.0...btree-client-v7.5.1) (2026-08-16)


### Bug Fixes

* **tables:** align sortable columns ([1b1ce7f](https://github.com/HannesOberreiter/btree_vue/commit/1b1ce7f2d08a08c4ab38720ab369ab1cc34f07a3))
* **tables:** honor requested sort direction ([2eb7e45](https://github.com/HannesOberreiter/btree_vue/commit/2eb7e457b2493e53a83cad33bc03b003719eca9e))

## [7.5.0](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.4.1...btree-client-v7.5.0) (2026-08-11)


### Features

* **charge:** add inventory total mode ([e80ee30](https://github.com/HannesOberreiter/btree_vue/commit/e80ee30fb138e05b9bea3f5fe62935ffb5f89256))
* **wax:** add inventory correction form ([8c8656f](https://github.com/HannesOberreiter/btree_vue/commit/8c8656fbe3ff1bb5a62a445062635878db929aea))


### Bug Fixes

* **wax:** show inventory notes ([82f1fe1](https://github.com/HannesOberreiter/btree_vue/commit/82f1fe1b823714d4df1bc2fe87401f70bbc76e42))

## [7.4.1](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.4.0...btree-client-v7.4.1) (2026-08-05)


### Bug Fixes

* **statistics:** type API responses ([f911087](https://github.com/HannesOberreiter/btree_vue/commit/f91108718c555ebad9f9be74486ad6572b344396))

## [7.4.0](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.3.0...btree-client-v7.4.0) (2026-08-04)


### Features

* **api:** consume generated OpenAPI types ([6e9aa34](https://github.com/HannesOberreiter/btree_vue/commit/6e9aa347959b119a8707594df0339aab0a44bbfe))
* **statistics:** add colony count toggle ([b6e87d1](https://github.com/HannesOberreiter/btree_vue/commit/b6e87d1b7aa9a769437cd109b54837e4c8e19916))
* **wax:** add wax ledger interface ([7c96229](https://github.com/HannesOberreiter/btree_vue/commit/7c962292783d3d9afb03565bda2f72cfd3827687))


### Bug Fixes

* **dialog:** platform mobile style improvements ([72bb086](https://github.com/HannesOberreiter/btree_vue/commit/72bb0861f92e272c46bd3cb80bf9452c81dc28f1))
* **notify:** parse native error contract ([c385ae9](https://github.com/HannesOberreiter/btree_vue/commit/c385ae916f5b6b1509218801162051279ad45a1a))
* **wax:** correct sizing of form ([0a11be4](https://github.com/HannesOberreiter/btree_vue/commit/0a11be459ce285295c5c425ed525c1b2dcee381f))


### Miscellaneous

* **api:** refresh actor types ([a176440](https://github.com/HannesOberreiter/btree_vue/commit/a176440f9572f84465dc40d111db4437a9b68c08))
* **api:** refresh generated OpenAPI types ([938fc36](https://github.com/HannesOberreiter/btree_vue/commit/938fc3686a0cca36c0bb0bf740173c65ae75cc08))
* **api:** refresh generated types ([0d7f44a](https://github.com/HannesOberreiter/btree_vue/commit/0d7f44a0f1eb705ea6fd961c94554c97d10c7b4a))
* **api:** refresh generated types ([03e95c6](https://github.com/HannesOberreiter/btree_vue/commit/03e95c6765cfaeac6f5d27fcb8be990bda00696b))
* **api:** refresh generated types ([1165750](https://github.com/HannesOberreiter/btree_vue/commit/1165750f1e2b249e4e4600f4cf26d3f714968c9f))
* **api:** refresh generated types ([25d42f0](https://github.com/HannesOberreiter/btree_vue/commit/25d42f0f6574e3dded66bf79829dcef78fa28972))
* **api:** refresh generated types ([0280cb5](https://github.com/HannesOberreiter/btree_vue/commit/0280cb5eeb35c3a73fce3126d1c4644bcb3c5a78))
* **api:** refresh generated types ([7c08c31](https://github.com/HannesOberreiter/btree_vue/commit/7c08c3167d82f4b5bea8dd2e10f6fc6b73eaf14d))
* **api:** refresh generated types ([aaebf0d](https://github.com/HannesOberreiter/btree_vue/commit/aaebf0d34194d5190a94ce9330056e2d5b992aa7))
* **api:** refresh generated types ([01d7ee7](https://github.com/HannesOberreiter/btree_vue/commit/01d7ee7ffccee20cf71e803da4078f7ae2cee257))
* **api:** refresh generated types ([f730c01](https://github.com/HannesOberreiter/btree_vue/commit/f730c010e16fc144931cb5431677979b2d1e38b1))
* **payments:** remove Stripe checkout ([a062eb5](https://github.com/HannesOberreiter/btree_vue/commit/a062eb5754fdd922ea0f5171e7311d152aab735b))

## [7.3.0](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.2.1...btree-client-v7.3.0) (2026-07-18)


### Features

* remove unused US server to reduce costs ([ead9ff0](https://github.com/HannesOberreiter/btree_vue/commit/ead9ff099c5051f003486267cec07cb8bd910fd4))

## [7.2.1](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.2.0...btree-client-v7.2.1) (2026-06-12)


### Bug Fixes

* :bug: logout did sometimes fail on the first click ([c21acd5](https://github.com/HannesOberreiter/btree_vue/commit/c21acd57c1947ed8e379d063195d4ed86f5803da))
* translate table search placeholder ([6ffab86](https://github.com/HannesOberreiter/btree_vue/commit/6ffab8656d8d3bd001d0a4d20bd01afb32441a41))


### Miscellaneous

* :arrow_up: upgraded to @quasar/app-vite^3 ([0ce98e4](https://github.com/HannesOberreiter/btree_vue/commit/0ce98e48c533a5892194f47de023a507c0ffb098))
* add missing shim back in ([4191110](https://github.com/HannesOberreiter/btree_vue/commit/419111003db1a69c11f81c3fa7941767e12834f6))
* change redirect oauth chatgpt flow ([607a2dc](https://github.com/HannesOberreiter/btree_vue/commit/607a2dc61294edeedea1f29c127d946ada4531b4))
* ignore changelog fmt ([80f8573](https://github.com/HannesOberreiter/btree_vue/commit/80f857340b14a06b1b06ec38e1ebb05adc72df92))
* migrate to pnpm and upgrade packages ([eb4285f](https://github.com/HannesOberreiter/btree_vue/commit/eb4285f6f4375d0ea87637ee60587314889a702f))
* redirect to oauth ([566da0c](https://github.com/HannesOberreiter/btree_vue/commit/566da0cf486a7da6b31258ff1de60db173bb62dd))

## [7.2.0](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.1.1...btree-client-v7.2.0) (2026-05-07)


### Features

* :sparkles: apiaries support now elevation field ([ea869b7](https://github.com/HannesOberreiter/btree_vue/commit/ea869b70d6a8edb58cdcecc17885f595b883911b))
* :sparkles: cleaner premium payment page on small devices (mobile) ([5ded0d4](https://github.com/HannesOberreiter/btree_vue/commit/5ded0d4511e2732635cb3aaf17f30feaf95c744b))

## [7.1.1](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.1.0...btree-client-v7.1.1) (2026-04-30)


### Bug Fixes

* :bug: payment via service was mistakenly disabled for all devices ([0351f49](https://github.com/HannesOberreiter/btree_vue/commit/0351f49b870986d77790b73acef4bcec34f86779))


### Miscellaneous

* compress agents file ([4a988f0](https://github.com/HannesOberreiter/btree_vue/commit/4a988f06179b04d575cc275bdb3a385c3523a0a7))

## [7.1.0](https://github.com/HannesOberreiter/btree_vue/compare/v7.0.0...v7.1.0) (2026-04-23)


### Features

* :sparkles: create agent keys for your own agent to access wizbee tools ([2eef00b](https://github.com/HannesOberreiter/btree_vue/commit/2eef00b))
* :sparkles: dropbox allow upload of videos and images ([2e983d1](https://github.com/HannesOberreiter/btree_vue/commit/2e983d1))
* qr scanner and voice recognition buttons are now hidden by default ([90f007b](https://github.com/HannesOberreiter/btree_vue/commit/90f007b))
* :sparkles: allow voice transcription in wizbee ([31ca92b](https://github.com/HannesOberreiter/btree_vue/commit/31ca92b))
* :sparkles: request invoice via mail now automatically sends an email with invoice ([f4bf00d](https://github.com/HannesOberreiter/btree_vue/commit/f4bf00d))


### Miscellaneous

* remove versioning in package json ([0b07f61](https://github.com/HannesOberreiter/btree_vue/commit/0b07f61))
* Merge branch 'main' into beta ([d349d18](https://github.com/HannesOberreiter/btree_vue/commit/d349d18))
* fix package lock ([766465b](https://github.com/HannesOberreiter/btree_vue/commit/766465b))
* :art: import order linting ([2dcba08](https://github.com/HannesOberreiter/btree_vue/commit/2dcba08))
* remove recommendation for vscode extension ([d870b6f](https://github.com/HannesOberreiter/btree_vue/commit/d870b6f))

## [7.0.0](https://github.com/HannesOberreiter/btree_vue/compare/btree-client-v7.0.0...btree-client-v7.0.0) (2026-04-17)

### Features

- :sparkles: new auto changelog for updates logic and translation to german ([2dd24d9](https://github.com/HannesOberreiter/btree_vue/commit/2dd24d99e61583663495f4d20dd0044b89c7fbbe))

### Bug Fixes

- :bug: use new matomo library and remove deprecated next on router guard ([b8b7420](https://github.com/HannesOberreiter/btree_vue/commit/b8b7420eb02e43891a789bdde00bd47e2556500e))
