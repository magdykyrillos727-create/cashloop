# Deploying the static storefront to Pages

## One project cannot hold every file

Pages answered 500 on a subset of assets once the deployment reached about 16,700 files, and it
kept answering 500 for every deployment after that, at any size. The build was not at fault: the
same tree deployed to a fresh project served perfectly. The project's stored blobs had gone bad for
new deployments: a file the project already held and a new deployment reused came back 500 with an
empty body, while a file with new bytes uploaded in the same deploy served 200.

What that looks like from outside: the deployment reports success, `/` and some JSON serve, and a
subset of images and data files answer 500. Sampling a few hashed files gives false confidence.

Two consequences, both now part of the build:

1. **Every asset gets new bytes before a deploy.** Re-encode the images through the image library at
   their current size (that is a valid image with new bytes), and append a trailing newline to text
   assets. Wrangler then uploads them instead of deduping onto dead blobs. A build deployed
   unchanged after this will fail again; re-run the touch step first.
2. **The Hyper One photos live in their own Pages project**, `cashloop-photos`, and the build writes
   their paths as absolute URLs. The main project carries the app and the ext images, about 11,100
   files, which serves reliably.

## Verify on the alias, never on the deployment URL

After every deploy, check `https://cashloop-checkout.pages.dev` itself: the root must be
`text/html`, `/data/idx/1/31.json` must be `application/json`, and two `img/products/ext/*.webp`
must be `image/webp` with real bytes. If any of them answers 500, roll the alias back to the last
good deployment before doing anything else. `deploy_and_verify.py` does this and rolls back on its
own; `ffb0b3c1` is the pre-merge build that was live before the Hyper One catalogue.

## Wrangler opens too many files at once

Wrangler 3.114.0 opens up to 2,000 files per upload bucket and hits `EMFILE` (too many open files) in
this sandbox, which aborts the upload with "Failed to upload files". Raising `ulimit -n` is not
enough. The fix used here is to patch the cached wrangler build down to 120 files per bucket:

    sed -i 's/var MAX_BUCKET_FILE_COUNT = isWindows ? 1e3 : 2e3;/var MAX_BUCKET_FILE_COUNT = 120;/' \
      ~/.npm/_npx/*/node_modules/wrangler/wrangler-dist/cli.js

Uploads then complete in one pass.

## The touch step runs after every build, not once

`data/idx/*`, `data/manifest.json` and the other generated files come out byte-identical when the
catalogue has not changed, so they dedupe onto the dead blobs and answer 500 again. The touch step
(newline on every text asset, re-encode the images) has to run after each build and before each
deploy. Seen live on 2026-12-07: a rebuild that skipped it put `/data/manifest.json` back to 500 and
the pharmacy shelf rendered "مفيش منتجات".
