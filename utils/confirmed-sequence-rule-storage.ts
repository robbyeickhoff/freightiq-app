import AsyncStorage from "@react-native-async-storage/async-storage";
import { parseConfirmedSequenceRule, type ConfirmedSequenceRule } from "./confirmed-sequence-rules";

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
    await AsyncStorage.setItem(key(userId), JSON.stringify(update(rules)));
  });
  pending.set(userId, current);
  return current.finally(() => {
    if (pending.get(userId) === current) pending.delete(userId);
  });
}

export function saveConfirmedSequenceRule(userId: string, value: ConfirmedSequenceRule) {
  const rule = parseConfirmedSequenceRule(value);
  if (!rule) return Promise.reject(new Error("Invalid routing rule."));
  return updateRules(userId, rules => {
    if (rules.length >= 50 && !rules.some(item => item.id === rule.id)) {
      throw new Error("Remove an older rule to save another.");
    }
    return [rule, ...rules.filter(item => item.id !== rule.id)];
  });
}

export function deleteConfirmedSequenceRule(userId: string, id: string) {
  return updateRules(userId, rules => rules.filter(rule => rule.id !== id));
}

export function setConfirmedSequenceRuleEnabled(userId: string, id: string, enabled: boolean) {
  return updateRules(userId, rules => rules.map(rule => rule.id === id ? { ...rule, enabled } : rule));
}
