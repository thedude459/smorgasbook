# Changelog

## [0.3.0](https://github.com/thedude459/smorgasbook/compare/v0.2.0...v0.3.0) (2026-12-31)


### Features

* **families:** limit how many families one person can start ([#108](https://github.com/thedude459/smorgasbook/issues/108)) ([e73aff2](https://github.com/thedude459/smorgasbook/commit/e73aff285948b780655f5bf4af1a871cc7cd6b68f45e9f94056c2f5d7a57ccda))
* give the app a warmer look ([#115](https://github.com/thedude459/smorgasbook/issues/115)) ([c03a227](https://github.com/thedude459/smorgasbook/commit/c03a227711701a154b562f66b39cd0131487fb6e528fa3a34998202a6e55c127))
* **hosting:** copy all scans of a site to a folder, and back ([#109](https://github.com/thedude459/smorgasbook/issues/109)) ([f96112e](https://github.com/thedude459/smorgasbook/commit/f96112e0372067fce4b36432a638572b2563f78c2533ba9fd615590d0a5f1171))
* **hosting:** keep scans in Vercel Blob, S3 or a local folder ([#93](https://github.com/thedude459/smorgasbook/issues/93)) ([9750b78](https://github.com/thedude459/smorgasbook/commit/9750b78219b4e8d5de6ef41f7092e94d2cd1fd0589ec736c2f2881b09bd6b788))
* **recipes:** add a photo of the dish ([#104](https://github.com/thedude459/smorgasbook/issues/104)) ([97b540e](https://github.com/thedude459/smorgasbook/commit/97b540eb49c4c936672a7d7dfabfb0cf134dc0698838a399f7b69300d92333ad))
* **recipes:** keep photos and PDFs of the original with a recipe ([#99](https://github.com/thedude459/smorgasbook/issues/99)) ([65295e7](https://github.com/thedude459/smorgasbook/commit/65295e7aab883b498fb71c6bc2d7b6b9d28885e31f3b2de5bd2f86dbdbd6c596))
* **recipes:** put the scans in a downloaded cookbook, and restore them ([#103](https://github.com/thedude459/smorgasbook/issues/103)) ([d373fec](https://github.com/thedude459/smorgasbook/commit/d373fec7278f09e76da3aead3986b311360a81097da7b97927d68626861a15a7))
* **recipes:** tap a plate to see what someone cooks ([#117](https://github.com/thedude459/smorgasbook/issues/117)) ([505f397](https://github.com/thedude459/smorgasbook/commit/505f397459fa5c8e96a7c3490da118cbb71827e618e99ece010bcb75d8fb937e))


### Bug Fixes

* **hosting:** use a Blob store that Vercel named differently ([#101](https://github.com/thedude459/smorgasbook/issues/101)) ([5a1bc9d](https://github.com/thedude459/smorgasbook/commit/5a1bc9d34207c04ad2c34a1d91fc6c76de15891a7f8569484f248508ec6d1f04))
* **scans:** keep nothing in a public Vercel Blob store ([#120](https://github.com/thedude459/smorgasbook/issues/120)) ([ac461ca](https://github.com/thedude459/smorgasbook/commit/ac461ca370e9a9dc8a568042d9abf65c27a51bb0217e771561a71a21778c8f04))
* **sharing:** notice links that people kept, also to deleted recipes ([#106](https://github.com/thedude459/smorgasbook/issues/106)) ([f43542f](https://github.com/thedude459/smorgasbook/commit/f43542f6f6b2f5410c4069cd7ac5e99c9c82dd75e9ee0bcbcd4f50e6c143073f))

## [0.2.0](https://github.com/thedude459/smorgasbook/compare/v0.1.0...v0.2.0) (2026-12-27)


### Features

* **recipes:** explain each problem beside its own box, and set limits ([#27](https://github.com/thedude459/smorgasbook/issues/27)) ([545569d](https://github.com/thedude459/smorgasbook/commit/545569d9544d2c3d89e557e7f8753514e0439b12ac8e2aaaf67180fc1ea3954d))
* **recipes:** write recipes row by row, with suggestions ([#45](https://github.com/thedude459/smorgasbook/issues/45)) ([7f2bcaa](https://github.com/thedude459/smorgasbook/commit/7f2bcaa8387e7881d0a5b18cc116144a91ce1b1153c9a9c8eef101d439d56f7b))
* **sharing:** print recipes, and larger text and QR codes for guests ([b014989](https://github.com/thedude459/smorgasbook/commit/b014989bbbb2af9efeb109f4837104079f2093ee57df4fec1151a79d36c2bd5e))
* **sharing:** share a recipe or cookbook by link ([b014989](https://github.com/thedude459/smorgasbook/commit/b014989bbbb2af9efeb109f4837104079f2093ee57df4fec1151a79d36c2bd5e))
* **ui:** put a page's actions in one row at the top ([#78](https://github.com/thedude459/smorgasbook/issues/78)) ([f76f534](https://github.com/thedude459/smorgasbook/commit/f76f53438ea35f2fd05db0897290d03d1137da47a096d329a7b4ea1d96a1fb4b))


### Bug Fixes

* **sharing:** let only owners turn off the link to a whole cookbook ([#74](https://github.com/thedude459/smorgasbook/issues/74)) ([7f6ca4e](https://github.com/thedude459/smorgasbook/commit/7f6ca4e0c8b0c6e297486c0603a4ecd13f6b64fca792c5b0503b21d75d5897e7))

## 0.1.0 (2026-12-26)


### Features

* **accounts:** one-time invitations, password sign-in, reset links and account removal ([5358516](https://github.com/thedude459/smorgasbook/commit/535851653497fd57c3278f1fbeaa9282de03821b644c09bc9e0f1861ce101713))
* **accounts:** sessions that end after 30 days without use, and can be ended on all other devices ([5358516](https://github.com/thedude459/smorgasbook/commit/535851653497fd57c3278f1fbeaa9282de03821b644c09bc9e0f1861ce101713))
* **cookbooks:** export a cookbook as one HTML file with schema.org data, and restore it ([5358516](https://github.com/thedude459/smorgasbook/commit/535851653497fd57c3278f1fbeaa9282de03821b644c09bc9e0f1861ce101713))
* **families:** shared cookbooks with owners and members ([5358516](https://github.com/thedude459/smorgasbook/commit/535851653497fd57c3278f1fbeaa9282de03821b644c09bc9e0f1861ce101713))
* **hosting:** check settings at start, and name the one to fix ([5358516](https://github.com/thedude459/smorgasbook/commit/535851653497fd57c3278f1fbeaa9282de03821b644c09bc9e0f1861ce101713))
* **hosting:** publish a signed Docker image with each release ([#22](https://github.com/thedude459/smorgasbook/issues/22)) ([b829ea0](https://github.com/thedude459/smorgasbook/commit/b829ea0f80da45f4f12d243dabf2c1c53ed6471007e503f2b9f5cdf11eb21617))
* **hosting:** run on Vercel, or in Docker with HTTPS through Caddy ([5358516](https://github.com/thedude459/smorgasbook/commit/535851653497fd57c3278f1fbeaa9282de03821b644c09bc9e0f1861ce101713))
* **recipes:** restore deleted recipes for 30 days ([5358516](https://github.com/thedude459/smorgasbook/commit/535851653497fd57c3278f1fbeaa9282de03821b644c09bc9e0f1861ce101713))
* **recipes:** write, edit and copy recipes, without overwriting someone else's edit ([5358516](https://github.com/thedude459/smorgasbook/commit/535851653497fd57c3278f1fbeaa9282de03821b644c09bc9e0f1861ce101713))
* **storage:** Postgres and SQLite data stores that upgrade themselves ([5358516](https://github.com/thedude459/smorgasbook/commit/535851653497fd57c3278f1fbeaa9282de03821b644c09bc9e0f1861ce101713))
* **ui:** accessible pages for phones and desktops, with light and dark colours ([5358516](https://github.com/thedude459/smorgasbook/commit/535851653497fd57c3278f1fbeaa9282de03821b644c09bc9e0f1861ce101713))
