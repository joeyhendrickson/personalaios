# Calendar scheduling

The Calendar module previews explicitly checked, unapplied blocks. Preview dates use the device's
IANA time zone; confirmation sends the fixed timestamps and recurrence shown in the preview.

`POST /api/calendar/add-event` accepts local ISO timestamps in `timeZone` (default
`America/New_York`) or RFC 3339 timestamps with an explicit offset. Start and end must imply a
positive whole-minute duration of at most 1,440 minutes. New blocks must start in the future.
`recurrence` is `none` (default), `daily`, or `weekly`. A recurring series has an inclusive
`recurrenceCount` of 2–8 occurrences; the module previews 8, which is also the API default for a
recurring request that omits the count. The API rejects invalid recurrence options, rather than
turning them into one-time events. Series retain the same local time after offset changes; event
times that are ambiguous, nonexistent, or would change the duration are rejected.

Before creating a new event, the route requires Google's FreeBusy check on the connected primary
calendar. A single query covers every occurrence, at most seven weeks plus the final block's
duration. Only Google-reported busy time blocks creation. Adjacent events do not conflict. A
failed or incomplete availability response blocks creation. Other calendars are not checked;
Google's availability check and event insertion are separate operations and cannot prevent every
concurrent scheduling race.

The module sends a stable `operationId` (UUID) for each reviewed block, including retries. The
route can recover an already-created event using a derived Google event ID and a payload
fingerprint. The preview keeps only unconfirmed blocks after a partial result. Callers that omit
`operationId` still receive conflict checks but cannot reconcile a lost write response by ID.
Preview and operation IDs live in the current page; a reload does not restore them.
