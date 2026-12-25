# Changelog

## [7.20.0](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.19.0...btree-server-v7.20.0) (2026-12-25)


### Features

* add BeeBreed performance test export ([#452](https://github.com/HannesOberreiter/btree/issues/452)) ([dd7f2cd](https://github.com/HannesOberreiter/btree/commit/dd7f2cde9e67df8fa898b13b3238bdbd8e354f33))
* createQueen and patchQueen WizBee/MCP tools ([#449](https://github.com/HannesOberreiter/btree/issues/449)) ([8dcb015](https://github.com/HannesOberreiter/btree/commit/8dcb015e240c71593043eb60c05895c6ab080cc7))
* filter the performance test by birth year and improve readability ([#456](https://github.com/HannesOberreiter/btree/issues/456)) ([b832985](https://github.com/HannesOberreiter/btree/commit/b832985e81dd60727783bb49b4cf7b9c6ea5ee0e))
* tags for apiaries, hives, queens and tasks ([#448](https://github.com/HannesOberreiter/btree/issues/448)) ([40127d0](https://github.com/HannesOberreiter/btree/commit/40127d071fa48e39cd27fb32c6a1207a7219c68c))


### Bug Fixes

* **deps:** apply minor and security updates ([#464](https://github.com/HannesOberreiter/btree/issues/464)) ([0ea120d](https://github.com/HannesOberreiter/btree/commit/0ea120d130846e9c610c8137ef82da64a0bc4ff2))
* require password for e-mail change, end sessions on password change ([#459](https://github.com/HannesOberreiter/btree/issues/459)) ([8fb1389](https://github.com/HannesOberreiter/btree/commit/8fb13894d4c4f3698113a87297c0309e8191d532))
* **server:** count only done tasks in statistics ([#453](https://github.com/HannesOberreiter/btree/issues/453)) ([3d9e7e3](https://github.com/HannesOberreiter/btree/commit/3d9e7e3f7dd1073e98ce1faf78bae3f611b537e3))

## [7.19.0](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.18.0...btree-server-v7.19.0) (2026-12-13)


### Features

* add a read-only demo session with a demo page ([#427](https://github.com/HannesOberreiter/btree/issues/427)) ([01a10fa](https://github.com/HannesOberreiter/btree/commit/01a10faab226e6021141e979f4e5dfb89c54553d))
* add demo rearings and show WizBee disabled for read-only members ([#416](https://github.com/HannesOberreiter/btree/issues/416)) ([812d042](https://github.com/HannesOberreiter/btree/commit/812d04263015fed9040f589705897a816da0b3f2))
* **server:** add generated demo companies with a yearly rebuild ([#414](https://github.com/HannesOberreiter/btree/issues/414)) ([fae4069](https://github.com/HannesOberreiter/btree/commit/fae4069afb4d8b8849dc0c82a2f912c4353343af))


### Bug Fixes

* reject empty id arrays in batch routes with 400 ([#428](https://github.com/HannesOberreiter/btree/issues/428)) ([27b9877](https://github.com/HannesOberreiter/btree/commit/27b98775106d7dc02c987d730775d7a91effb812))
* **server:** delete scales and scale readings with the company ([#417](https://github.com/HannesOberreiter/btree/issues/417)) ([010382e](https://github.com/HannesOberreiter/btree/commit/010382eaf0e978bf78dc9120cbdee81bcec53450))
* **server:** round the weight in the weight warning mail ([#423](https://github.com/HannesOberreiter/btree/issues/423)) ([a095e3f](https://github.com/HannesOberreiter/btree/commit/a095e3f7c7cf9cd0f51394ce894895c844f5df48))


### Miscellaneous

* merge beta into main ([a2a7f2b](https://github.com/HannesOberreiter/btree/commit/a2a7f2bde769403e59f4cbd78d527e60a6790e6b))

## [7.18.0](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.17.0...btree-server-v7.18.0) (2026-12-04)


### Features

* add breeding mode with ratings and harvest sections ([#398](https://github.com/HannesOberreiter/btree/issues/398)) ([374431e](https://github.com/HannesOberreiter/btree/commit/374431e2746c9f110175d43afc0742f22acd5b81))
* limit WizBee, payments and member list for read-only members ([#408](https://github.com/HannesOberreiter/btree/issues/408)) ([8486c34](https://github.com/HannesOberreiter/btree/commit/8486c34458929be14cb26fb40b8978fec23d6edb))


### Bug Fixes

* **server:** delete the empty wax production with its lot and skip it on import ([#400](https://github.com/HannesOberreiter/btree/issues/400)) ([b055d55](https://github.com/HannesOberreiter/btree/commit/b055d556176d5c11eec8f6252838f0f1ed0b2d14))
* **server:** hash passwords with argon2id ([#406](https://github.com/HannesOberreiter/btree/issues/406)) ([b99add8](https://github.com/HannesOberreiter/btree/commit/b99add80e0734bb713ddaded029f6196f5295d96))
* **server:** log expected 4xx errors at info without stack trace ([#391](https://github.com/HannesOberreiter/btree/issues/391)) ([25eb26a](https://github.com/HannesOberreiter/btree/commit/25eb26af6682f34c9dd02101848e4fc2df3756d4))
* **server:** log observation provider failures with url, cause and stack ([#392](https://github.com/HannesOberreiter/btree/issues/392)) ([3973cc9](https://github.com/HannesOberreiter/btree/commit/3973cc975d1df466af50afba8681172221364ecb))
* **server:** log tool calls with unknown tool names ([#393](https://github.com/HannesOberreiter/btree/issues/393)) ([2c1b7f2](https://github.com/HannesOberreiter/btree/commit/2c1b7f217678a21e98b4500e71262ee393d5dfde))
* **server:** return 404 when a query finds no row ([#407](https://github.com/HannesOberreiter/btree/issues/407)) ([6ca992c](https://github.com/HannesOberreiter/btree/commit/6ca992c1ccdf3410b7ed2d402dcb6678b8a6ab37))
* show queens without hive only in the virgin table ([#396](https://github.com/HannesOberreiter/btree/issues/396)) ([5407360](https://github.com/HannesOberreiter/btree/commit/540736042c0c9526b947fd4376d21b44df99c3c4))


### Miscellaneous

* drop queens.hive_id and move_date ([#395](https://github.com/HannesOberreiter/btree/issues/395)) ([4409ea7](https://github.com/HannesOberreiter/btree/commit/4409ea72ba3981ab4b42872d6ca9d1d7c7ce0821))

## [7.17.0](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.16.1...btree-server-v7.17.0) (2026-11-23)


### Features

* **server:** add queen placement history table ([#384](https://github.com/HannesOberreiter/btree/issues/384)) ([4bb17f9](https://github.com/HannesOberreiter/btree/commit/4bb17f9e35c3f43e3930f5fa2cd7e215b2c6281d))
* **web:** show and edit the queen placement history ([#386](https://github.com/HannesOberreiter/btree/issues/386)) ([8173145](https://github.com/HannesOberreiter/btree/commit/8173145e40b6e5ee3c40a5e2ff54ec24c2d1457f))


### Bug Fixes

* explain why a company cannot be deleted or left ([#381](https://github.com/HannesOberreiter/btree/issues/381)) ([cfb6f69](https://github.com/HannesOberreiter/btree/commit/cfb6f695f3dc07aa253e996b3dbb73d4a3205c0a))
* keep the queen modus date in sync with a placement edit ([#388](https://github.com/HannesOberreiter/btree/issues/388)) ([7fc8675](https://github.com/HannesOberreiter/btree/commit/7fc8675fbe8f799fafde0f68b60b3a2aa28d04c6))
* parse database times as UTC and keep the paid day valid ([#382](https://github.com/HannesOberreiter/btree/issues/382)) ([4cc2545](https://github.com/HannesOberreiter/btree/commit/4cc2545014ffb1ebc3c8e71aae9f9e50ebb17951))
* **server:** allow recipe mode per_hive only for checkup types ([#379](https://github.com/HannesOberreiter/btree/issues/379)) ([ec9edb4](https://github.com/HannesOberreiter/btree/commit/ec9edb4c723ee65802471fc94b17f06566598562))

## [7.16.1](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.16.0...btree-server-v7.16.1) (2026-11-20)


### Bug Fixes

* **server:** keep rating statistics when one rating column is NULL ([#370](https://github.com/HannesOberreiter/btree/issues/370)) ([c9febaf](https://github.com/HannesOberreiter/btree/commit/c9febaff12b4286139c484484ebce09e6a58307d))
* **server:** keep the active company when deleting a non-active one ([#366](https://github.com/HannesOberreiter/btree/issues/366)) ([5146d38](https://github.com/HannesOberreiter/btree/commit/5146d38a6c3e7fe85b05f7aaf9a13e1c28ef3d5d))
* **server:** let fetchTasks last-action queries look back past 2 months ([#367](https://github.com/HannesOberreiter/btree/issues/367)) ([deb7577](https://github.com/HannesOberreiter/btree/commit/deb757720f3e499ed8c217b68201a7d5ba3453a3))
* **server:** return the rearing date as a UTC ISO instant ([#372](https://github.com/HannesOberreiter/btree/issues/372)) ([c586fc5](https://github.com/HannesOberreiter/btree/commit/c586fc5fed4fe804f5c70289106a6d372922f8f3))
* **server:** show company and login e-mail on the MCP consent page ([#374](https://github.com/HannesOberreiter/btree/issues/374)) ([6358783](https://github.com/HannesOberreiter/btree/commit/63587832e7744d145d011aaa98ff4face9605648))
* **server:** style and localize the MCP consent page ([#369](https://github.com/HannesOberreiter/btree/issues/369)) ([ced9d35](https://github.com/HannesOberreiter/btree/commit/ced9d35640d57532023d672ebacc04e1c14c307b))

## [7.16.0](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.15.0...btree-server-v7.16.0) (2026-11-19)


### Features

* show the DevEUI of the scale in the scale data table ([#361](https://github.com/HannesOberreiter/btree/issues/361)) ([a27cfdc](https://github.com/HannesOberreiter/btree/commit/a27cfdcd14bf37edd24bf9604dde881862290544))


### Bug Fixes

* **server:** switch the company API on and off again ([#362](https://github.com/HannesOberreiter/btree/issues/362)) ([9fc4b3a](https://github.com/HannesOberreiter/btree/commit/9fc4b3ab710eacd374a78c9dc6a953fb2ee7d061))
* store a missing scale value as null and not as 0 ([#363](https://github.com/HannesOberreiter/btree/issues/363)) ([8c93149](https://github.com/HannesOberreiter/btree/commit/8c93149498fa984385635c7e058cfd7a87830cd7))

## [7.15.0](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.14.0...btree-server-v7.15.0) (2026-11-18)


### Features

* add TTN webhook for LoRaWAN scales ([#358](https://github.com/HannesOberreiter/btree/issues/358)) ([60cdef3](https://github.com/HannesOberreiter/btree/commit/60cdef321d7b49a19145bd286da5f899ea4a9c72))


### Bug Fixes

* **server:** exec node so it receives SIGTERM ([#356](https://github.com/HannesOberreiter/btree/issues/356)) ([0bd5c6c](https://github.com/HannesOberreiter/btree/commit/0bd5c6c2937852ed90832c6ae7424a1a6bd83556))

## [7.14.0](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.13.1...btree-server-v7.14.0) (2026-11-18)


### Features

* **server:** add titles to MCP tools ([#344](https://github.com/HannesOberreiter/btree/issues/344)) ([dcfe945](https://github.com/HannesOberreiter/btree/commit/dcfe94561117c60163946bb11e68c36653a351c6))


### Bug Fixes

* **deps:** apply patch updates and pin deploy actions ([#346](https://github.com/HannesOberreiter/btree/issues/346)) ([5f47f49](https://github.com/HannesOberreiter/btree/commit/5f47f49402cf26c1a4751d546f379fd169b940b5))
* **server:** match CORS origins exactly ([#341](https://github.com/HannesOberreiter/btree/issues/341)) ([efde0a8](https://github.com/HannesOberreiter/btree/commit/efde0a89555802c859f5077080dd35539f45e0d8))
* **server:** match external CORS routes by path ([#342](https://github.com/HannesOberreiter/btree/issues/342)) ([ade0b99](https://github.com/HannesOberreiter/btree/commit/ade0b9991b21a110c373e9c059c43045b5557f96))

## [7.13.1](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.13.0...btree-server-v7.13.1) (2026-11-11)


### Bug Fixes

* require a birth date on queens ([#329](https://github.com/HannesOberreiter/btree/issues/329)) ([9d4a411](https://github.com/HannesOberreiter/btree/commit/9d4a411b2cf162d9ff1ebcd39dbb0b865e75fc80))
* require dates on tasks, todos and movements ([#331](https://github.com/HannesOberreiter/btree/issues/331)) ([8623df8](https://github.com/HannesOberreiter/btree/commit/8623df809f5de5ff035146b1e7082df4edaa1268))
* **server:** keep a new queen active outside UTC ([#333](https://github.com/HannesOberreiter/btree/issues/333)) ([699ee0b](https://github.com/HannesOberreiter/btree/commit/699ee0bc3a3bf1298b256413fba68128052dd6ea))
* **server:** make queen and charge dates NOT NULL ([#330](https://github.com/HannesOberreiter/btree/issues/330)) ([293a186](https://github.com/HannesOberreiter/btree/commit/293a1866905df7e5957dafc3b9235bf663818314))
* **server:** return apiary fields only for apiary groups ([#328](https://github.com/HannesOberreiter/btree/issues/328)) ([e1ba26a](https://github.com/HannesOberreiter/btree/commit/e1ba26a4dd47076b3c773ae60da4edb067e97e1f))

## [7.13.0](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.12.3...btree-server-v7.13.0) (2026-11-10)


### Features

* **server:** add listCompanyUsers agent tool ([#317](https://github.com/HannesOberreiter/btree/issues/317)) ([fd2ce9b](https://github.com/HannesOberreiter/btree/commit/fd2ce9b00b29d5333d0acf9e81491413859c37bb))
* **server:** page agent fetchTasks results and add compact formats ([#318](https://github.com/HannesOberreiter/btree/issues/318)) ([2e3d91f](https://github.com/HannesOberreiter/btree/commit/2e3d91f1c18fe396136ab6d913de10cdad62dc4c))
* **server:** page movement, queen and apiary tools ([#322](https://github.com/HannesOberreiter/btree/issues/322)) ([789f280](https://github.com/HannesOberreiter/btree/commit/789f280a0bfe13b9ff6f6f2e050fc5b247bea6dd))
* **server:** page warehouse tools ([#321](https://github.com/HannesOberreiter/btree/issues/321)) ([ff10ff2](https://github.com/HannesOberreiter/btree/commit/ff10ff2e8e6d3bc0dc3ed4678312d84349b53f45))


### Bug Fixes

* require a date on charges ([#320](https://github.com/HannesOberreiter/btree/issues/320)) ([1473099](https://github.com/HannesOberreiter/btree/commit/1473099633dad29eda5ae31d46b052d90a44076a))
* **server:** expose findHives to agents and fix includeDeleted ([#319](https://github.com/HannesOberreiter/btree/issues/319)) ([4516b9c](https://github.com/HannesOberreiter/btree/commit/4516b9ccea5d1f7747815dc364d069c8b581a2d5))


### Performance

* **server:** index task lists by company and date ([#316](https://github.com/HannesOberreiter/btree/issues/316)) ([fd3bc99](https://github.com/HannesOberreiter/btree/commit/fd3bc992553528cf92f2b0f0b142a9fae3892b6b))

## [7.12.3](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.12.2...btree-server-v7.12.3) (2026-11-09)


### Bug Fixes

* address German users with du and fix German spelling in app and mails ([#300](https://github.com/HannesOberreiter/btree/issues/300)) ([ee8cb04](https://github.com/HannesOberreiter/btree/commit/ee8cb0490cca24396d5a7d88fb6263a0079ef07f))
* address Italian users with tu and fix wrong Italian texts ([#303](https://github.com/HannesOberreiter/btree/issues/303)) ([13453cf](https://github.com/HannesOberreiter/btree/commit/13453cf9e66dd7183c1857a7bf60ea7954a617d1))
* **deps:** apply security patch updates ([#308](https://github.com/HannesOberreiter/btree/issues/308)) ([1f8f31f](https://github.com/HannesOberreiter/btree/commit/1f8f31f2418ee223109461ebcccba15e688366e6))
* fix English spelling in app and mails ([#301](https://github.com/HannesOberreiter/btree/issues/301)) ([b8e8a4f](https://github.com/HannesOberreiter/btree/commit/b8e8a4fa9d524704f2ad15ae7c78785f1362f7d9))
* fix wrong French texts in app and mails ([#302](https://github.com/HannesOberreiter/btree/issues/302)) ([75a7895](https://github.com/HannesOberreiter/btree/commit/75a7895668a4da66806a52fca5d23944e3c55511))
* **map:** limit recent pest observations to one month ([#304](https://github.com/HannesOberreiter/btree/issues/304)) ([4b80c49](https://github.com/HannesOberreiter/btree/commit/4b80c499ac6bf5c69a2684113f30dd360bd56149))
* **server:** correct ownership checks, hive defaults, varroa average and movement delete ([#298](https://github.com/HannesOberreiter/btree/issues/298)) ([7218619](https://github.com/HannesOberreiter/btree/commit/7218619844354391d918bc427c9f6806089f7411))

## [7.12.2](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.12.1...btree-server-v7.12.2) (2026-11-06)


### Bug Fixes

* **server:** accept only PayPal order IDs in the capture route ([#290](https://github.com/HannesOberreiter/btree/issues/290)) ([48eae84](https://github.com/HannesOberreiter/btree/commit/48eae84e0d7b1bb9587657be0e92a3bbf57dc7b2))

## [7.12.1](https://github.com/HannesOberreiter/btree/compare/btree-server-v7.12.0...btree-server-v7.12.1) (2026-11-06)


### Bug Fixes

* **wizbee:** keep documentation results below the size limit ([#278](https://github.com/HannesOberreiter/btree/issues/278)) ([22b208c](https://github.com/HannesOberreiter/btree/commit/22b208c16146f60bdcf151801a1b44a5f6be2bcc))

## [7.12.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.11.0...btree-server-v7.12.0) (2026-11-06)


### Features

* **db:** add stock recipe and task link tables ([5acdda6](https://github.com/HannesOberreiter/btree_server/commit/5acdda60675847a2a597d987197b0bbe6309c3be))
* **stock:** book from the new recipe on a type change ([cd62fee](https://github.com/HannesOberreiter/btree_server/commit/cd62feedafe4af9f9eec1f83168bcc4f7fc7439f))
* **stock:** book stock from tasks ([8e2bf1e](https://github.com/HannesOberreiter/btree_server/commit/8e2bf1e73e9c90afe1832ab150f72b83c4b4563d))
* **wizbee:** move to Mistral Large 4 and Voxtral Transcribe 3 ([cf1b204](https://github.com/HannesOberreiter/btree_server/commit/cf1b204785894b9d3be6b88f725f5150c4bd82ff))
* **wizbee:** report stored task amounts in tool results ([88705fd](https://github.com/HannesOberreiter/btree_server/commit/88705fd8303f99661f54afc011f4d7a5bce5e395))


### Bug Fixes

* **charge:** deny read-only role on charge update ([d8fc615](https://github.com/HannesOberreiter/btree_server/commit/d8fc61554913a68eef5b1e09c9359777bcb1b9db))
* **wizbee:** charge voice notes per audio minute ([eed5e05](https://github.com/HannesOberreiter/btree_server/commit/eed5e05b98b8c91c133fd6411284bd2a767c57f1))

## [7.11.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.10.0...btree-server-v7.11.0) (2026-11-05)


### Features

* **weather:** add apiary forecast endpoint ([d8c87ea](https://github.com/HannesOberreiter/btree_server/commit/d8c87eacd585fefd1cea5c9f41c2b09014a0b32b))


### Bug Fixes

* **fieldsetting:** accept settings object in PATCH ([35a7800](https://github.com/HannesOberreiter/btree_server/commit/35a7800b4b327e6373734c251c159c149a39eaf0))
* **weather:** format local times with time zone name ([a75c643](https://github.com/HannesOberreiter/btree_server/commit/a75c6435e1f0be9b0dd825eea65459b967d40966))
* **wizbee:** delete orphan requests in daily cleanup ([4139d21](https://github.com/HannesOberreiter/btree_server/commit/4139d21ae6708ed82522c88e32387abbab4ff8de))


### Miscellaneous

* **cron:** log duration of each cron task ([298cc05](https://github.com/HannesOberreiter/btree_server/commit/298cc051cad07e3df37ce559dd99cbf3a7bb412b))
* **db:** drop legacy wizbee_tokens table ([43989a9](https://github.com/HannesOberreiter/btree_server/commit/43989a9730f3339972dda607fedce4d4472f087c))

## [7.10.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.9.2...btree-server-v7.10.0) (2026-10-23)


### Features

* **wizbee:** add listQueens tool ([bd22c8f](https://github.com/HannesOberreiter/btree_server/commit/bd22c8f49a165f17c73b4ee6dcb6d82e668bc50e))


### Bug Fixes

* **queen:** apply latest filter to list total ([bd22c8f](https://github.com/HannesOberreiter/btree_server/commit/bd22c8f49a165f17c73b4ee6dcb6d82e668bc50e))

## [7.9.2](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.9.1...btree-server-v7.9.2) (2026-10-07)


### Bug Fixes

* **session:** don't restore destroyed session on refresh ([5ea0aa2](https://github.com/HannesOberreiter/btree_server/commit/5ea0aa24dee4f5e0ddb1fd964157f82b3f4e4444))
* **session:** refresh user without regenerating session ([53819ce](https://github.com/HannesOberreiter/btree_server/commit/53819ce938c057284e85c26293fc8dd88f43cd9d))

## [7.9.1](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.9.0...btree-server-v7.9.1) (2026-10-06)


### Bug Fixes

* **db:** only stamp deleted_at on real deletions ([058b9ee](https://github.com/HannesOberreiter/btree_server/commit/058b9ee0d0670e55d87e943c56da2926d78163ea))


### Miscellaneous

* **db:** regenerate database types ([90423ad](https://github.com/HannesOberreiter/btree_server/commit/90423ad67d9a730af3fd56d6a86e582a81d3984f))
* **db:** remove unused timestamp migration draft ([0a13f6f](https://github.com/HannesOberreiter/btree_server/commit/0a13f6ff30ea15063bd0cf2d480a02f769308e34))
* **nginx:** replace direct API vhosts with Bunny origin templates ([8214464](https://github.com/HannesOberreiter/btree_server/commit/8214464432c90b738e0c78af21569085d76dabb8))

## [7.9.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.8.0...btree-server-v7.9.0) (2026-10-06)


### Features

* **cache:** prepare public data for CDN caching ([0d8cac0](https://github.com/HannesOberreiter/btree_server/commit/0d8cac033a5aecc2fafc5f21bd1d43307e003b02))
* **cron:** add guarded manual runs and off switch ([1d1bdf5](https://github.com/HannesOberreiter/btree_server/commit/1d1bdf560995df874cf2ab3a21e2e76b55e4bfee))
* **pest:** expand Vespa velutina sources ([#251](https://github.com/HannesOberreiter/btree_server/issues/251)) ([a158031](https://github.com/HannesOberreiter/btree_server/commit/a15803109e43ecbf2f8a72a93a4e4dd6aab4dd3e))


### Bug Fixes

* **cache:** harden public observation caching ([6c4a4cc](https://github.com/HannesOberreiter/btree_server/commit/6c4a4ccd875007cb96c1302a901698a3078f2b5c))
* **company:** match name limit to database ([ab50750](https://github.com/HannesOberreiter/btree_server/commit/ab50750a8b20f624c81cf36720c75f4648a53eb3))
* **dropbox:** await refresh and return fresh token ([c59e9b1](https://github.com/HannesOberreiter/btree_server/commit/c59e9b18f9322fe06814a545b31b8d2524919f07))
* **map:** limit recent observations to 60 days ([2fc6111](https://github.com/HannesOberreiter/btree_server/commit/2fc6111f9e13789797e96e6d27d930f3ba224464))
* remove deprecated Fastify logging option ([034a6be](https://github.com/HannesOberreiter/btree_server/commit/034a6befc5a0df7d5f9c72d009b9c6454e2f2382))


### Miscellaneous

* **deps:** migrate to Archiver 8 ([b87ca09](https://github.com/HannesOberreiter/btree_server/commit/b87ca09b5b7e5fa136112e61ad3247bc163c8e91))
* **deps:** migrate to TypeScript 7 ([86ea0f2](https://github.com/HannesOberreiter/btree_server/commit/86ea0f2e4f9fac2c6bff596fa53b05ca216468d4))
* **deps:** migrate Zod provider to 7 ([6154aac](https://github.com/HannesOberreiter/btree_server/commit/6154aac533eab495b09dad3dc5b9a79c1d10d2f6))
* **deps:** update compatible minor packages ([0a2c9f5](https://github.com/HannesOberreiter/btree_server/commit/0a2c9f50546b9533a93f37a00a051ae9b3ab7888))
* **deps:** update compatible packages ([f8280a3](https://github.com/HannesOberreiter/btree_server/commit/f8280a35428fe00b06f035c389e560d99b0a1c6b))
* **deps:** upgrade Kysely to 0.29.6 ([50c3fb6](https://github.com/HannesOberreiter/btree_server/commit/50c3fb65dec23d70bea68ccef0c3208ee14c7f5e))
* **deps:** upgrade rate-limit to 11 ([9685a14](https://github.com/HannesOberreiter/btree_server/commit/9685a144190d20a3a1eda182b37c98308167549a))
* **deps:** upgrade to Redis 6 ([8d8dde7](https://github.com/HannesOberreiter/btree_server/commit/8d8dde707ece6b2944e54eac40fa1eac11de4f81))
* **deps:** upgrade to Vitest 5 ([42dd74c](https://github.com/HannesOberreiter/btree_server/commit/42dd74c693205b4554a9c1d43245fa208995f4cf))
* **deps:** upgrade type-aware lint tooling ([a03ca10](https://github.com/HannesOberreiter/btree_server/commit/a03ca107f13070ace7592ec410be08ae633bd0d6))
* **deps:** upgrade Zod to 4.6.5 ([1575a72](https://github.com/HannesOberreiter/btree_server/commit/1575a72362183392c4278b397350beea226f6725))

## [7.8.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.7.0...btree-server-v7.8.0) (2026-09-14)


### Features

* **mcp:** add guidance and prompts ([ddebf46](https://github.com/HannesOberreiter/btree_server/commit/ddebf465e1e06c3cc9c0873334bbe304c2057580))
* **mcp:** add OAuth-secured remote server ([3416dc4](https://github.com/HannesOberreiter/btree_server/commit/3416dc4942862b95d245fadf2085dc3f76577748))


### Bug Fixes

* **mcp:** allow consent callback redirect ([91a4cf5](https://github.com/HannesOberreiter/btree_server/commit/91a4cf5749345863e5c412ab13b093240ded66c6))
* **mcp:** allow consent form from sandbox ([733be77](https://github.com/HannesOberreiter/btree_server/commit/733be77b807cd2b69fae8d2f7011215b14e3269b))
* **mcp:** scope origin check to transport ([f1e1c0e](https://github.com/HannesOberreiter/btree_server/commit/f1e1c0efd57f443acc48ad25b734339ceb305e58))
* **mcp:** support omitted OAuth resource ([75c1eca](https://github.com/HannesOberreiter/btree_server/commit/75c1eca3c2d510c8e0d57533a46543ea730fd6de))

## [7.7.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.6.1...btree-server-v7.7.0) (2026-08-27)


### Features

* **pest:** import Austrian Velutina reports ([ac9c983](https://github.com/HannesOberreiter/btree_server/commit/ac9c9837c429f67133c025563ad56bfd5000e161))

## [7.6.1](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.6.0...btree-server-v7.6.1) (2026-08-16)


### Bug Fixes

* **query:** preserve table search text ([afc6c2f](https://github.com/HannesOberreiter/btree_server/commit/afc6c2f3ba777a6325af3d96b4ab96de694d68e8))
* **tables:** support sortable columns ([499d8c2](https://github.com/HannesOberreiter/btree_server/commit/499d8c20d8256ffbd21bb3cd876995f0e896dd74))

## [7.6.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.5.2...btree-server-v7.6.0) (2026-08-11)


### Features

* **charge:** add inventory adjustments ([21f10fd](https://github.com/HannesOberreiter/btree_server/commit/21f10fd53327e105933d63adf6e08a00862e8ee0))
* **wax:** add inventory corrections ([866bdaf](https://github.com/HannesOberreiter/btree_server/commit/866bdafd75d003f12e2a64f29b71db68b00065af))


### Bug Fixes

* **logging:** fingerprint iCal API keys ([526e999](https://github.com/HannesOberreiter/btree_server/commit/526e999c38c9f873dd81114898cfc5a3d92f0700))
* **logging:** log iCal 404s as info ([512acd8](https://github.com/HannesOberreiter/btree_server/commit/512acd81cba7534a2dcd979debb9330d6513f89b))
* **wax:** copy inventory notes to lots ([035ef8b](https://github.com/HannesOberreiter/btree_server/commit/035ef8b47dde058a45d3c71fc631e3a250b2bb52))

## [7.5.2](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.5.1...btree-server-v7.5.2) (2026-08-05)


### Bug Fixes

* **api:** restore migrated filters ([5e94440](https://github.com/HannesOberreiter/btree_server/commit/5e94440a3665be6022f8a2268e8752b0e9333279))

## [7.5.1](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.5.0...btree-server-v7.5.1) (2026-08-04)


### Performance

* **statistics:** query task-specific tables ([b94ec15](https://github.com/HannesOberreiter/btree_server/commit/b94ec15ec3e03101cd6ec6b4cb03867d3f93fec4))
* **statistics:** query task-specific tables ([559d80d](https://github.com/HannesOberreiter/btree_server/commit/559d80de16585c76ebf5030617fc3a0832b09749))

## [7.5.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.4.0...btree-server-v7.5.0) (2026-08-04)


### Features

* **api:** add schemas for remaining routes ([3f2e5e4](https://github.com/HannesOberreiter/btree_server/commit/3f2e5e4600405dc1033b2648fdede400fe39d942))
* **api:** publish Zod OpenAPI contracts ([6a19d6d](https://github.com/HannesOberreiter/btree_server/commit/6a19d6d433bf5e3c4649ea7295fe8aa1c8f67515))
* **wax:** add traceable wax ledger ([b8b2515](https://github.com/HannesOberreiter/btree_server/commit/b8b25159aa0cfd451a4301c01427bb6376e7465d))


### Bug Fixes

* **agent:** preserve tool recovery details ([b45ea3f](https://github.com/HannesOberreiter/btree_server/commit/b45ea3f01b012d2d76ac8e0debedb40cf3a67d18))
* **audit:** misc errors in payment and membership ([dd7a6db](https://github.com/HannesOberreiter/btree_server/commit/dd7a6dbcad6bb71619a9d4b026b355133a76cdbc))
* **auth:** enforce OAuth access policy ([83bdda8](https://github.com/HannesOberreiter/btree_server/commit/83bdda87a56d06212f4470f622e0e60a285f20b5))
* **auth:** enforce WizBee tool roles ([5a26bd7](https://github.com/HannesOberreiter/btree_server/commit/5a26bd7425910c84cd81bdea918bd1d7b8625dda))
* **security:** enforce location ownership ([33df903](https://github.com/HannesOberreiter/btree_server/commit/33df9037105c15257d34ba47a2dde19a02ef6667))


### Miscellaneous

* **agent-key:** replace model wrapper ([f399c72](https://github.com/HannesOberreiter/btree_server/commit/f399c725b1713c4bdfbb9392e27382f8dca2430a))
* **apiary:** migrate routes to Kysely ([c32552d](https://github.com/HannesOberreiter/btree_server/commit/c32552d3b356faaf41fd21adbd7f1ccbec09df5e))
* **api:** deepen domain modules ([b7c62b1](https://github.com/HannesOberreiter/btree_server/commit/b7c62b148b733e21045c17362e1ae1f0f1c343e5))
* **calendar:** migrate reads to Kysely ([3619b73](https://github.com/HannesOberreiter/btree_server/commit/3619b73c0d3d98365f3619d56c1c771bd9f1cf1d))
* **company:** migrate archive persistence ([3191232](https://github.com/HannesOberreiter/btree_server/commit/3191232bce155ebe168f84b8adfa64e718ba542b))
* **company:** migrate workspace operations ([0a32c04](https://github.com/HannesOberreiter/btree_server/commit/0a32c04444549360c2957a23c225307e850ee0ae))
* **db:** make Kysely types reproducible ([c05636f](https://github.com/HannesOberreiter/btree_server/commit/c05636f697b1c07438a13aea66cc46fdaf97b4e2))
* **db:** remove Objection runtime ([5a324b5](https://github.com/HannesOberreiter/btree_server/commit/5a324b56ba71a2276e8111453a65b0091d96aff5))
* **dropbox:** migrate persistence to Kysely ([c7fd328](https://github.com/HannesOberreiter/btree_server/commit/c7fd328a3cbf765ecfc74c9eab9d6c817ada7b46))
* **field-setting:** migrate routes to Kysely ([ee3ebf3](https://github.com/HannesOberreiter/btree_server/commit/ee3ebf369c81e51d0ff119dbca928da43a9d5064))
* **hive:** migrate CRUD to Kysely ([5f9244d](https://github.com/HannesOberreiter/btree_server/commit/5f9244d571771e4c3becaa3455c96d66f5109726))
* **identity:** migrate persistence to Kysely ([18cafc7](https://github.com/HannesOberreiter/btree_server/commit/18cafc715d5b51805205d841db57d8fcbb95e01c))
* **observations:** deepen Kysely operations ([ff93466](https://github.com/HannesOberreiter/btree_server/commit/ff9346699e1efceab0f9acb6043bb554f28ffcdb))
* **options:** migrate routes to Kysely ([96c1b5d](https://github.com/HannesOberreiter/btree_server/commit/96c1b5d3fdaa309c3b8c910db8199799f0d521a0))
* **payments:** remove Stripe integration ([d4a05e2](https://github.com/HannesOberreiter/btree_server/commit/d4a05e2697e42c9753a1b96dd4a53f132f342a42))
* **phase4:** migrate business slices to Kysely ([e52fdf1](https://github.com/HannesOberreiter/btree_server/commit/e52fdf152e25d0e6d65de522ce3a7da8f7d5de31))
* **scale-data:** migrate routes to Kysely ([ab4fe2a](https://github.com/HannesOberreiter/btree_server/commit/ab4fe2a8e77a389d011eba9c0c614615606cdfdd))
* **scale:** migrate routes to Kysely ([4d54a44](https://github.com/HannesOberreiter/btree_server/commit/4d54a44662f834b94813f6c9038f51373da299f8))
* **statistics:** migrate reads to Kysely ([738cf94](https://github.com/HannesOberreiter/btree_server/commit/738cf94daad2eae569b275352aeb383648d61f19))
* **tasks:** migrate routes to Kysely ([c9fd1bf](https://github.com/HannesOberreiter/btree_server/commit/c9fd1bffaa810d88f537c1462f6cbc0b5a2dc30d))
* **todo:** deepen Kysely operations ([b7e60fe](https://github.com/HannesOberreiter/btree_server/commit/b7e60fe49685b48feb99910c06161d5713e2547d))

## [7.4.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.3.1...btree-server-v7.4.0) (2026-07-20)


### Features

* **logging:** add container-ready logging ([ce45fa8](https://github.com/HannesOberreiter/btree_server/commit/ce45fa856dbdcd3cb0bdbbcf9c70e0f6eaef0b03))
* **wizbee:** manage apiaries, hives, movements ([e7089d1](https://github.com/HannesOberreiter/btree_server/commit/e7089d1cdbeec76c4d8a024890e829e2c04159b3))


### Bug Fixes

* **docker:** skip migrations in child containers ([f857414](https://github.com/HannesOberreiter/btree_server/commit/f857414167422121f2caf531b9a25e4bb809cac1))

## [7.3.1](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.3.0...btree-server-v7.3.1) (2026-06-12)


### Bug Fixes

* :bug: fix number string to number conversion ([c53ebe9](https://github.com/HannesOberreiter/btree_server/commit/c53ebe9143459631413b9dd9fb03432193c8b419))

## [7.3.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.2.0...btree-server-v7.3.0) (2026-06-12)


### Features

* :sparkles: add oauth endpoint for customGPT btree ([4377268](https://github.com/HannesOberreiter/btree_server/commit/4377268eeca10a58da5373ef9988dae50bd7f8df))
* wizbee model changed to Mistral Medium 3.5 ([2277be6](https://github.com/HannesOberreiter/btree_server/commit/2277be64566c2c50f7f2a83be4588477bcd5fecb))


### Performance

* **weather:** cache historical temperatures ([3319ff3](https://github.com/HannesOberreiter/btree_server/commit/3319ff3cf13b61fd7f8953325829254ad341fde6))


### Miscellaneous

* add tools to schema ([7f0668c](https://github.com/HannesOberreiter/btree_server/commit/7f0668c802b10af494b009991d6e2faddd3f1878))
* allow oauth with other origin ([e74e28f](https://github.com/HannesOberreiter/btree_server/commit/e74e28fef07e1054ad304f9013b23b071e018e79))
* call tool endpoint ([3946096](https://github.com/HannesOberreiter/btree_server/commit/39460965bfd387ed5a306ead089041f32dcb7076))
* change to custom chatgpt endpoint ([9153d79](https://github.com/HannesOberreiter/btree_server/commit/9153d79a0b7df9c1b7d1d9fd09e8a2fc5ba6c065))
* fix oauth tokens ([cee2def](https://github.com/HannesOberreiter/btree_server/commit/cee2def68c2b5c95db58284cd3a3d01be1744d1f))
* lint and internal fixes ([b35e722](https://github.com/HannesOberreiter/btree_server/commit/b35e722fffa757dd272b3c2261a34d4c77911713))
* make oauth allow list less strict ([cb2bda2](https://github.com/HannesOberreiter/btree_server/commit/cb2bda243700d7626c6e1b15a18b857c3e052404))
* migrate to pnpm, oxlint, oxfmt ([8de6127](https://github.com/HannesOberreiter/btree_server/commit/8de6127f3d5e4685afb56f0180d74a85a7d79d29))
* type checks and test fixes ([01f4265](https://github.com/HannesOberreiter/btree_server/commit/01f4265780b1c4465cad00ab3bbeba7eaca0d8e2))

## [7.2.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.1.1...btree-server-v7.2.0) (2026-05-07)


### Features

* :sparkles: add elevation endpoint for apiaries ([1036f2d](https://github.com/HannesOberreiter/btree_server/commit/1036f2d4b48369dd4b550a1a0afe276af622d50f))


### Bug Fixes

* :bug: improve fetching documentation and answering ([c6d4758](https://github.com/HannesOberreiter/btree_server/commit/c6d47587c982817f768dbf33683c276ee83788b9))
* :bug: limit coupon usage to 48h per company ([519ce54](https://github.com/HannesOberreiter/btree_server/commit/519ce54dbeb3d2c3caeb2b756e9ef6e4a17e11ef))

## [7.1.1](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.1.0...btree-server-v7.1.1) (2026-04-30)


### Bug Fixes

* :bug: fix invoice mail title ([dd2d123](https://github.com/HannesOberreiter/btree_server/commit/dd2d123a4109f27b49cb28ec16d39c4011ef909d))
* :sparkles: reduce tokens for wizbee by trimming system prompt ([6f4acf5](https://github.com/HannesOberreiter/btree_server/commit/6f4acf520af43e233aaadc6116c47a0f44685fa3))


### Miscellaneous

* :mute: remove debug logs ([ac4effa](https://github.com/HannesOberreiter/btree_server/commit/ac4effae8b8e3962d5baa2ea739930f5aec71b09))
* compress intrsuctions ([9a3888c](https://github.com/HannesOberreiter/btree_server/commit/9a3888c7703bf38c2755747dca4caf93255b3dc6))
* move agents file ([5e523b0](https://github.com/HannesOberreiter/btree_server/commit/5e523b01e814a923086c2c3d4347a0863bb25bf5))

## [7.1.0](https://github.com/HannesOberreiter/btree_server/compare/v7.0.0...v7.1.0) (2026-04-23)


### Features

* :sparkles: new endpoint for llms agents ([bae57c8](https://github.com/HannesOberreiter/btree_server/commit/bae57c89f53668553bb166c94a9ab59f083ea530))
* :sparkles: improve pest (velutina, aethina) fetching and add new endpoint for france ([663661d](https://github.com/HannesOberreiter/btree_server/commit/663661df8a9704f34788e9a309273cb98799db8d))
* :sparkles: use AGES AFB map for austria zones ([50c5e00](https://github.com/HannesOberreiter/btree_server/commit/50c5e00a825c97cf6fc65ccceaa3df1e3eb03c7a))
* :sparkles: allow voice transcription ([04d3910](https://github.com/HannesOberreiter/btree_server/commit/04d3910e8b45e9f015776bda4b4f8364b13b7839))
* :sparkles: automatically send invoice as PDF after payment is received from service ([1c1f738](https://github.com/HannesOberreiter/btree_server/commit/1c1f738b6d47ce8e4bce182db51aee9869311cdc))
* :sparkles: automatically create invoice for premium payment if requested by user ([240d8bc](https://github.com/HannesOberreiter/btree_server/commit/240d8bcf6330b664cae39b9ca192b64ff78ed7cc))


### Bug Fixes

* :bug: improve hanging teardown of logger ([015af6b](https://github.com/HannesOberreiter/btree_server/commit/015af6b26a098d00a9666939de92510e26c59b36))
* :bug: improve error logs serialize ([54c2dd3](https://github.com/HannesOberreiter/btree_server/commit/54c2dd36f91b965e5661387a3d8f803cb6699a32))
* :bug: apiary wizbee tool call wrong key for apiary filter on tasks ([395360e](https://github.com/HannesOberreiter/btree_server/commit/395360e913dc5401f9fde9a6e12dbbd69113c88c))
* :zap: wizbee improve error recovery on tool calls ([4646d69](https://github.com/HannesOberreiter/btree_server/commit/4646d6929fab2ec4029c5da42fc0afed039d357b))
* :bug: improve wizbee overflow and tool calling ([aef8feb](https://github.com/HannesOberreiter/btree_server/commit/aef8feb4b2a9160d180072ce2e0dec0ec1b6bb87))


### Miscellaneous

* :art: minor env changes ([c65c0ee](https://github.com/HannesOberreiter/btree_server/commit/c65c0eec46571999e458fd9554f84e8822a24941))
* types fix ([ea5907a](https://github.com/HannesOberreiter/btree_server/commit/ea5907a533e33db33a213081be3be331c35aa3b9))
* :mute: remove logs ([6714b28](https://github.com/HannesOberreiter/btree_server/commit/6714b28a0c70ccdd79a723f1930e8ba12bf2ce08))
* remove versioning in package json ([fabff16](https://github.com/HannesOberreiter/btree_server/commit/fabff16256444fb14bcdf903cf9f6f640590f075))
* Merge branch 'main' into beta ([d24953f](https://github.com/HannesOberreiter/btree_server/commit/d24953f))
* fix package lock ([5d082ab](https://github.com/HannesOberreiter/btree_server/commit/5d082ab2b08a81127ef6ffd733fd524a4ab82619))

## [7.0.0](https://github.com/HannesOberreiter/btree_server/compare/btree-server-v7.0.0...btree-server-v7.0.0) (2026-04-17)


### Features

* :sparkles: automated release notes ([#216](https://github.com/HannesOberreiter/btree_server/issues/216)) ([ab2a654](https://github.com/HannesOberreiter/btree_server/commit/ab2a654e0c6d125aece433f4d88f229dc85a2e3f))
