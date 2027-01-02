# ADR-0016: A linked activity log

**Status:** Accepted, 2 January 2027 (owner).

## Decision
- Each activity-log entry gets a link: SHA-256 over the link before it and everything the entry says. Links are kept in their own table, which the application can add to and read but not change.
- The worker writes links every two seconds, not the change itself. A link needs the one before it, so linking inside each change would make every save in the company wait for the previous one.
- The hash uses no secret key. The check then still works after a restore or a change of server secrets, and anyone holding a fingerprint can trust it without trusting the server.
- Removing entries older than two years takes them only from the beginning of the chain and records where it was cut.
- Older entries are never rewritten. They are linked as they stand on the first run, so they are protected from that day.

## Consequences
A changed, deleted or inserted entry is found by **Check the log**. An entry altered in the seconds before it is linked is not. Someone with full control of the server can rebuild the whole chain; only a fingerprint or backup kept elsewhere shows that. Backups from before a clean or a restore have their own chain, so a fingerprint noted later will not be found in them.

## Alternatives considered
Linking inside each transaction: no gap, but a queue for every write and a risk of deadlocks. Sending entries to an outside service: the strongest proof, but another supplier holding company data; it can be added later. Database triggers: removable by the same person they would guard against.
