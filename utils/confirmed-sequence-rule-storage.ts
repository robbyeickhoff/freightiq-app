import AsyncStorage from "@react-native-async-storage/async-storage";
import { parseConfirmedSequenceRule, sequenceRuleInstruction, type ConfirmedSequenceRule } from "./confirmed-sequence-rules";

const key = (userId: string) => `freightiq:confirmed-sequence-rules:v1:${userId}`;
const pending = new Map<string, Promise<void>>();

export async function readConfirmedSequenceRules(userId: string) {
  const raw = await AsyncStorage.getItem(key(userId));
  const values: unknown = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(values)) throw new Error("Couldn’t read saved routing rules.");
  return values.flatMap(value => {
    const rule = parseConfirmedSequenceRule(value);
    return rule ? [rule] : [];
  });
}

function updateRules(userId: string, update: (rules: ConfirmedSequenceRule[]) => ConfirmedSequenceRule[]) {
  const current = (pending.get(userId) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const rules = await readConfirmedSequenceRules(userId);
    const next = update(rules);
    if (next !== rules) await AsyncStorage.setItem(key(userId), JSON.stringify(next));
  });
  pending.set(userId, current);
  return current.finally(() => {
    if (pending.get(userId) === current) pending.delete(userId);
  });
}

export async function saveConfirmedSequenceRule(userId: string, value: ConfirmedSequenceRule, updateId?: string) {
  const rule = parseConfirmedSequenceRule(value);
  if (!rule) throw new Error("Invalid routing rule.");
  let duplicate: ConfirmedSequenceRule | undefined;
  let saved = rule;
  const instruction = sequenceRuleInstruction(rule);
  await updateRules(userId, rules => {
    const match = rules.find(item => sequenceRuleInstruction(item) === instruction);
    if (updateId !== undefined) {
      const target = rules.find(item => item.id === updateId && sequenceRuleInstruction(item) === instruction);
      if (!target) throw new Error("This rule changed. Try saving again.");
      saved = { ...rule, id: target.id, enabled: target.enabled };
      return rules.map(item => item.id === target.id ? saved : item);
    }
    if (match) {
      duplicate = match;
      return rules;
    }
    if (rules.length >= 50) throw new Error("Remove an older rule to save another.");
    if (rules.some(item => item.id === rule.id)) throw new Error("This draft has already been saved.");
    return [rule, ...rules];
  });
  return duplicate ? { duplicate } : { saved };
}

export function deleteConfirmedSequenceRule(userId: string, id: string) {
  return updateRules(userId, rules => rules.filter(rule => rule.id !== id));
}

export function setConfirmedSequenceRuleEnabled(userId: string, id: string, enabled: boolean) {
  return updateRules(userId, rules => rules.map(rule => rule.id === id ? { ...rule, enabled } : rule));
}
