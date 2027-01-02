# Payment alerts

`dc` below means `docker compose --env-file .env.production -f compose.prod.yaml`.

**Turning them on for the server.** `./scripts/deploy.sh` adds `PUSH_PRIVATE_KEY` to `.env.production` if it is missing. If you deploy another way, add it once, then run `dc up -d --build web worker`:

```bash
echo "PUSH_PRIVATE_KEY=$(head -c 32 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=')" >> .env.production
```

Keep it with the rest of `.env.production`. Changing it stops alerts on each device until that person next opens the app. It needs HTTPS with a trusted certificate, and outgoing HTTPS from the worker.

**Each person, on each device:** Payments, **Notifications**, **Turn on**. On an iPhone or iPad, add the app to the Home Screen first and open it from there (iOS 16.4 or later).

| Problem | Look at |
|---|---|
| No **Turn on** | `dc logs worker` says `Payment alerts are on.` or why not. Private windows do not offer alerts |
| "Alerts are blocked" | Notifications for the site or app in the device's settings |
| On, but nothing arrives | `dc logs worker` for `Alert refused` or `Alert later`; then battery saver and Focus or Do Not Disturb on the phone |
| Stopped after a week | The sign-in ended after 7 days without use. Sign in again; alerts come back on that device by themselves |
