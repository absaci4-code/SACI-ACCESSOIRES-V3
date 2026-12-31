export function isTelegramGroupAdmin(member) {
  return member?.status === 'creator' || member?.status === 'administrator';
}
