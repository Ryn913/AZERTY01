/**
 * Lit un champ obligatoire, sans les espaces autour. S'il ne contient que des espaces,
 * donne un texte vide, et le navigateur demande de remplir le champ.
 */
export function readRequiredText(form: HTMLFormElement, name: string) {
  const field = form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement
  const text = field.value.trim()
  if (!text) {
    field.value = ''
    field.reportValidity()
  }
  return text
}
