import { setState, trees, keys } from '#flutter';
import { notifier, provider } from '#reactive';
import { fieldnotes } from '#fieldnotes';
import { mechanisms } from '#mechanisms';

export const catalog = [setState, trees, keys, notifier, provider, ...fieldnotes, ...mechanisms];
export function findScenario(id, customScenarios = []) {
  return [...catalog, ...customScenarios].find(item => item.id === id);
}
