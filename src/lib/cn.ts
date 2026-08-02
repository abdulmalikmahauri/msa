type ClassValue = string | false | null | undefined

/**
 * Склейка классов. Полноценный merge конфликтующих утилит Tailwind не нужен:
 * варианты компонентов задаются картами классов, а не наслоением.
 */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ')
}
