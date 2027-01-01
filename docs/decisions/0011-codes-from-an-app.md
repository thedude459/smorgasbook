# 11. The host's second step is a code from an app

Date: 2026-12-31

## Situation

The host can make reset links and remove accounts, so their password opens the most (ACC-9). A second step should keep out someone who knows it (ACC-10). There is no email or text message to send a code with, and nobody can help the host back in.

## Decision

**Codes from an authenticator app**, as RFC 6238 describes them, rather than passkeys. They work the same on every address and device, and a host can move them between phones. Passkeys resist fake sign-in pages, which codes do not, but they are tied to one address, and previews and new domains change it. They can be added later beside codes.

**We work out the codes ourselves**, in a few lines on Node.js's own HMAC, tested against the examples in the RFC. A library would be one more package to trust in the most sensitive place.

**For the host alone, and by choice.** Members who lose their phone would need a way for the host to turn it off, which can follow.

**Three ways to answer:** a code from the app, one of ten backup codes, or the setup code. Only someone who can change the site's settings can set that last one, and they could read the database anyway. It works only together with the password.

**The key is stored as it is.** Encrypting it with a key from the settings would add one more secret to lose. Encrypting it with the password would add nothing, because whoever finds the password can then read it. Anyone who can read the database has the recipes already.

## Consequences

- Each code works once. The store remembers the last one, and refuses that and any earlier.
- Backup codes follow from the key, so that the page can show them before codes are turned on, without keeping anything that nobody confirmed. Only their hashes are stored.
- Wrong codes are counted for a day, not 15 minutes, because six digits are few. Someone who knows the password can use the tries up and keep the host from signing in. Devices already signed in keep working, and can change the password.
- A reset link or a new password does not turn codes off.
- The setup code is not used up. Until it is removed from the settings, someone who saw it can use it again, together with the password. So the guides say to remove it, and `/setup` does not tell whether a code is right once the site is set up.
