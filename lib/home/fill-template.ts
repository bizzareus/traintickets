/** Replace `{key}` placeholders. Unknown keys are left in place. */
export function fillTemplate(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (token, key: string) =>
    key in vars ? String(vars[key]) : token,
  );
}
