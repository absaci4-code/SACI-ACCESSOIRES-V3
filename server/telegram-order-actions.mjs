const allowedStatuses = new Set(['confirmed', 'no_answer', 'rejected']);

export function parseTelegramOrderAction(data, verifySignature) {
  const match = /^s1\.(\d+)\.(confirmed|no_answer|rejected)\.([\w-]{10})$/.exec(String(data || ''));
  if (!match) return null;
  const [, id, status, signature] = match;
  const value = `${id}.${status}`;
  if (!allowedStatuses.has(status) || typeof verifySignature !== 'function' || !verifySignature(value, signature)) return null;
  return { orderId: Number(id), status };
}

export async function applyTelegramOrderAction(pool, action) {
  if (!action || !Number.isSafeInteger(action.orderId) || action.orderId <= 0 || !allowedStatuses.has(action.status)) {
    throw new TypeError('Invalid Telegram order action.');
  }
  const result = await pool.query(
    `UPDATE orders
       SET status = $1, updated_at = NOW()
     WHERE id = $2 AND status IN ('new', 'no_answer')
     RETURNING id, order_no, status, updated_at`,
    [action.status, action.orderId]
  );
  return result.rows[0] || null;
}
