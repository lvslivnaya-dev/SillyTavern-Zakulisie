/**
 * Чаты, в которых играли за персону: найти и (только по прямому «да») удалить.
 * «Только за неё»: каждое сообщение игрока в чате написано под удаляемыми персонами. Если есть хоть одно чужое или без подписи,
 * чат считается общим и НЕ удаляется. Чат, который не прочитался, тоже не удаляется.
 */
import { personaAvatarsInChat } from '../core/world-cards.js';

/** 'only' = every message of the player is under these personas; 'mixed' = some are; '' = none. */
export function classifyChat(messages, avatars) {
  const wanted = new Set(avatars);
  const mine = (Array.isArray(messages) ? messages : []).filter(message => message?.is_user);
  let own = 0;
  for (const message of mine) {
    const under = personaAvatarsInChat([message])[0];
    if (under && wanted.has(under)) own += 1;
  }
  if (!own) return '';
  return own === mine.length ? 'only' : 'mixed';
}

/**
 * Every chat of every character and group of the tavern, looked through for these personas.
 * → { only: [chat], mixed: [chat], failed: number }, chat = { type: 'character' | 'group', owner, ownerName, chat }
 */
export async function scanPersonaChats({ context, avatars, fetchImpl = globalThis.fetch }) {
  const found = { only: [], mixed: [], failed: 0 };
  if (!avatars.length) return found;
  const post = async (url, body) => {
    const response = await fetchImpl(url, { method: 'POST', headers: context.getRequestHeaders(), body: JSON.stringify(body) });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.json();
  };
  const look = async (where, read) => {
    try {
      const kind = classifyChat(await read(), avatars);
      if (kind) found[kind].push(where);
    } catch { found.failed += 1; }
  };
  for (const character of context.characters ?? []) {
    if (!character?.avatar) continue;
    let chats = [];
    try {
      const answer = await post('/api/characters/chats', { avatar_url: character.avatar, simple: true });
      chats = Array.isArray(answer) ? answer : [];
    } catch { found.failed += 1; }
    for (const item of chats) {
      const chat = String(item.file_id ?? item.file_name ?? '').replace(/\.jsonl$/, '');
      if (!chat) continue;
      await look({ type: 'character', owner: character.avatar, ownerName: String(character.name ?? character.avatar), chat }, () => post('/api/chats/get', { avatar_url: character.avatar, file_name: chat }));
    }
  }
  for (const group of context.groups ?? []) {
    for (const chat of group.chats ?? []) {
      await look({ type: 'group', owner: String(group.id), ownerName: String(group.name ?? group.id), chat: String(chat) }, () => post('/api/chats/group/get', { id: chat }));
    }
  }
  return found;
}

/** The tavern's own ways to delete a chat (they keep its lists in order). */
async function tavernRemovers() {
  const [script, groups] = await Promise.all([import('../../../../../../script.js'), import('../../../../../group-chats.js')]);
  return {
    character: async (context, item) => {
      const index = (context.characters ?? []).findIndex(character => character.avatar === item.owner);
      if (index < 0) throw new Error(`Персонаж «${item.ownerName}» не найден`);
      await script.deleteCharacterChatByName(index, item.chat);
    },
    group: async (context, item) => { await groups.deleteGroupChatByName(item.owner, item.chat); },
  };
}

/** Delete these chats. The chat that is open now is left alone (the tavern would write it back). → { deleted, open, failed } */
export async function deletePersonaChats({ context, chats, removers = null }) {
  const result = { deleted: 0, open: 0, failed: 0 };
  if (!chats.length) return result;
  const remove = removers ?? await tavernRemovers();
  for (const item of chats) {
    const owner = item.type === 'group' ? String(context.groupId ?? '') : context.characters?.[context.characterId]?.avatar;
    if (item.chat === context.chatId && item.owner === owner) { result.open += 1; continue; }
    try { await remove[item.type](context, item); result.deleted += 1; }
    catch (error) { console.error('[Zakulisie] A chat was not deleted.', item, error); result.failed += 1; }
  }
  return result;
}
