/** Renders {{name}} / {{business}} placeholders the same way the playbook worker does, for previews. */
export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => vars[key] ?? match).trim();
}
