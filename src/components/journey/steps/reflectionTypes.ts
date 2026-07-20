export interface ReflectionValue {
  text: string;
  _type?: string;
}

export const REFLECTION_MIN_LENGTH = 10;

export function emptyReflectionValue(): ReflectionValue {
  return { text: '' };
}

export function asReflectionValue(value: ReflectionValue | null | undefined): ReflectionValue {
  return {
    ...value,
    text: typeof value?.text === 'string' ? value.text : '',
  };
}
