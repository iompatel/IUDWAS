import { AutomationBotModule } from './types';
import { BotType } from '../../types';
import { documentIntakeBot } from '../bots/documentIntakeBot';
import { documentVerificationBot } from '../bots/documentVerificationBot';
import { certificateGenerationBot } from '../bots/certificateGenerationBot';
import { notificationBot } from '../bots/notificationBot';
import { archiveBot } from '../bots/archiveBot';
import { legacySyncBot } from '../bots/legacySyncBot';

const registry = new Map<BotType, AutomationBotModule>();

[
  documentIntakeBot,
  documentVerificationBot,
  certificateGenerationBot,
  notificationBot,
  archiveBot,
  legacySyncBot,
].forEach((bot) => registry.set(bot.type, bot));

export function getBotModule(type: BotType): AutomationBotModule {
  const bot = registry.get(type);
  if (!bot) throw new Error(`No execution module is registered for bot type ${type}`);
  return bot;
}

export function listRegisteredBotTypes(): BotType[] {
  return [...registry.keys()];
}
