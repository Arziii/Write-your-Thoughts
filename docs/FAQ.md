# Frequently asked questions

### Can I work offline?

Yes. Choose **Continue Offline (Local Mode)** on first launch; no account or `.env` file is required. Drafting, worldbuilding, maps, grammar, document exports and installed system voices work locally. Optional cloud services and initial model/voice downloads need a connection. Read [Data and sync](modules/DATA_AND_SYNC.md) for backup and sync coverage.

### Will a cloud backup restore my entire atlas?

A SQLite snapshot can include map titles and pins. Imported artwork and drawn layers are separate from the database. See [Database](Database.md#boundaries-outside-sqlite).

### What data goes to AI?

The selected workflow and provider determine the inputs: a selection, chapter passages, story context, or a selected image for image analysis. Hosted requests send those inputs and your API key to the chosen provider. Keys are stored on your device and excluded from Write Your Thoughts cloud sync and portable backups; OS keychain encryption is used where available. Local AI uses the loopback service you configure; downloads and the third-party service's own network behavior are separate. AI is off by default. See [AI and Story Intelligence](modules/AI_AND_STORY_INTELLIGENCE.md).

### Why is Kokoro or WAV export unavailable?

The default distribution uses installed **System Voices** for read aloud and does not include the optional Kokoro runtime. Neural playback and WAV export need both that runtime and the voice pack. Downloading voice files alone cannot enable them, so the app disables the download when the runtime is absent. Personal source builds can add the runtime separately, restart, then use **Settings → Optional Tools → Check Status** and download the pack. See [Setup](SETUP.md). System Voices do not export WAV files.

### Can I co-edit a book?

Simultaneous co-editing is not a supported workflow in the current build. Older collaboration stubs were removed. Optional cloud sync is a separate experimental capability. See [Features](FEATURES.md).

### How do I cancel or split a large import?

Use **Cancel reading** while preparing files, or **Stop after current item** while saving. Completed records remain in the destination. Only items not yet started are automatically offered to resume; review failed/unconfirmed records in the story before importing them again.

Select up to 200 files, 64 MiB each and 128 MiB in total. ZIP/DOCX extraction allows 32 MiB per entry and 128 MiB expanded across the entire batch, including nested archives. Additional document/entry/page limits are listed in [Manuscript and audio](modules/MANUSCRIPT_AND_AUDIO.md#limits-cancellation-and-partial-outcomes). Split larger exports into smaller batches. Unsupported or unreadable files appear in review warnings.

### Where is the database?

Look for `database/write-your-thoughts.db` under the Electron application's `userData` directory. See [Database](Database.md).
