# Security notes — SACI V3

- Never commit `.env`, Bot Tokens, database URLs, admin passwords, or encryption keys.
- Keep the existing `APP_ENCRYPTION_KEY` when reusing a database containing an encrypted Telegram token. Losing or replacing it makes that token undecryptable.
- Admin endpoints require a hashed server-side session, HttpOnly cookie, and CSRF token.
- Public order and review endpoints are rate-limited. Validate all inputs on the server.
- Telegram callbacks are HMAC-signed and require the clicker to be a creator or administrator of the configured group. The bot must be an administrator to call `getChatMember`.
- Use HTTPS in production and set `PUBLIC_BASE_URL` to the deployed HTTPS origin before enabling Telegram webhooks.
- Image upload checks size, MIME type, and file signatures. Files are stored in PostgreSQL.
- Database migrations are additive. Back up PostgreSQL before running migrations in production.
