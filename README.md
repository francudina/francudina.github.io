# Nioquant

Static website for [nioquant](https://nioquant.com), published with GitHub Pages. The homepage presents Lamp 01, colour combinations, lifestyle scenes and launch notifications. Custom design services live at `/design/`, laboratory stands at `/stands/`, software at `/software/`, and the shared inquiry list at `/contact/`.

## Local development

```sh
python3 -m http.server 8765 --bind 127.0.0.1
node --test tests/*.test.mjs
```

## Lamp photography and combinations

Web folders under `assets/lamps/lamp01/` use `base-shade` names. Supported base names are `matcha`, `olive`, `brown`, `white`; shade names are `beige`, `yellow`, `white`. Orange light through the beige shade is labelled Beige.

Originals are numbered in display order (`1.jpg`, `2.jpg`, `3.jpg`). Originals are stored locally under `local/sources/lamps/lamp01/`. The matcha–beige `4.jpg` is the horizontal hero and stays outside the detail gallery. To prepare new or edited photographs:

```sh
python3 local/scripts/prepare-lamp-images.py
node local/scripts/build-lamp-variants.mjs
```

Image preparation requires Pillow; `--variant matcha-white` processes just that folder. It renames originals and exports proportional web sizes without rotating, straightening, cropping or enforcing 4:5. Each public `web/` folder contains JPEG fallbacks and responsive WebP exports. Dimension metadata and `alignment.json` stay under `local/sources/lamps/lamp01/`.

The manifest builder discovers available folders and exports `assets/lamp-variants.mjs`, shared by the browser and mail Worker. Publish the manifest and web exports together. Folder discovery runs during preparation because GitHub Pages serves static files.

Scene originals and provenance are described in [the asset notes](assets/lamps/lamp01/matcha-beige/README.md). Source images are retained locally in `local/sources/lamps/lamp01/scene-sources/`.

## Shared header and footer

`assets/site-header.mjs` and `assets/site-footer.mjs` supply the shared components mounted by `assets/site.mjs`. After editing their markup, regenerate the static fallbacks:

```sh
node local/scripts/sync-site-header.mjs
node local/scripts/sync-site-footer.mjs
```

Shared layout and typography belong in `assets/site.css`. Redirect pages do not have a separate header or footer.

## Notifications and inquiries

Both forms use the Cloudflare Worker/Resend endpoint in `assets/site-config.mjs`. Requests are delivered to the studio inbox; there is no separate newsletter database. Forms show success only after the backend confirms delivery. See [backend setup](backend/README.md).

The colour builder, launch form and Your List share validated lamp selections through `assets/lamp-notification-store.mjs`, including updates across tabs. Custom services use `nioquant.inquiry.v1`; lamp combinations use `nioquant.lamp-notifications.v1`. The header counts both. Clearing Your List clears both categories; the floating notification bubble clears only lamp combinations.

Launch requests send `variants`; contact inquiries send `notificationVariants` alongside catalog `selection`. The Worker validates IDs against the shared manifest and adds canonical colour descriptions to the email. Successful submissions remove only the submitted lamp choices.

**Deployment order:** deploy the Worker from `backend/` with `npx wrangler deploy` before publishing frontend changes that add request fields or combinations. Local edits do not deploy either service.

Internal analytics reports, plans, original images and temporary exports belong in `local/`, which is ignored by Git. Development scripts are stored in `local/scripts/`; tests remain public in `tests/`.
