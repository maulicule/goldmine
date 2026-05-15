# web/ (placeholder)

This folder will host the Goldmine share-link landing page in v2.

When the plugin generates a share URL like `goldmine.app/n/<noteId>`, this app will:

1. Look up the note's `fileKey` and `pageId` in a small Postgres mirror.
2. Redirect to `https://figma.com/file/<fileKey>?node-id=<pageId>&goldmine=<noteId>`.
3. The plugin reads the `?goldmine=` query param on launch and opens that note.

Not in scope for v1.
