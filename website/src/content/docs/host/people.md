---
title: Look after people
description: Invite people to your site, help with forgotten passwords, remove accounts, and protect your own.
---

As the host, open **Account** and then **People on this site**. You see everyone's name and email address, but not their recipes.

## Invite someone

Press **Invite someone**, and send the link to one person. It works once, for 7 days, and is not shown again.

Owners of a [family](/smorgasbook/how-to/families/#invite-someone) can also invite people, who then get an account and join that family in one go.

## Help with a forgotten password

1. Make sure that it is really them who asks, for example by calling them. Whoever has the link can open their cookbook.
2. Press **Help … with a forgotten password…** under their name, and enter your own password.
3. Send them the link privately. It works once, for 1 day.

**Forgot your own?** Nobody else can make a link for you, so keep your password in a password manager.

## Protect your own account

As the host you can help others back in and remove accounts, so your password matters most. With codes from an app, knowing it is not enough.

1. Get an authenticator app on your phone, if you have none. Many password managers can do it too.
2. Open **Account**, then **Turn on codes**, and scan the picture with the app.
3. Write down or print the ten backup codes, and keep them away from your phone. Each works once in place of a code.
4. Enter your password and the code that the app shows, and press **Turn on codes**.

Signing in then asks for a code after your password. For a new phone or new backup codes, turn codes off and then on again.

### Lost the app?

Sign in with a backup code. **No backup codes either?**

1. Set `SETUP_CODE` in your site's [settings](/smorgasbook/host/settings/) to a new one, and start the site again. On Vercel, redeploy it.
2. Sign in with your password, and type the setup code as the code.
3. Open **Account**, then **Turn codes off, or change phones**, and turn them off with the setup code.
4. Remove `SETUP_CODE` again, and turn codes on with your new phone.

Ten wrong codes stop sign-in for a day. Devices that are signed in keep working.

## Remove an account

Press **Remove …** under their name, and enter your own password. This deletes their account and their own cookbook, for good. Recipes they added to a family's cookbook stay there, and links they have kept to a family's recipes still work until an owner of that family [turns them off](/smorgasbook/how-to/links/#turn-a-link-off).

Someone who is the only owner of a family cannot be removed until another owner is chosen.
